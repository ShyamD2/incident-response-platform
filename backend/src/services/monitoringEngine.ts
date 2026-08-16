import { PrismaClient, Device } from '@prisma/client';
import { pingDevice, checkTcpPort, checkHttpUrl, checkDnsResolution } from './networkChecker';
import { correlateAndProcessAlert, autoResolveAlerts } from './alertCorrelation';
import { broadcastMetric, broadcastDeviceUpdate } from '../sockets/socketManager';

const prisma = new PrismaClient();
let engineTimer: NodeJS.Timeout | null = null;

/**
 * Checks if a device is currently within an active maintenance window.
 */
async function checkMaintenanceStatus(deviceId: string): Promise<boolean> {
  const now = new Date();
  const window = await prisma.maintenanceWindow.findFirst({
    where: {
      deviceId,
      active: true,
      startTime: { lte: now },
      endTime: { gte: now }
    }
  });
  return !!window;
}

/**
 * Polls a single device using its active monitoring configurations.
 */
async function pollDevice(device: Device) {
  const isMaintenance = await checkMaintenanceStatus(device.id);
  
  // Initialize metric variables
  let cpu = 10 + Math.random() * 15; // default idle
  let mem = 40 + Math.random() * 10;
  let disk = 0.0;
  let latency = 0;
  let packetLoss = 0;
  let status: 'HEALTHY' | 'WARNING' | 'DOWN' | 'MAINTENANCE' = 'HEALTHY';
  let latencyCheckPassed = true;
  let tcpCheckPassed = true;
  let httpCheckPassed = true;
  let dnsCheckPassed = true;

  // 1. Agent-based check
  if (device.agentToken) {
    if (!device.agentLastSeen) {
      status = 'DOWN';
      packetLoss = 100;
      latency = -1;
    } else {
      const secondsSinceLastSeen = (Date.now() - new Date(device.agentLastSeen).getTime()) / 1000;
      if (secondsSinceLastSeen > 30) {
        // Agent went offline
        status = 'DOWN';
        packetLoss = 100;
        latency = -1;
        
        if (!isMaintenance) {
          await correlateAndProcessAlert({
            deviceId: device.id,
            severity: 'CRITICAL',
            description: `Agent Offline: No heartbeat received from NetPulse Agent on ${device.hostname} in the last ${Math.round(secondsSinceLastSeen)} seconds.`,
            metricType: 'latency',
            metricValue: -1
          });
        }
      } else {
        // Fetch the latest metric reported by the agent
        const latestMetric = await prisma.deviceMetric.findFirst({
          where: { deviceId: device.id },
          orderBy: { timestamp: 'desc' }
        });
        if (latestMetric) {
          cpu = latestMetric.cpuUtilization;
          mem = latestMetric.memoryUtilization;
          disk = latestMetric.diskUtilization;
          latency = latestMetric.latency;
          packetLoss = latestMetric.packetLoss;
          status = latestMetric.status as any;
        }
      }
    }
  } else {
    // 2. Real-network checks for agentless devices
    
    // A. ICMP Ping check
    if (device.pingEnabled) {
      const pingRes = await pingDevice(device.ipAddress);
      latency = pingRes.latency;
      packetLoss = pingRes.packetLoss;
      
      if (pingRes.status === 'DOWN') {
        latencyCheckPassed = false;
        status = 'DOWN';
      } else {
        // Simulating slight latency variance
        latency = pingRes.latency;
      }
    }

    // B. TCP Port checks
    if (device.tcpPortChecks && status !== 'DOWN') {
      const ports = device.tcpPortChecks.split(',').map(p => parseInt(p.trim(), 10));
      for (const port of ports) {
        if (!isNaN(port)) {
          const tcpRes = await checkTcpPort(device.ipAddress, port);
          if (!tcpRes.open) {
            tcpCheckPassed = false;
            status = 'WARNING';
          }
        }
      }
    }

    // C. HTTP URL Check
    if (device.httpUrlCheck && status !== 'DOWN') {
      const httpRes = await checkHttpUrl(device.httpUrlCheck);
      if (httpRes.status === 'DOWN') {
        httpCheckPassed = false;
        status = 'WARNING';
      }
    }

    // D. DNS Resolution Check
    if (device.dnsCheckHost && status !== 'DOWN') {
      const dnsRes = await checkDnsResolution(device.dnsCheckHost);
      if (!dnsRes.resolved) {
        dnsCheckPassed = false;
        status = 'WARNING';
      }
    }
  }

  // Override status if maintenance is active
  if (isMaintenance) {
    status = 'MAINTENANCE';
  }

  // Calculate new uptime percentage based on historical state
  const prevUptime = device.uptime;
  const currentWeight = 0.01; // moving window for uptime simulation
  const uptimeFactor = status === 'DOWN' ? 0 : 100;
  const newUptime = parseFloat((prevUptime * (1 - currentWeight) + uptimeFactor * currentWeight).toFixed(2));

  // 3. Update Device state in DB
  await prisma.device.update({
    where: { id: device.id },
    data: {
      status,
      uptime: newUptime,
      lastResponseTime: latency
    }
  });

  // Broadcast device status update
  const updatedDevice = await prisma.device.findUnique({
    where: { id: device.id },
    include: { site: true }
  });
  broadcastDeviceUpdate(updatedDevice);

  // 4. Save new Device Metric
  const newMetric = await prisma.deviceMetric.create({
    data: {
      deviceId: device.id,
      cpuUtilization: parseFloat(cpu.toFixed(2)),
      memoryUtilization: parseFloat(mem.toFixed(2)),
      diskUtilization: parseFloat(disk.toFixed(2)),
      interfaceUtilization: parseFloat((Math.random() * 20 + 5).toFixed(2)), // LAN/WAN load simulation
      packetLoss,
      latency,
      status
    }
  });

  // Broadcast metric update
  broadcastMetric(device.id, newMetric);

  // 5. Evaluate Alerts & Incident Triggering (if NOT under maintenance)
  if (!isMaintenance) {
    if (status === 'DOWN') {
      // Primary device down alert
      await correlateAndProcessAlert({
        deviceId: device.id,
        severity: 'CRITICAL',
        description: `Device Down: hostname ${device.hostname} is unreachable (Ping check failed).`,
        metricType: 'latency',
        metricValue: -1
      });
    } else {
      // Device is back up, auto-resolve DOWN alerts
      await autoResolveAlerts(device.id, 'Device Down');
      await autoResolveAlerts(device.id, 'Agent Offline');

      // Check remaining metric thresholds against active AlertRules
      const rules = await prisma.alertRule.findMany({
        where: { deviceType: device.deviceType, active: true }
      });

      for (const rule of rules) {
        let valueToCheck = 0;
        if (rule.metricName === 'cpu') valueToCheck = cpu;
        else if (rule.metricName === 'memory') valueToCheck = mem;
        else if (rule.metricName === 'disk') valueToCheck = disk;
        else if (rule.metricName === 'latency') valueToCheck = latency;
        else if (rule.metricName === 'packetLoss') valueToCheck = packetLoss;

        let breached = false;
        if (rule.operator === 'GT') breached = valueToCheck > rule.threshold;
        else if (rule.operator === 'LT') breached = valueToCheck < rule.threshold;
        else if (rule.operator === 'EQ') breached = valueToCheck === rule.threshold;

        if (breached) {
          const desc = `${rule.name}: ${rule.metricName} is ${valueToCheck.toFixed(1)}% (Threshold: ${rule.operator} ${rule.threshold})`;
          await correlateAndProcessAlert({
            deviceId: device.id,
            severity: rule.severity as any,
            description: desc,
            metricType: rule.metricName,
            metricValue: valueToCheck
          });
        } else {
          // Rule cleared, auto-resolve alerts matching the rule name
          await autoResolveAlerts(device.id, rule.name);
        }
      }
    }
  }
}

/**
 * Starts the central NetPulse polling loop.
 */
export function startMonitoringEngine() {
  if (engineTimer) return;

  console.log('[Monitoring Engine] Starting NetPulse monitoring scheduler (10s intervals)...');

  const runLoop = async () => {
    try {
      const devices = await prisma.device.findMany();
      for (const device of devices) {
        // Poll devices sequentially or concurrently in batches to avoid thread pool starvation
        await pollDevice(device);
      }
    } catch (error) {
      console.error('[Monitoring Engine] Error in monitoring cycle:', error);
    }
  };

  // Run immediately, then repeat
  runLoop();
  engineTimer = setInterval(runLoop, 10000);
}

/**
 * Stops the monitoring engine loop.
 */
export function stopMonitoringEngine() {
  if (engineTimer) {
    clearInterval(engineTimer);
    engineTimer = null;
    console.log('[Monitoring Engine] Monitoring engine scheduler stopped.');
  }
}
