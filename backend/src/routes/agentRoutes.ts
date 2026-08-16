import { Router } from 'express';
import { processAgentHeartbeat } from '../services/agentService';

const router = Router();

/**
 * POST /api/agent/heartbeat
 * Receives metric report payload from a NetPulse Agent client.
 * Uses custom API Token verification header.
 */
router.post('/heartbeat', async (req, res) => {
  const token = req.headers['x-agent-token'] || req.headers['X-Agent-Token'];

  if (!token || typeof token !== 'string') {
    return res.status(401).json({ error: 'Unauthorized: X-Agent-Token header is missing.' });
  }

  const { cpuUtilization, memoryUtilization, diskUtilization, bandwidthIn, bandwidthOut, activeProcesses, interfaces } = req.body;

  if (cpuUtilization === undefined || memoryUtilization === undefined || diskUtilization === undefined) {
    return res.status(400).json({ error: 'Bad Request: Missing metric values in heartbeat payload.' });
  }

  try {
    const result = await processAgentHeartbeat(token, {
      agentToken: token,
      cpuUtilization,
      memoryUtilization,
      diskUtilization,
      bandwidthIn: bandwidthIn || 0,
      bandwidthOut: bandwidthOut || 0,
      activeProcesses: activeProcesses || [],
      interfaces: interfaces || []
    });

    res.json(result);
  } catch (err: any) {
    console.warn(`[Agent Gateway] Heartbeat warning for token ${token}:`, err.message);
    res.status(400).json({ error: err.message || 'Failed to process heartbeat.' });
  }
});

export default router;
