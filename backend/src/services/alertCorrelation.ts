import { PrismaClient, Alert, Incident, Device } from '@prisma/client';
import { broadcastAlert, broadcastIncident, broadcastDeviceUpdate } from '../sockets/socketManager';

const prisma = new PrismaClient();

/**
 * Generates the next sequential Incident ID (e.g. INC-0002)
 */
async function generateNextIncidentId(): Promise<string> {
  const lastIncident = await prisma.incident.findFirst({
    orderBy: { createdAt: 'desc' }
  });

  if (!lastIncident) {
    return 'INC-0001';
  }

  const numPart = lastIncident.incidentId.split('-')[1];
  const nextNum = parseInt(numPart, 10) + 1;
  return `INC-${String(nextNum).padStart(4, '0')}`;
}

/**
 * Recursively traverses up the device parent hierarchy to find the highest failed ancestor.
 * If no ancestors are DOWN, returns null.
 */
async function findHighestFailedAncestor(device: Device): Promise<Device | null> {
  let current: Device | null = device;
  let highestFailed: Device | null = null;

  // Track visited to prevent circular dependency loops
  const visited = new Set<string>();

  while (current) {
    const parentId: string | null = current.parentDeviceId;
    if (!parentId) {
      break;
    }

    if (visited.has(current.id)) {
      break; // Circular loop detected, abort
    }
    visited.add(current.id);

    // Fetch the parent device
    const parentDev: Device | null = await prisma.device.findUnique({
      where: { id: parentId }
    });

    if (parentDev) {
      if (parentDev.status === 'DOWN') {
        highestFailed = parentDev;
      }
      current = parentDev;
    } else {
      current = null;
    }
  }

  return highestFailed;
}

interface CorrelateAlertParams {
  deviceId: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  description: string;
  metricType: string;
  metricValue: number;
}

/**
 * Processes a new alert. Performs event correlation and RCA:
 * - Checks if the device is in a maintenance window (suppresses alert/incident).
 * - Finds highest failed ancestor.
 * - Links to parent incident if parent is down.
 * - Otherwise creates a new incident (if critical).
 */
export async function correlateAndProcessAlert(params: CorrelateAlertParams) {
  const { deviceId, severity, description, metricType, metricValue } = params;

  // 1. Check if device is in a maintenance window
  const now = new Date();
  const maintenance = await prisma.maintenanceWindow.findFirst({
    where: {
      deviceId,
      active: true,
      startTime: { lte: now },
      endTime: { gte: now }
    }
  });

  if (maintenance) {
    console.log(`[Alert Correlation] Suppression active for device ID ${deviceId} (Maintenance Window: ${maintenance.name}). Metric check logged but alert suppressed.`);
    return null;
  }

  // 2. Fetch the device
  const device = await prisma.device.findUnique({
    where: { id: deviceId }
  });

  if (!device) return null;

  // 3. Create the Alert record
  const alert = await prisma.alert.create({
    data: {
      deviceId,
      severity,
      description,
      status: 'ACTIVE',
      timestamp: now
    },
    include: {
      device: true
    }
  });

  // Broadcast new alert via socket
  broadcastAlert(alert);

  // 4. Find root cause via dependency tree
  const highestFailedAncestor = await findHighestFailedAncestor(device);
  let rootCauseDevice = highestFailedAncestor || device;
  const isCorrelated = !!highestFailedAncestor;

  console.log(`[RCA Engine] Device ${device.hostname} raised ${severity} alert. Root cause: ${rootCauseDevice.hostname} (Correlated: ${isCorrelated})`);

  // 5. Incident Handling: Only auto-create incidents for CRITICAL alerts or device DOWN events
  if (severity === 'CRITICAL' || description.includes('stopped responding') || description.includes('DOWN')) {
    // Check if there is already an open incident for the root cause device
    let incident = await prisma.incident.findFirst({
      where: {
        rootCauseDeviceId: rootCauseDevice.id,
        status: { in: ['OPEN', 'INVESTIGATING', 'IDENTIFIED', 'FIX_IN_PROGRESS', 'MONITORING'] }
      },
      include: {
        devices: { include: { device: true } },
        alerts: true
      }
    });

    if (incident) {
      // Correlated alert case: Link this alert and device to the existing parent incident
      console.log(`[Alert Correlation] Linking alert ID ${alert.id} on ${device.hostname} to existing incident ${incident.incidentId}`);
      
      // Update Alert record with incident link
      await prisma.alert.update({
        where: { id: alert.id },
        data: { incidentId: incident.id }
      });

      // Link device to incident if not already linked
      const alreadyLinked = incident.devices.some(d => d.deviceId === device.id);
      if (!alreadyLinked) {
        await prisma.incidentDevice.create({
          data: {
            incidentId: incident.id,
            deviceId: device.id
          }
        });
      }

      // Add to incident timeline
      await prisma.incidentTimeline.create({
        data: {
          incidentId: incident.id,
          description: `Correlated Event: Device ${device.hostname} failed checks (${description}). Linked to root-cause outage on ${rootCauseDevice.hostname}.`,
          actionType: 'STATUS_CHANGE',
          timestamp: new Date()
        }
      });

      // Refetch and broadcast updated incident
      const updatedIncident = await prisma.incident.findUnique({
        where: { id: incident.id },
        include: {
          devices: { include: { device: true } },
          alerts: { include: { device: true } },
          timeline: { orderBy: { timestamp: 'desc' } },
          comments: { include: { user: true }, orderBy: { createdAt: 'desc' } }
        }
      });
      if (updatedIncident) broadcastIncident(updatedIncident);

    } else {
      // No existing incident for root cause device. Create a new incident!
      const incidentIdStr = await generateNextIncidentId();
      console.log(`[RCA Engine] Creating new incident ${incidentIdStr} for root cause device ${rootCauseDevice.hostname}`);

      // Find appropriate SLA Policy
      const slaPolicy = await prisma.slaPolicy.findFirst({
        where: { severity: severity }
      });

      incident = await prisma.incident.create({
        data: {
          incidentId: incidentIdStr,
          status: 'OPEN',
          rootCauseDeviceId: rootCauseDevice.id,
          rootCauseDetails: isCorrelated
            ? `Cascading failure triggered by primary outage on upstream device: ${rootCauseDevice.hostname}.`
            : `Primary outage detected on device: ${rootCauseDevice.hostname}.`,
          impactedServices: rootCauseDevice.deviceType === 'FIREWALL' || rootCauseDevice.deviceType === 'ROUTER'
            ? 'All Site-to-Site WAN traffic and external internet access.'
            : `${rootCauseDevice.hostname} host applications and endpoints.`,
          slaPolicyId: slaPolicy?.id,
          assignedEngineerId: rootCauseDevice.assignedEngineerId || null
        },
        include: {
          devices: { include: { device: true } },
          alerts: true
        }
      });

      // Link alert and device to the incident
      await prisma.alert.update({
        where: { id: alert.id },
        data: { incidentId: incident.id }
      });

      await prisma.incidentDevice.create({
        data: {
          incidentId: incident.id,
          deviceId: device.id
        }
      });

      // If root cause device is different and not already linked, link it too
      if (isCorrelated) {
        await prisma.incidentDevice.create({
          data: {
            incidentId: incident.id,
            deviceId: rootCauseDevice.id
          }
        });
      }

      // Populate initial timeline events
      await prisma.incidentTimeline.createMany({
        data: [
          {
            incidentId: incident.id,
            description: `Incident created automatically due to critical alert on ${rootCauseDevice.hostname}.`,
            actionType: 'CREATION',
            timestamp: now
          },
          {
            incidentId: incident.id,
            description: `Active monitoring root cause identified as: ${rootCauseDevice.hostname}.`,
            actionType: 'CREATION',
            timestamp: now
          }
        ]
      });

      if (rootCauseDevice.assignedEngineerId) {
        await prisma.incidentTimeline.create({
          data: {
            incidentId: incident.id,
            description: `Auto-assigned to device owner engineer. SLA response timer started.`,
            actionType: 'ASSIGNMENT',
            timestamp: now
          }
        });

        // Trigger notification
        await prisma.notification.create({
          data: {
            userId: rootCauseDevice.assignedEngineerId,
            title: `Incident Assignment: ${incident.incidentId}`,
            message: `You have been assigned to incident ${incident.incidentId} representing the outage on ${rootCauseDevice.hostname}.`,
            type: 'INCIDENT_ASSIGNMENT'
          }
        });
      }

      // Refetch and broadcast complete incident
      const fullIncident = await prisma.incident.findUnique({
        where: { id: incident.id },
        include: {
          devices: { include: { device: true } },
          alerts: { include: { device: true } },
          timeline: { orderBy: { timestamp: 'desc' } },
          comments: { include: { user: true }, orderBy: { createdAt: 'desc' } }
        }
      });
      if (fullIncident) broadcastIncident(fullIncident);
    }
  }

  return alert;
}

/**
 * Triggers alert resolution and checks if linked incidents can be resolved/notified.
 */
export async function autoResolveAlerts(deviceId: string, descriptionMatch: string) {
  const now = new Date();
  
  // Find active alerts for the device
  const activeAlerts = await prisma.alert.findMany({
    where: {
      deviceId,
      status: 'ACTIVE',
      description: { contains: descriptionMatch }
    }
  });

  for (const alert of activeAlerts) {
    console.log(`[Alert Engine] Auto-resolving alert ID ${alert.id} for device ID ${deviceId}`);
    
    await prisma.alert.update({
      where: { id: alert.id },
      data: { status: 'RESOLVED', updatedAt: now }
    });

    // Notify sockets
    const resolvedAlert = await prisma.alert.findUnique({
      where: { id: alert.id },
      include: { device: true }
    });
    if (resolvedAlert) broadcastAlert(resolvedAlert);

    // Update incident if alert is linked
    if (alert.incidentId) {
      const incident = await prisma.incident.findUnique({
        where: { id: alert.incidentId },
        include: {
          alerts: true,
          timeline: true
        }
      });

      if (incident) {
        // Log recovery in timeline
        await prisma.incidentTimeline.create({
          data: {
            incidentId: incident.id,
            description: `Device recovered: alert resolved for device ID ${deviceId}.`,
            actionType: 'RECOVERY',
            timestamp: now
          }
        });

        // If all alerts linked to this incident are now resolved, mark incident as RESOLVED
        const allAlertsResolved = incident.alerts.every(a => a.status === 'RESOLVED' || a.id === alert.id);
        if (allAlertsResolved && incident.status !== 'RESOLVED' && incident.status !== 'CLOSED') {
          await prisma.incident.update({
            where: { id: incident.id },
            data: {
              status: 'RESOLVED',
              resolvedAt: now
            }
          });

          await prisma.incidentTimeline.create({
            data: {
              incidentId: incident.id,
              description: `Incident marked RESOLVED automatically. All linked alerts have cleared.`,
              actionType: 'RESOLVED',
              timestamp: now
            }
          });
        }

        // Broadcast updated incident
        const updatedIncident = await prisma.incident.findUnique({
          where: { id: incident.id },
          include: {
            devices: { include: { device: true } },
            alerts: { include: { device: true } },
            timeline: { orderBy: { timestamp: 'desc' } },
            comments: { include: { user: true }, orderBy: { createdAt: 'desc' } }
          }
        });
        if (updatedIncident) broadcastIncident(updatedIncident);
      }
    }
  }
}
