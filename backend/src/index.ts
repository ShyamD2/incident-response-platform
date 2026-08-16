import express from 'express';
import { createServer } from 'http';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { PrismaClient } from '@prisma/client';

// Config & Sockets
import { initRedis } from './config/redisClient';
import { initSocketServer, broadcastIncident } from './sockets/socketManager';

// Monitoring & Background Services
import { startMonitoringEngine, stopMonitoringEngine } from './services/monitoringEngine';

// Routes
import authRoutes from './routes/authRoutes';
import deviceRoutes from './routes/deviceRoutes';
import alertRoutes from './routes/alertRoutes';
import incidentRoutes from './routes/incidentRoutes';
import topologyRoutes from './routes/topologyRoutes';
import analyticsRoutes from './routes/analyticsRoutes';
import agentRoutes from './routes/agentRoutes';
import slaRoutes from './routes/slaRoutes';
import maintenanceRoutes from './routes/maintenanceRoutes';
import userRoutes from './routes/userRoutes';
import logRoutes from './routes/logRoutes';

const app = express();
const httpServer = createServer(app);
const prisma = new PrismaClient();

const PORT = process.env.PORT || 5000;

// General API rate limiter — generous, since the dashboard polls several endpoints
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP, please try again after 15 minutes.' }
});

// Strict limiter just for auth endpoints — this is the one that actually matters for security
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts, please try again after 15 minutes.' }
});

// Configure Express Middlewares
app.use(helmet({
  crossOriginResourcePolicy: false // Allow React to load server assets/images if needed
}));
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Bind API Endpoints
app.use('/api/auth', authLimiter, authRoutes);
app.use(generalLimiter);
app.use('/api/devices', deviceRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/topology', topologyRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/agent', agentRoutes);
app.use('/api/sla-policies', slaRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api/users', userRoutes);
app.use('/api/logs', logRoutes);

// Simple status endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'UP', service: 'NetPulse Enterprise API', timestamp: new Date() });
});

/**
 * Background Scheduler checking for SLA Breaches every 30 seconds.
 */
let slaCheckerInterval: NodeJS.Timeout | null = null;
function startSlaPolicyChecker() {
  console.log('[SLA Monitor] Starting SLA compliance scanning (30s intervals)...');

  slaCheckerInterval = setInterval(async () => {
    try {
      const now = new Date();
      // Fetch open or active incidents
      const activeIncidents = await prisma.incident.findMany({
        where: {
          status: { in: ['OPEN', 'INVESTIGATING', 'IDENTIFIED', 'FIX_IN_PROGRESS', 'MONITORING'] }
        },
        include: { slaPolicy: true }
      });

      for (const incident of activeIncidents) {
        if (!incident.slaPolicy) continue;

        const ageSeconds = (now.getTime() - incident.createdAt.getTime()) / 1000;
        let updateNeeded = false;
        const updates: any = {};

        // 1. Check Acknowledge Breach (Incident remains OPEN and has exceeded limit)
        if (
          !incident.assignedEngineerId &&
          !incident.slaBreachAck &&
          ageSeconds > incident.slaPolicy.ackLimitSeconds
        ) {
          updates.slaBreachAck = true;
          updateNeeded = true;
          
          await prisma.incidentTimeline.create({
            data: {
              incidentId: incident.id,
              description: `SLA WARNING: Acknowledge SLA breach detected. Incident remains unassigned beyond ${incident.slaPolicy.ackLimitSeconds} seconds.`,
              actionType: 'SLA_BREACH'
            }
          });
          console.warn(`[SLA Monitor] SLA Ack Breach on incident ${incident.incidentId}`);
        }

        // 2. Check Resolution Breach (Incident is active and has exceeded limit)
        if (
          !incident.slaBreachResolve &&
          ageSeconds > incident.slaPolicy.resLimitSeconds
        ) {
          updates.slaBreachResolve = true;
          updateNeeded = true;

          await prisma.incidentTimeline.create({
            data: {
              incidentId: incident.id,
              description: `SLA CRITICAL: Resolution SLA breach detected. Outage has exceeded recovery window limit of ${incident.slaPolicy.resLimitSeconds} seconds.`,
              actionType: 'SLA_BREACH'
            }
          });
          console.warn(`[SLA Monitor] SLA Resolution Breach on incident ${incident.incidentId}`);
        }

        if (updateNeeded) {
          const updated = await prisma.incident.update({
            where: { id: incident.id },
            data: updates
          });

          // Refetch complete incident context and broadcast updates to clients
          const fullIncident = await prisma.incident.findUnique({
            where: { id: incident.id },
            include: {
              devices: { include: { device: true } },
              alerts: { include: { device: true } },
              timeline: { orderBy: { timestamp: 'desc' } },
              comments: { include: { user: true }, orderBy: { createdAt: 'desc' } }
            }
          });
          if (fullIncident) broadcastIncident(fullIncident);
        }
      }
    } catch (err) {
      console.error('[SLA Monitor] Error running SLA scan tick:', err);
    }
  }, 30000);
}

// Global server startup wrapper
async function bootstrap() {
  // Connect cache client
  await initRedis();

  // Initialize socket listener
  initSocketServer(httpServer);

  // Start Background Daemons
  startMonitoringEngine();
  startSlaPolicyChecker();

  // Bind listener port
  httpServer.listen(PORT, () => {
    console.log(`=========================================`);
    console.log(` NetPulse Enterprise Backend Server Run  `);
    console.log(` Port: ${PORT}                           `);
    console.log(` Environment: Production-Ready           `);
    console.log(`=========================================`);
  });
}

bootstrap().catch(err => {
  console.error('Fatal error during NetPulse bootstrap:', err);
  process.exit(1);
});

// Graceful shutdown hooks
process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

function gracefulShutdown() {
  console.log('SIGTERM/SIGINT received. Shutting down NetPulse server...');
  stopMonitoringEngine();
  if (slaCheckerInterval) {
    clearInterval(slaCheckerInterval);
  }
  prisma.$disconnect().then(() => {
    console.log('Prisma disconnected. Exiting process.');
    process.exit(0);
  });
}
