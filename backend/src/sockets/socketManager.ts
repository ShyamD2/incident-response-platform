import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';

let io: Server | null = null;

export function initSocketServer(server: HttpServer) {
  io = new Server(server, {
    cors: {
      origin: '*', // In production, restrict this to the frontend origin
      methods: ['GET', 'POST']
    }
  });

  io.on('connection', (socket: Socket) => {
    console.log(`[Socket.IO] Client connected: ${socket.id}`);

    // Join room for real-time console logs or specific sites if needed
    socket.on('subscribe:device', (deviceId: string) => {
      socket.join(`device:${deviceId}`);
      console.log(`[Socket.IO] Client ${socket.id} subscribed to device: ${deviceId}`);
    });

    socket.on('unsubscribe:device', (deviceId: string) => {
      socket.leave(`device:${deviceId}`);
      console.log(`[Socket.IO] Client ${socket.id} unsubscribed from device: ${deviceId}`);
    });

    socket.on('disconnect', () => {
      console.log(`[Socket.IO] Client disconnected: ${socket.id}`);
    });
  });

  return io;
}

export function getSocketServer(): Server {
  if (!io) {
    throw new Error('Socket.IO server has not been initialized!');
  }
  return io;
}

export function broadcastMetric(deviceId: string, metric: any) {
  if (!io) return;
  // Broadcast to global channel
  io.emit('metric:update', { deviceId, metric });
  // Broadcast to specific device channel if subscribed
  io.to(`device:${deviceId}`).emit('metric:device', metric);
}

export function broadcastAlert(alert: any) {
  if (!io) return;
  io.emit('alert:update', alert);
}

export function broadcastIncident(incident: any) {
  if (!io) return;
  io.emit('incident:update', incident);
}

export function broadcastDeviceUpdate(device: any) {
  if (!io) return;
  io.emit('device:update', device);
}

export function broadcastNotification(userId: string, notification: any) {
  if (!io) return;
  // Send specifically to this user (we can map socket IDs to user IDs if we implement room mapping)
  // For simplicity, broadcast and clients will filter or join their userId rooms
  io.emit(`notification:${userId}`, notification);
  io.emit('notification:global', notification); // or send globally
}
