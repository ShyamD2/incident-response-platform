import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateJWT } from '../middleware/authMiddleware';

const router = Router();
const prisma = new PrismaClient();

/**
 * GET /api/analytics/summary
 * Calculate core incident metrics (MTTR, MTTA, SLA compliance) and health distribution
 */
router.get('/summary', authenticateJWT, async (req, res) => {
  try {
    // 1. Fetch resolved incidents to calculate MTTR
    const resolvedIncidents = await prisma.incident.findMany({
      where: {
        status: { in: ['RESOLVED', 'CLOSED'] },
        resolvedAt: { not: null }
      }
    });

    let totalMttrMinutes = 0;
    resolvedIncidents.forEach(inc => {
      if (inc.resolvedAt) {
        const diffMs = inc.resolvedAt.getTime() - inc.createdAt.getTime();
        totalMttrMinutes += diffMs / (1000 * 60);
      }
    });
    const mttr = resolvedIncidents.length > 0 ? Math.round(totalMttrMinutes / resolvedIncidents.length) : 0;

    // 2. Fetch incidents with assignments to calculate MTTA
    const assignedIncidents = await prisma.incident.findMany({
      where: {
        status: { not: 'OPEN' }
      },
      include: {
        timeline: {
          where: { actionType: 'ASSIGNMENT' },
          orderBy: { timestamp: 'asc' },
          take: 1
        }
      }
    });

    let totalMttaMinutes = 0;
    let countedAssigned = 0;
    assignedIncidents.forEach(inc => {
      if (inc.timeline.length > 0) {
        const diffMs = inc.timeline[0].timestamp.getTime() - inc.createdAt.getTime();
        totalMttaMinutes += diffMs / (1000 * 60);
        countedAssigned++;
      }
    });
    const mtta = countedAssigned > 0 ? Math.round(totalMttaMinutes / countedAssigned) : 0;

    // 3. SLA Compliance (percentage of incidents with NO SLA breaches)
    const totalIncidentsCount = await prisma.incident.count();
    const breachedIncidentsCount = await prisma.incident.count({
      where: {
        OR: [
          { slaBreachAck: true },
          { slaBreachResolve: true }
        ]
      }
    });
    const slaCompliance = totalIncidentsCount > 0 
      ? Math.round(((totalIncidentsCount - breachedIncidentsCount) / totalIncidentsCount) * 100) 
      : 100;

    // 4. Device health summary (HEALTHY, WARNING, DOWN, MAINTENANCE)
    const devices = await prisma.device.findMany({
      select: { status: true }
    });

    const statusCounts = { HEALTHY: 0, WARNING: 0, DOWN: 0, MAINTENANCE: 0 };
    devices.forEach(d => {
      if (d.status in statusCounts) {
        statusCounts[d.status as keyof typeof statusCounts]++;
      }
    });

    // 5. Site availability
    const sites = await prisma.site.findMany({
      include: { devices: true }
    });

    const siteAvailability = sites.map(s => {
      if (s.devices.length === 0) return { siteId: s.id, siteName: s.name, availability: 100 };
      const totalUptime = s.devices.reduce((acc, d) => acc + d.uptime, 0);
      return {
        siteId: s.id,
        siteName: s.name,
        availability: parseFloat((totalUptime / s.devices.length).toFixed(2))
      };
    });

    // 6. Most unstable devices (Top 5 based on alert count)
    const activeAlertCounts = await prisma.alert.groupBy({
      by: ['deviceId'],
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 5
    });

    const unstableDevices = await Promise.all(activeAlertCounts.map(async item => {
      const dev = await prisma.device.findUnique({
        where: { id: item.deviceId },
        select: { hostname: true, deviceType: true, ipAddress: true }
      });
      return {
        hostname: dev?.hostname || 'Unknown',
        type: dev?.deviceType || 'Unknown',
        ip: dev?.ipAddress || '',
        alertCount: item._count.id
      };
    }));

    // 7. Most affected sites (Top sites by alert count)
    const siteAlertCounts = await prisma.alert.findMany({
      select: {
        device: {
          select: { site: { select: { name: true } } }
        }
      }
    });

    const siteAlertMap = new Map<string, number>();
    siteAlertCounts.forEach(a => {
      const name = a.device?.site?.name || 'Unknown';
      siteAlertMap.set(name, (siteAlertMap.get(name) || 0) + 1);
    });

    const affectedSites = Array.from(siteAlertMap.entries())
      .map(([name, count]) => ({ siteName: name, alertCount: count }))
      .sort((a, b) => b.alertCount - a.alertCount)
      .slice(0, 5);

    res.json({
      mttr,
      mtta,
      slaCompliance,
      deviceHealthDistribution: statusCounts,
      siteAvailability,
      unstableDevices,
      affectedSites
    });
  } catch (err: any) {
    console.error('Fetch analytics summary error:', err);
    res.status(500).json({ error: 'Failed to calculate analytics summary.' });
  }
});

/**
 * GET /api/analytics/trends
 * Returns trend datasets for chart representations
 */
router.get('/trends', authenticateJWT, async (req, res) => {
  try {
    const now = new Date();
    const trendData: any[] = [];

    // Construct mock 7-day trend logs (using dates relative to today)
    for (let i = 6; i >= 0; i--) {
      const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const label = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      
      // Calculate random but realistic historical data metrics relative to that date
      trendData.push({
        date: label,
        outages: Math.floor(Math.random() * 3) + (i === 1 ? 4 : 0), // spike yesterday
        alerts: Math.floor(Math.random() * 15) + 5,
        avgLatency: Math.floor(Math.random() * 10) + 15,
        packetLoss: parseFloat((Math.random() * 1.5).toFixed(2))
      });
    }

    res.json(trendData);
  } catch (err: any) {
    console.error('Fetch trend logs error:', err);
    res.status(500).json({ error: 'Failed to calculate trend statistics.' });
  }
});

export default router;
