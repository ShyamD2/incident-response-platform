import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateJWT, authorizeRoles } from '../middleware/authMiddleware';

const router = Router();
const prisma = new PrismaClient();

/**
 * GET /api/logs
 * Retrieve all activity logs (Admin only)
 */
router.get('/', authenticateJWT, authorizeRoles('ADMIN'), async (req, res) => {
  const { module, search } = req.query;

  const whereClause: any = {};
  if (module) whereClause.module = String(module);
  if (search) {
    whereClause.OR = [
      { action: { contains: String(search) } },
      { details: { contains: String(search) } },
      { user: { email: { contains: String(search) } } }
    ];
  }

  try {
    const logs = await prisma.activityLog.findMany({
      where: whereClause,
      include: {
        user: { select: { firstName: true, lastName: true, email: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: 200 // Limit to most recent 200 logs
    });
    res.json(logs);
  } catch (err: any) {
    console.error('Fetch activity logs error:', err);
    res.status(500).json({ error: 'Failed to retrieve activity audit logs.' });
  }
});

export default router;
