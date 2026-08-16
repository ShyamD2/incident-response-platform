import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateJWT, authorizeRoles } from '../middleware/authMiddleware';

const router = Router();
const prisma = new PrismaClient();

/**
 * GET /api/users
 * List all registered users (Admin only)
 */
router.get('/', authenticateJWT, authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        createdAt: true
      },
      orderBy: { email: 'asc' }
    });
    res.json(users);
  } catch (err: any) {
    console.error('Fetch users error:', err);
    res.status(500).json({ error: 'Failed to retrieve users.' });
  }
});

/**
 * PUT /api/users/:id/role
 * Update user role (Admin only)
 */
router.put('/:id/role', authenticateJWT, authorizeRoles('ADMIN'), async (req: any, res) => {
  const { role } = req.body;
  const adminId = req.user.id;

  if (!role || !['ADMIN', 'ENGINEER', 'NOC_OPERATOR', 'VIEWER'].includes(role)) {
    return res.status(400).json({ error: 'Please provide a valid user role.' });
  }

  try {
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    if (user.id === adminId) {
      return res.status(400).json({ error: 'Administrators cannot demote themselves.' });
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: { role },
      select: { id: true, email: true, firstName: true, lastName: true, role: true }
    });

    // Log Activity
    await prisma.activityLog.create({
      data: {
        userId: adminId,
        action: 'User Role Updated',
        module: 'USER',
        details: `Updated role of user ${user.email} to ${role}`
      }
    });

    res.json(updatedUser);
  } catch (err: any) {
    console.error('Update user role error:', err);
    res.status(500).json({ error: 'Failed to update user role.' });
  }
});

export default router;
