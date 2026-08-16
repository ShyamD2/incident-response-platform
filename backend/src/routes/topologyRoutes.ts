import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateJWT } from '../middleware/authMiddleware';

const router = Router();
const prisma = new PrismaClient();

/**
 * GET /api/topology
 * Retrieve nodes and links graph data for site topology rendering
 */
router.get('/', authenticateJWT, async (req, res) => {
  try {
    const devices = await prisma.device.findMany({
      include: { site: true }
    });

    const sites = await prisma.site.findMany();

    const links = await prisma.deviceLink.findMany();

    // Format nodes for React graph
    const nodes = devices.map(d => ({
      id: d.id,
      label: d.hostname,
      ipAddress: d.ipAddress,
      type: d.deviceType, // ROUTER, SWITCH, etc.
      status: d.status, // HEALTHY, DOWN, etc.
      siteId: d.siteId,
      siteName: d.site.name,
      location: d.location,
      vendor: d.vendor,
      model: d.model,
      parentDeviceId: d.parentDeviceId
    }));

    res.json({
      sites: sites.map(s => ({ id: s.id, name: s.name, location: s.location })),
      nodes,
      links: links.map(l => ({
        id: l.id,
        source: l.sourceId,
        target: l.targetId,
        sourceInterface: l.sourceInterface,
        targetInterface: l.targetInterface,
        bandwidth: l.bandwidth,
        utilization: l.utilization,
        type: l.type // WAN, LAN, REDUNDANT
      }))
    });
  } catch (err: any) {
    console.error('Fetch topology error:', err);
    res.status(500).json({ error: 'Failed to retrieve network topology.' });
  }
});

export default router;
