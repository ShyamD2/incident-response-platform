import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateJWT, authorizeRoles } from '../middleware/authMiddleware';

const router = Router();
const prisma = new PrismaClient();

/**
 * GET /api/maintenance
 * Fetch all maintenance windows
 */
router.get('/', authenticateJWT, async (req, res) => {
  try {
    const windows = await prisma.maintenanceWindow.findMany({
      include: {
        device: { select: { hostname: true, ipAddress: true, status: true } }
      },
      orderBy: { startTime: 'asc' }
    });
    res.json(windows);
  } catch (err: any) {
    console.error('Fetch maintenance error:', err);
    res.status(500).json({ error: 'Failed to retrieve maintenance windows.' });
  }
});

/**
 * POST /api/maintenance
 * Create a new maintenance window (Admin/Engineer only)
 */
router.post('/', authenticateJWT, authorizeRoles('ADMIN', 'ENGINEER'), async (req: any, res) => {
  const { deviceId, name, startTime, endTime } = req.body;

  if (!deviceId || !name || !startTime || !endTime) {
    return res.status(400).json({ error: 'Please provide deviceId, window description name, startTime, and endTime.' });
  }

  try {
    const dev = await prisma.device.findUnique({ where: { id: deviceId } });
    if (!dev) return res.status(404).json({ error: 'Device not found.' });

    const newWindow = await prisma.maintenanceWindow.create({
      data: {
        deviceId,
        name,
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        active: true
      },
      include: {
        device: { select: { hostname: true } }
      }
    });

    // Log Activity
    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'Maintenance Scheduled',
        module: 'DEVICE',
        details: `Scheduled maintenance window "${name}" for device ${newWindow.device.hostname}`
      }
    });

    res.status(201).json(newWindow);
  } catch (err: any) {
    console.error('Create maintenance window error:', err);
    res.status(500).json({ error: 'Failed to schedule maintenance window.' });
  }
});

/**
 * POST /api/maintenance/delete/:id
 * Delete/Cancel a maintenance window
 */
router.post('/delete/:id', authenticateJWT, authorizeRoles('ADMIN', 'ENGINEER'), async (req: any, res) => {
  const userId = req.user.id;

  try {
    const window = await prisma.maintenanceWindow.findUnique({
      where: { id: req.params.id },
      include: { device: true }
    });

    if (!window) return res.status(404).json({ error: 'Maintenance window not found.' });

    await prisma.maintenanceWindow.delete({ where: { id: req.params.id } });

    // Log Activity
    await prisma.activityLog.create({
      data: {
        userId,
        action: 'Maintenance Cancelled',
        module: 'DEVICE',
        details: `Cancelled maintenance window "${window.name}" on device ${window.device.hostname}`
      }
    });

    res.json({ message: 'Maintenance window successfully cancelled.' });
  } catch (err: any) {
    console.error('Cancel maintenance window error:', err);
    res.status(500).json({ error: 'Failed to cancel maintenance window.' });
  }
});

export default router;
