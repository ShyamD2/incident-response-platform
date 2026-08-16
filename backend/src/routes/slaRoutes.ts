import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateJWT, authorizeRoles } from '../middleware/authMiddleware';

const router = Router();
const prisma = new PrismaClient();

/**
 * GET /api/sla-policies
 * Fetch all SLA policies
 */
router.get('/', authenticateJWT, async (req, res) => {
  try {
    const policies = await prisma.slaPolicy.findMany({
      orderBy: { severity: 'asc' }
    });
    res.json(policies);
  } catch (err: any) {
    console.error('Fetch SLA policies error:', err);
    res.status(500).json({ error: 'Failed to retrieve SLA policies.' });
  }
});

/**
 * POST /api/sla-policies
 * Create a new SLA policy (Admin only)
 */
router.post('/', authenticateJWT, authorizeRoles('ADMIN'), async (req, res) => {
  const { name, severity, ackLimitSeconds, resLimitSeconds } = req.body;

  if (!name || !severity || ackLimitSeconds === undefined || resLimitSeconds === undefined) {
    return res.status(400).json({ error: 'Please provide all required SLA fields.' });
  }

  try {
    const policy = await prisma.slaPolicy.create({
      data: {
        name,
        severity,
        ackLimitSeconds: parseInt(ackLimitSeconds, 10),
        resLimitSeconds: parseInt(resLimitSeconds, 10)
      }
    });

    // Log Activity
    await prisma.activityLog.create({
      data: {
        userId: (req as any).user.id,
        action: 'SLA Policy Created',
        module: 'SETTING',
        details: `Created SLA policy ${name} for severity ${severity}`
      }
    });

    res.status(201).json(policy);
  } catch (err: any) {
    console.error('Create SLA policy error:', err);
    res.status(500).json({ error: 'Failed to create SLA policy.' });
  }
});

/**
 * PUT /api/sla-policies/:id
 * Update an SLA policy configuration (Admin only)
 */
router.put('/:id', authenticateJWT, authorizeRoles('ADMIN'), async (req, res) => {
  const { name, ackLimitSeconds, resLimitSeconds } = req.body;

  try {
    const updated = await prisma.slaPolicy.update({
      where: { id: req.params.id },
      data: {
        name,
        ackLimitSeconds: ackLimitSeconds ? parseInt(ackLimitSeconds, 10) : undefined,
        resLimitSeconds: resLimitSeconds ? parseInt(resLimitSeconds, 10) : undefined
      }
    });

    // Log Activity
    await prisma.activityLog.create({
      data: {
        userId: (req as any).user.id,
        action: 'SLA Policy Updated',
        module: 'SETTING',
        details: `Updated SLA policy limits for ${updated.name}`
      }
    });

    res.json(updated);
  } catch (err: any) {
    console.error('Update SLA policy error:', err);
    res.status(500).json({ error: 'Failed to update SLA policy.' });
  }
});

export default router;
