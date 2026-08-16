import { PrismaClient } from '@prisma/client';
import { AgentHeartbeatPayload } from '../types';
import { broadcastMetric, broadcastDeviceUpdate } from '../sockets/socketManager';

const prisma = new PrismaClient();

export async function processAgentHeartbeat(token: string, payload: AgentHeartbeatPayload) {
  // Find device associated with this token
  const device = await prisma.device.findUnique({
    where: { agentToken: token }
  });

  if (!device) {
    throw new Error('Device not found or invalid agent token.');
  }

  const now = new Date();

  // Determine health status based on metric thresholds
  let status = 'HEALTHY';
  if (payload.cpuUtilization > 95 || payload.memoryUtilization > 95 || payload.diskUtilization > 95) {
    status = 'WARNING';
  }

  // Update device record with status and last response time
  await prisma.device.update({
    where: { id: device.id },
    data: {
      status,
      agentLastSeen: now,
      lastResponseTime: 5 // mock latency for agent response, typically negligible
    }
  });

  // Save detailed agent metrics to DB
  const metric = await prisma.deviceMetric.create({
    data: {
      deviceId: device.id,
      cpuUtilization: payload.cpuUtilization,
      memoryUtilization: payload.memoryUtilization,
      diskUtilization: payload.diskUtilization,
      interfaceUtilization: (payload.bandwidthIn + payload.bandwidthOut) / 1_000_000, // in Mbps
      packetLoss: 0.0,
      latency: 5,
      status,
      agentBandwidthIn: payload.bandwidthIn,
      agentBandwidthOut: payload.bandwidthOut,
      agentActiveProcesses: JSON.stringify(payload.activeProcesses),
      agentInterfaces: JSON.stringify(payload.interfaces)
    }
  });

  // Refetch complete device details to broadcast
  const updatedDevice = await prisma.device.findUnique({
    where: { id: device.id },
    include: { site: true }
  });

  broadcastDeviceUpdate(updatedDevice);
  broadcastMetric(device.id, metric);

  // Return status
  return {
    success: true,
    deviceId: device.id,
    hostname: device.hostname,
    status
  };
}
