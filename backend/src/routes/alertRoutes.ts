import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateJWT, authorizeRoles } from '../middleware/authMiddleware';
import { broadcastAlert, broadcastIncident } from '../sockets/socketManager';

const router = Router();
const prisma = new PrismaClient();

/**
 * GET /api/alerts
 * List all alerts with filters
 */
router.get('/', authenticateJWT, async (req, res) => {
  const { severity, status, deviceId } = req.query;
  const whereClause: any = {};

  if (severity) whereClause.severity = String(severity);
  if (status) whereClause.status = String(status);
  if (deviceId) whereClause.deviceId = String(deviceId);

  try {
    const alerts = await prisma.alert.findMany({
      where: whereClause,
      include: {
        device: { include: { site: true } },
        acknowledgedBy: { select: { id: true, firstName: true, lastName: true } }
      },
      orderBy: { timestamp: 'desc' }
    });
    res.json(alerts);
  } catch (err: any) {
    console.error('Fetch alerts error:', err);
    res.status(500).json({ error: 'Failed to retrieve alerts.' });
  }
});

/**
 * POST /api/alerts/:id/acknowledge
 * Acknowledge an active alert (NOC operator / Engineer only)
 */
router.post('/:id/acknowledge', authenticateJWT, authorizeRoles('ADMIN', 'ENGINEER', 'NOC_OPERATOR'), async (req: any, res) => {
  const userId = req.user.id;

  try {
    const alert = await prisma.alert.findUnique({
      where: { id: req.params.id },
      include: { incident: true }
    });

    if (!alert) {
      return res.status(404).json({ error: 'Alert not found.' });
    }

    if (alert.status !== 'ACTIVE') {
      return res.status(400).json({ error: 'Alert is already acknowledged or resolved.' });
    }

    const updatedAlert = await prisma.alert.update({
      where: { id: req.params.id },
      data: {
        status: 'ACKNOWLEDGED',
        acknowledgedById: userId,
        updatedAt: new Date()
      },
      include: {
        device: true,
        acknowledgedBy: { select: { id: true, firstName: true, lastName: true } }
      }
    });

    // Log Activity
    await prisma.activityLog.create({
      data: {
        userId,
        action: 'Alert Acknowledged',
        module: 'ALERT',
        details: `Acknowledged alert on ${updatedAlert.device.hostname}`
      }
    });

    broadcastAlert(updatedAlert);

    // If alert is linked to an incident, update incident timeline
    if (alert.incidentId) {
      await prisma.incidentTimeline.create({
        data: {
          incidentId: alert.incidentId,
          userId,
          description: `Alert acknowledged by ${req.user.firstName} ${req.user.lastName}.`,
          actionType: 'STATUS_CHANGE'
        }
      });

      // Claims incident if it has no engineer assigned yet
      const incident = await prisma.incident.findUnique({
        where: { id: alert.incidentId }
      });

      if (incident && !incident.assignedEngineerId) {
        await prisma.incident.update({
          where: { id: incident.id },
          data: {
            assignedEngineerId: userId,
            status: 'INVESTIGATING'
          }
        });

        await prisma.incidentTimeline.create({
          data: {
            incidentId: incident.id,
            userId,
            description: `Incident claimed by engineer: ${req.user.firstName} ${req.user.lastName}. Status updated to INVESTIGATING.`,
            actionType: 'ASSIGNMENT'
          }
        });

        // Refetch and broadcast complete incident update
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

    res.json(updatedAlert);
  } catch (err: any) {
    console.error('Acknowledge alert error:', err);
    res.status(500).json({ error: 'Failed to acknowledge alert.' });
  }
});

/**
 * POST /api/alerts/:id/resolve
 * Resolve alert manually
 */
router.post('/:id/resolve', authenticateJWT, authorizeRoles('ADMIN', 'ENGINEER'), async (req: any, res) => {
  const userId = req.user.id;

  try {
    const alert = await prisma.alert.findUnique({
      where: { id: req.params.id }
    });

    if (!alert) {
      return res.status(404).json({ error: 'Alert not found.' });
    }

    const updatedAlert = await prisma.alert.update({
      where: { id: req.params.id },
      data: {
        status: 'RESOLVED',
        updatedAt: new Date()
      },
      include: {
        device: true,
        acknowledgedBy: { select: { id: true, firstName: true, lastName: true } }
      }
    });

    // Log Activity
    await prisma.activityLog.create({
      data: {
        userId,
        action: 'Alert Resolved',
        module: 'ALERT',
        details: `Manually resolved alert on ${updatedAlert.device.hostname}: ${updatedAlert.description}`
      }
    });

    broadcastAlert(updatedAlert);

    // Timeline updates if incident is linked
    if (alert.incidentId) {
      await prisma.incidentTimeline.create({
        data: {
          incidentId: alert.incidentId,
          userId,
          description: `Alert on ${updatedAlert.device.hostname} resolved manually by ${req.user.firstName} ${req.user.lastName}.`,
          actionType: 'RESOLVED'
        }
      });

      // Auto-resolve incident if all alerts linked are resolved
      const incident = await prisma.incident.findUnique({
        where: { id: alert.incidentId },
        include: { alerts: true }
      });

      if (incident) {
        const allAlertsResolved = incident.alerts.every(a => a.status === 'RESOLVED');
        if (allAlertsResolved && incident.status !== 'RESOLVED' && incident.status !== 'CLOSED') {
          await prisma.incident.update({
            where: { id: incident.id },
            data: {
              status: 'RESOLVED',
              resolvedAt: new Date()
            }
          });

          await prisma.incidentTimeline.create({
            data: {
              incidentId: incident.id,
              description: `Incident marked RESOLVED automatically. All linked alerts resolved.`,
              actionType: 'RESOLVED'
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

    res.json(updatedAlert);
  } catch (err: any) {
    console.error('Resolve alert error:', err);
    res.status(500).json({ error: 'Failed to resolve alert.' });
  }
});

/**
 * POST /api/alerts/:id/escalate
 * Increase priority/escalation level of an alert
 */
router.post('/:id/escalate', authenticateJWT, authorizeRoles('ADMIN', 'ENGINEER', 'NOC_OPERATOR'), async (req: any, res) => {
  try {
    const alert = await prisma.alert.findUnique({ where: { id: req.params.id } });
    if (!alert) return res.status(404).json({ error: 'Alert not found.' });

    const nextLevel = alert.escalationLevel + 1;
    const updatedAlert = await prisma.alert.update({
      where: { id: alert.id },
      data: { escalationLevel: nextLevel, updatedAt: new Date() },
      include: { device: true }
    });

    if (alert.incidentId) {
      await prisma.incidentTimeline.create({
        data: {
          incidentId: alert.incidentId,
          userId: req.user.id,
          description: `Alert escalated to level ${nextLevel} by ${req.user.firstName} ${req.user.lastName}.`,
          actionType: 'STATUS_CHANGE'
        }
      });
    }

    broadcastAlert(updatedAlert);
    res.json(updatedAlert);
  } catch (err: any) {
    console.error('Escalate alert error:', err);
    res.status(500).json({ error: 'Failed to escalate alert.' });
  }
});

/**
 * POST /api/alerts/:id/suppress
 * Suppress an active alert
 */
router.post('/:id/suppress', authenticateJWT, authorizeRoles('ADMIN', 'ENGINEER'), async (req: any, res) => {
  try {
    const alert = await prisma.alert.findUnique({ where: { id: req.params.id } });
    if (!alert) return res.status(404).json({ error: 'Alert not found.' });

    const updatedAlert = await prisma.alert.update({
      where: { id: alert.id },
      data: { status: 'SUPPRESSED', updatedAt: new Date() },
      include: { device: true }
    });

    if (alert.incidentId) {
      await prisma.incidentTimeline.create({
        data: {
          incidentId: alert.incidentId,
          userId: req.user.id,
          description: `Alert suppressed by ${req.user.firstName} ${req.user.lastName}.`,
          actionType: 'STATUS_CHANGE'
        }
      });
    }

    broadcastAlert(updatedAlert);
    res.json(updatedAlert);
  } catch (err: any) {
    console.error('Suppress alert error:', err);
    res.status(500).json({ error: 'Failed to suppress alert.' });
  }
});

export default router;
