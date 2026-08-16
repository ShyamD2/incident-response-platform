import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateJWT, authorizeRoles } from '../middleware/authMiddleware';
import { isIP } from 'net';

const router = Router();
const prisma = new PrismaClient();

/**
 * GET /api/devices
 * Fetch all devices with optional search/filters
 */
router.get('/', authenticateJWT, async (req, res) => {
  const { siteId, status, deviceType, search } = req.query;

  const whereClause: any = {};

  if (siteId) whereClause.siteId = String(siteId);
  if (status) whereClause.status = String(status);
  if (deviceType) whereClause.deviceType = String(deviceType);
  if (search) {
    whereClause.OR = [
      { hostname: { contains: String(search) } },
      { ipAddress: { contains: String(search) } },
      { vendor: { contains: String(search) } },
      { model: { contains: String(search) } }
    ];
  }

  try {
    const devices = await prisma.device.findMany({
      where: whereClause,
      include: {
        site: true,
        assignedEngineer: {
          select: { id: true, firstName: true, lastName: true, email: true }
        }
      },
      orderBy: { hostname: 'asc' }
    });

    res.json(devices);
  } catch (err: any) {
    console.error('Fetch devices error:', err);
    res.status(500).json({ error: 'Failed to retrieve devices.' });
  }
});

/**
 * GET /api/devices/:id
 * Retrieve individual device profile and latest state
 */
router.get('/:id', authenticateJWT, async (req, res) => {
  try {
    const device = await prisma.device.findUnique({
      where: { id: req.params.id },
      include: {
        site: true,
        parentDevice: true,
        childDevices: true,
        assignedEngineer: {
          select: { id: true, firstName: true, lastName: true, email: true }
        },
        alerts: {
          where: { status: 'ACTIVE' },
          orderBy: { timestamp: 'desc' }
        },
        maintenanceWindows: {
          where: { endTime: { gte: new Date() }, active: true }
        }
      }
    });

    if (!device) {
      return res.status(404).json({ error: 'Device not found.' });
    }

    res.json(device);
  } catch (err: any) {
    console.error('Fetch device detail error:', err);
    res.status(500).json({ error: 'Failed to retrieve device details.' });
  }
});

/**
 * GET /api/devices/:id/metrics
 * Fetch historical device metrics for charting
 */
router.get('/:id/metrics', authenticateJWT, async (req, res) => {
  const { hours = 24 } = req.query;
  const cutoff = new Date(Date.now() - parseInt(String(hours), 10) * 60 * 60 * 1000);

  try {
    const metrics = await prisma.deviceMetric.findMany({
      where: {
        deviceId: req.params.id,
        timestamp: { gte: cutoff }
      },
      orderBy: { timestamp: 'asc' }
    });

    res.json(metrics);
  } catch (err: any) {
    console.error('Fetch device metrics error:', err);
    res.status(500).json({ error: 'Failed to retrieve device metrics.' });
  }
});

/**
 * POST /api/devices
 * Create a new network device (Admin only)
 */
router.post('/', authenticateJWT, authorizeRoles('ADMIN'), async (req, res) => {
  const {
    hostname,
    ipAddress,
    deviceType,
    vendor,
    model,
    location,
    siteId,
    parentDeviceId,
    monitoringInterval,
    pingEnabled,
    snmpEnabled,
    snmpCommunity,
    tcpPortChecks,
    httpUrlCheck,
    dnsCheckHost,
    agentToken,
    assignedEngineerId
  } = req.body;
if (!hostname || !ipAddress || !deviceType || !siteId) {
  return res.status(400).json({ error: 'Hostname, IP Address, Device Type, and Site ID are required fields.' });
}

if (!isIP(ipAddress)) {
  return res.status(400).json({ error: 'Invalid IP address format.' });
}

  try {
    const newDevice = await prisma.device.create({
      data: {
        hostname,
        ipAddress,
        deviceType,
        vendor: vendor || 'Generic',
        model: model || 'Generic',
        location: location || 'Rack Room',
        siteId,
        parentDeviceId: parentDeviceId || null,
        monitoringInterval: monitoringInterval ? parseInt(monitoringInterval, 10) : 10,
        pingEnabled: pingEnabled !== undefined ? !!pingEnabled : true,
        snmpEnabled: !!snmpEnabled,
        snmpCommunity: snmpCommunity || 'public',
        tcpPortChecks: tcpPortChecks || '',
        httpUrlCheck: httpUrlCheck || '',
        dnsCheckHost: dnsCheckHost || '',
        agentToken: agentToken || null,
        assignedEngineerId: assignedEngineerId || null  
      }
    });

    // Log Activity
    await prisma.activityLog.create({
      data: {
        userId: (req as any).user.id,
        action: 'Device Created',
        module: 'DEVICE',
        details: `Created device ${hostname} (${ipAddress})`
      }
    });

    res.status(201).json(newDevice);
  } catch (err: any) {
    console.error('Create device error:', err);
    if (err.code === 'P2002') {
      return res.status(400).json({ error: 'A device with this hostname or IP Address already exists.' });
    }
    res.status(500).json({ error: 'Failed to create device.' });
  }
});

/**
 * PUT /api/devices/:id
 * Update configuration of an existing device (Admin/Engineer only)
 */
router.put('/:id', authenticateJWT, authorizeRoles('ADMIN', 'ENGINEER'), async (req, res) => {
  const {
    hostname,
    ipAddress,
    deviceType,
    vendor,
    model,
    location,
    siteId,
    parentDeviceId,
    monitoringInterval,
    pingEnabled,
    snmpEnabled,
    snmpCommunity,
    tcpPortChecks,
    httpUrlCheck,
    dnsCheckHost,
    agentToken,
    assignedEngineerId
  } = req.body;

  try {
    const updatedDevice = await prisma.device.update({
      where: { id: req.params.id },
      data: {
        hostname,
        ipAddress,
        deviceType,
        vendor,
        model,
        location,
        siteId,
        parentDeviceId: parentDeviceId || null,
        monitoringInterval: monitoringInterval ? parseInt(monitoringInterval, 10) : undefined,
        pingEnabled: pingEnabled !== undefined ? !!pingEnabled : undefined,
        snmpEnabled: snmpEnabled !== undefined ? !!snmpEnabled : undefined,
        snmpCommunity,
        tcpPortChecks,
        httpUrlCheck,
        dnsCheckHost,
        agentToken: agentToken || null,
        assignedEngineerId: assignedEngineerId || null
      }
    });

    // Log Activity
    await prisma.activityLog.create({
      data: {
        userId: (req as any).user.id,
        action: 'Device Updated',
        module: 'DEVICE',
        details: `Updated device config for ${updatedDevice.hostname}`
      }
    });

    res.json(updatedDevice);
  } catch (err: any) {
    console.error('Update device error:', err);
    res.status(500).json({ error: 'Failed to update device details.' });
  }
});

/**
 * DELETE /api/devices/:id
 * Delete a device (Admin only)
 */
router.post('/delete/:id', authenticateJWT, authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const device = await prisma.device.findUnique({ where: { id: req.params.id } });
    if (!device) {
      return res.status(404).json({ error: 'Device not found.' });
    }

    await prisma.device.delete({
      where: { id: req.params.id }
    });

    // Log Activity
    await prisma.activityLog.create({
      data: {
        userId: (req as any).user.id,
        action: 'Device Deleted',
        module: 'DEVICE',
        details: `Deleted device ${device.hostname}`
      }
    });

    res.json({ message: 'Device successfully deleted.' });
  } catch (err: any) {
    console.error('Delete device error:', err);
    res.status(500).json({ error: 'Failed to delete device.' });
  }
});

export default router;
