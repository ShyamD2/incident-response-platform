import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateJWT, authorizeRoles } from '../middleware/authMiddleware';
import { broadcastIncident } from '../sockets/socketManager';

const router = Router();
const prisma = new PrismaClient();

/**
 * GET /api/incidents
 * Fetch list of incidents with filters
 */
router.get('/', authenticateJWT, async (req, res) => {
  const { status, assignedEngineerId, priority } = req.query;
  const whereClause: any = {};

  if (status) whereClause.status = String(status);
  if (assignedEngineerId) whereClause.assignedEngineerId = String(assignedEngineerId);
  if (priority) {
    whereClause.slaPolicy = { severity: String(priority) };
  }

  try {
    const incidents = await prisma.incident.findMany({
      where: whereClause,
      include: {
        assignedEngineer: { select: { id: true, firstName: true, lastName: true, email: true } },
        slaPolicy: true,
        devices: { include: { device: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(incidents);
  } catch (err: any) {
    console.error('Fetch incidents error:', err);
    res.status(500).json({ error: 'Failed to retrieve incidents.' });
  }
});

/**
 * GET /api/incidents/:id
 * Get complete details of an incident for the Incident Room Dashboard
 */
router.get('/:id', authenticateJWT, async (req, res) => {
  try {
    const incident = await prisma.incident.findUnique({
      where: { id: req.params.id },
      include: {
        assignedEngineer: { select: { id: true, firstName: true, lastName: true, email: true } },
        slaPolicy: true,
        devices: { include: { device: { include: { site: true } } } },
        alerts: { include: { device: true } },
        timeline: {
          include: { user: { select: { firstName: true, lastName: true, role: true } } },
          orderBy: { timestamp: 'desc' }
        },
        comments: {
          include: { user: { select: { id: true, firstName: true, lastName: true, role: true } } },
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!incident) {
      return res.status(404).json({ error: 'Incident not found.' });
    }

    res.json(incident);
  } catch (err: any) {
    console.error('Fetch incident detail error:', err);
    res.status(500).json({ error: 'Failed to retrieve incident details.' });
  }
});

/**
 * POST /api/incidents/:id/assign
 * Assign or claim an incident (Operator / Engineer / Admin)
 */
router.post('/:id/assign', authenticateJWT, authorizeRoles('ADMIN', 'ENGINEER', 'NOC_OPERATOR'), async (req: any, res) => {
  const { assignedEngineerId } = req.body;
  const userId = req.user.id;

  try {
    const incident = await prisma.incident.findUnique({ where: { id: req.params.id } });
    if (!incident) return res.status(404).json({ error: 'Incident not found.' });

    const engineerId = assignedEngineerId || userId; // Claim if no engineerId passed
    const engineer = await prisma.user.findUnique({ where: { id: engineerId } });

    if (!engineer) {
      return res.status(400).json({ error: 'Assigned engineer user not found.' });
    }

    const updatedIncident = await prisma.incident.update({
      where: { id: req.params.id },
      data: {
        assignedEngineerId: engineerId,
        status: incident.status === 'OPEN' ? 'INVESTIGATING' : incident.status,
        updatedAt: new Date()
      }
    });

    // Create Timeline Event
    await prisma.incidentTimeline.create({
      data: {
        incidentId: incident.id,
        userId,
        description: `Incident assigned to ${engineer.firstName} ${engineer.lastName}. Status updated to ${incident.status === 'OPEN' ? 'INVESTIGATING' : incident.status}.`,
        actionType: 'ASSIGNMENT'
      }
    });

    // Log Activity
    await prisma.activityLog.create({
      data: {
        userId,
        action: 'Incident Assigned',
        module: 'INCIDENT',
        details: `Assigned incident ${incident.incidentId} to ${engineer.firstName} ${engineer.lastName}`
      }
    });

    // Refetch complete incident and broadcast
    const completeIncident = await prisma.incident.findUnique({
      where: { id: incident.id },
      include: {
        devices: { include: { device: true } },
        alerts: { include: { device: true } },
        timeline: { orderBy: { timestamp: 'desc' } },
        comments: { include: { user: true }, orderBy: { createdAt: 'desc' } }
      }
    });
    if (completeIncident) broadcastIncident(completeIncident);

    // Send user notification
    await prisma.notification.create({
      data: {
        userId: engineerId,
        title: 'Incident Assigned',
        message: `Incident ${incident.incidentId} has been assigned to you.`,
        type: 'INCIDENT_ASSIGNMENT'
      }
    });

    res.json(completeIncident);
  } catch (err: any) {
    console.error('Assign incident error:', err);
    res.status(500).json({ error: 'Failed to assign incident.' });
  }
});

/**
 * POST /api/incidents/:id/status
 * Update incident status manually
 */
router.post('/:id/status', authenticateJWT, authorizeRoles('ADMIN', 'ENGINEER', 'NOC_OPERATOR'), async (req: any, res) => {
  const { status, rootCause, resolutionNotes } = req.body;
  const userId = req.user.id;

  try {
    const incident = await prisma.incident.findUnique({ where: { id: req.params.id } });
    if (!incident) return res.status(404).json({ error: 'Incident not found.' });

    const dataUpdate: any = {
      status,
      updatedAt: new Date()
    };

    if (rootCause) dataUpdate.rootCauseDetails = rootCause;
    if (status === 'RESOLVED') {
      dataUpdate.resolvedAt = new Date();
    }
    if (status === 'CLOSED') {
      dataUpdate.closedAt = new Date();
    }

    const updatedIncident = await prisma.incident.update({
      where: { id: req.params.id },
      data: dataUpdate
    });

    // Create Timeline Event
    await prisma.incidentTimeline.create({
      data: {
        incidentId: incident.id,
        userId,
        description: `Incident status updated to ${status}. ${resolutionNotes ? 'Notes: ' + resolutionNotes : ''}`,
        actionType: status === 'RESOLVED' ? 'RESOLVED' : 'STATUS_CHANGE'
      }
    });

    // Log Activity
    await prisma.activityLog.create({
      data: {
        userId,
        action: 'Incident Status Updated',
        module: 'INCIDENT',
        details: `Updated incident ${incident.incidentId} status to ${status}`
      }
    });

    // If incident resolved, auto-resolve all linked active alerts
    if (status === 'RESOLVED') {
      const activeAlerts = await prisma.alert.findMany({
        where: { incidentId: incident.id, status: 'ACTIVE' }
      });
      for (const alert of activeAlerts) {
        await prisma.alert.update({
          where: { id: alert.id },
          data: { status: 'RESOLVED', updatedAt: new Date() }
        });
      }
    }

    // Refetch complete incident and broadcast
    const completeIncident = await prisma.incident.findUnique({
      where: { id: incident.id },
      include: {
        devices: { include: { device: true } },
        alerts: { include: { device: true } },
        timeline: { orderBy: { timestamp: 'desc' } },
        comments: { include: { user: true }, orderBy: { createdAt: 'desc' } }
      }
    });
    if (completeIncident) broadcastIncident(completeIncident);

    res.json(completeIncident);
  } catch (err: any) {
    console.error('Update incident status error:', err);
    res.status(500).json({ error: 'Failed to update incident status.' });
  }
});

/**
 * POST /api/incidents/:id/comment
 * Post a comment to the incident timeline
 */
router.post('/:id/comment', authenticateJWT, authorizeRoles('ADMIN', 'ENGINEER', 'NOC_OPERATOR'), async (req: any, res) => {
  const { comment } = req.body;
  const userId = req.user.id;

  if (!comment) {
    return res.status(400).json({ error: 'Comment content is required.' });
  }

  try {
    const incident = await prisma.incident.findUnique({ where: { id: req.params.id } });
    if (!incident) return res.status(404).json({ error: 'Incident not found.' });

    const newComment = await prisma.incidentComment.create({
      data: {
        incidentId: incident.id,
        userId,
        comment
      },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, role: true } }
      }
    });

    // Timeline Log
    await prisma.incidentTimeline.create({
      data: {
        incidentId: incident.id,
        userId,
        description: `Comment added by ${req.user.firstName} ${req.user.lastName}: "${comment.substring(0, 50)}${comment.length > 50 ? '...' : ''}"`,
        actionType: 'COMMENT'
      }
    });

    // Refetch and broadcast updated incident
    const completeIncident = await prisma.incident.findUnique({
      where: { id: incident.id },
      include: {
        devices: { include: { device: true } },
        alerts: { include: { device: true } },
        timeline: { orderBy: { timestamp: 'desc' } },
        comments: { include: { user: true }, orderBy: { createdAt: 'desc' } }
      }
    });
    if (completeIncident) broadcastIncident(completeIncident);

    res.json(newComment);
  } catch (err: any) {
    console.error('Add incident comment error:', err);
    res.status(500).json({ error: 'Failed to add comment.' });
  }
});

export default router;
