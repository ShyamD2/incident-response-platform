import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Clearing existing database tables...');
  await prisma.activityLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.deviceMetric.deleteMany();
  await prisma.deviceLink.deleteMany();
  await prisma.maintenanceWindow.deleteMany();
  await prisma.alert.deleteMany();
  await prisma.incidentTimeline.deleteMany();
  await prisma.incidentComment.deleteMany();
  await prisma.incidentDevice.deleteMany();
  await prisma.incident.deleteMany();
  await prisma.device.deleteMany();
  await prisma.site.deleteMany();
  await prisma.slaPolicy.deleteMany();
  await prisma.alertRule.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();

  console.log('Seeding SLA Policies...');
  const slaPolicies = [
    { name: 'Critical Priority Policy', severity: 'CRITICAL', ackLimitSeconds: 300, resLimitSeconds: 1800 },
    { name: 'High Priority Policy', severity: 'HIGH', ackLimitSeconds: 900, resLimitSeconds: 7200 },
    { name: 'Medium Priority Policy', severity: 'MEDIUM', ackLimitSeconds: 1800, resLimitSeconds: 28800 },
    { name: 'Low Priority Policy', severity: 'LOW', ackLimitSeconds: 3600, resLimitSeconds: 86400 }
  ];
  for (const policy of slaPolicies) {
    await prisma.slaPolicy.create({ data: policy });
  }

  console.log('Seeding Default Alert Rules...');
  const alertRules = [
    { name: 'Device Ping Timeout', deviceType: 'ROUTER', metricName: 'latency', operator: 'GT', threshold: 1000.0, severity: 'CRITICAL', duration: 15 },
    { name: 'Device Ping Timeout', deviceType: 'SWITCH', metricName: 'latency', operator: 'GT', threshold: 1000.0, severity: 'CRITICAL', duration: 15 },
    { name: 'Device Ping Timeout', deviceType: 'SERVER', metricName: 'latency', operator: 'GT', threshold: 1000.0, severity: 'CRITICAL', duration: 15 },
    { name: 'High Packet Loss Alert', deviceType: 'ROUTER', metricName: 'packetLoss', operator: 'GT', threshold: 5.0, severity: 'HIGH', duration: 30 },
    { name: 'Critical Packet Loss Alert', deviceType: 'ROUTER', metricName: 'packetLoss', operator: 'GT', threshold: 25.0, severity: 'CRITICAL', duration: 10 },
    { name: 'CPU Spike Warning', deviceType: 'SERVER', metricName: 'cpu', operator: 'GT', threshold: 85.0, severity: 'HIGH', duration: 60 },
    { name: 'CPU Critical Threshold', deviceType: 'SERVER', metricName: 'cpu', operator: 'GT', threshold: 95.0, severity: 'CRITICAL', duration: 30 },
    { name: 'Memory Exhaustion', deviceType: 'SERVER', metricName: 'memory', operator: 'GT', threshold: 90.0, severity: 'HIGH', duration: 120 },
    { name: 'Switch High Load', deviceType: 'SWITCH', metricName: 'cpu', operator: 'GT', threshold: 80.0, severity: 'MEDIUM', duration: 60 }
  ];
  for (const rule of alertRules) {
    await prisma.alertRule.create({ data: rule });
  }

  console.log('Seeding Users...');
  const salt = await bcrypt.genSalt(10);
  const adminPassword = await bcrypt.hash('password123', salt);
  const engineer1Password = await bcrypt.hash('password123', salt);
  const engineer2Password = await bcrypt.hash('password123', salt);
  const operatorPassword = await bcrypt.hash('password123', salt);
  const viewerPassword = await bcrypt.hash('password123', salt);

  const admin = await prisma.user.create({
    data: {
      email: 'admin@netpulse.com',
      passwordHash: adminPassword,
      firstName: 'Sarah',
      lastName: 'Connor',
      role: 'ADMIN'
    }
  });

  const eng1 = await prisma.user.create({
    data: {
      email: 'engineer1@netpulse.com',
      passwordHash: engineer1Password,
      firstName: 'John',
      lastName: 'Doe',
      role: 'ENGINEER'
    }
  });

  const eng2 = await prisma.user.create({
    data: {
      email: 'engineer2@netpulse.com',
      passwordHash: engineer2Password,
      firstName: 'Jane',
      lastName: 'Smith',
      role: 'ENGINEER'
    }
  });

  const operator = await prisma.user.create({
    data: {
      email: 'noc@netpulse.com',
      passwordHash: operatorPassword,
      firstName: 'Marcus',
      lastName: 'Wright',
      role: 'NOC_OPERATOR'
    }
  });

  const viewer = await prisma.user.create({
    data: {
      email: 'viewer@netpulse.com',
      passwordHash: viewerPassword,
      firstName: 'Kyle',
      lastName: 'Reese',
      role: 'VIEWER'
    }
  });

  console.log('Seeding Sites...');
  const sites = [
    { name: 'HQ Data Center', location: 'Dallas, TX' },
    { name: 'London Office', location: 'London, UK' },
    { name: 'Tokyo Branch', location: 'Tokyo, Japan' },
    { name: 'New York Tech Hub', location: 'New York, NY' },
    { name: 'Sydney Operations', location: 'Sydney, Australia' }
  ];
  const dbSites: any[] = [];
  for (const s of sites) {
    const site = await prisma.site.create({ data: s });
    dbSites.push(site);
  }

  console.log('Seeding Devices (50+ devices across sites)...');
  const hqSite = dbSites[0];
  const lonSite = dbSites[1];
  const tkySite = dbSites[2];
  const nySite = dbSites[3];
  const sydSite = dbSites[4];

  // HQ Core Hierarchy
  const hqGateway = await prisma.device.create({
    data: {
      hostname: 'hq-internet-gateway',
      ipAddress: '8.8.8.8', // Will check a real IP or local
      deviceType: 'FIREWALL',
      vendor: 'Palo Alto',
      model: 'PA-3220',
      location: 'DC-Rack A1',
      siteId: hqSite.id,
      status: 'HEALTHY',
      pingEnabled: true,
      monitoringInterval: 10,
      assignedEngineerId: eng1.id
    }
  });

  const hqCoreRouter = await prisma.device.create({
    data: {
      hostname: 'hq-core-router-01',
      ipAddress: '192.168.1.1', // Custom subnet
      deviceType: 'ROUTER',
      vendor: 'Cisco',
      model: 'Catalyst 9300',
      location: 'DC-Rack A1',
      siteId: hqSite.id,
      parentDeviceId: hqGateway.id,
      status: 'HEALTHY',
      pingEnabled: true,
      monitoringInterval: 10,
      assignedEngineerId: eng1.id
    }
  });

  const hqDistSwitch1 = await prisma.device.create({
    data: {
      hostname: 'hq-dist-switch-01',
      ipAddress: '192.168.1.10',
      deviceType: 'SWITCH',
      vendor: 'Cisco',
      model: 'Nexus 93180',
      location: 'DC-Rack A2',
      siteId: hqSite.id,
      parentDeviceId: hqCoreRouter.id,
      status: 'HEALTHY',
      pingEnabled: true,
      monitoringInterval: 10,
      assignedEngineerId: eng1.id
    }
  });

  const hqDistSwitch2 = await prisma.device.create({
    data: {
      hostname: 'hq-dist-switch-02',
      ipAddress: '192.168.1.11',
      deviceType: 'SWITCH',
      vendor: 'Cisco',
      model: 'Nexus 93180',
      location: 'DC-Rack A2',
      siteId: hqSite.id,
      parentDeviceId: hqCoreRouter.id,
      status: 'HEALTHY',
      pingEnabled: true,
      monitoringInterval: 10,
      assignedEngineerId: eng2.id
    }
  });

  // Access switches and servers
  const accessSwitches: any[] = [];
  for (let i = 1; i <= 3; i++) {
    const parentSwitch = i % 2 === 1 ? hqDistSwitch1.id : hqDistSwitch2.id;
    const sw = await prisma.device.create({
      data: {
        hostname: `hq-access-switch-0${i}`,
        ipAddress: `192.168.1.${20 + i}`,
        deviceType: 'SWITCH',
        vendor: 'Cisco',
        model: 'Catalyst 9200',
        location: `DC-Rack B${i}`,
        siteId: hqSite.id,
        parentDeviceId: parentSwitch,
        status: 'HEALTHY',
        pingEnabled: true,
        monitoringInterval: 10
      }
    });
    accessSwitches.push(sw);
  }

  // Create servers under access switches
  const servers: any[] = [];
  const vendors = ['Dell', 'HP', 'Supermicro'];
  const models = ['PowerEdge R740', 'ProLiant DL380', 'SYS-2029U'];
  for (let i = 1; i <= 10; i++) {
    const parentSwitch = accessSwitches[(i - 1) % accessSwitches.length];
    const srv = await prisma.device.create({
      data: {
        hostname: `hq-prod-srv-0${i}`,
        ipAddress: `192.168.2.${10 + i}`,
        deviceType: 'SERVER',
        vendor: vendors[i % 3],
        model: models[i % 3],
        location: `DC-Server Room Row ${i % 2 === 0 ? 'A' : 'B'}`,
        siteId: hqSite.id,
        parentDeviceId: parentSwitch.id,
        status: 'HEALTHY',
        pingEnabled: true,
        tcpPortChecks: '22,80,443', // Real SSH/HTTP/HTTPS port checks
        httpUrlCheck: i === 1 ? 'https://www.google.com' : '', // Check real domain
        dnsCheckHost: i === 2 ? 'github.com' : '',
        agentToken: `agent-token-hq-srv-0${i}`, // Agent monitoring token
        monitoringInterval: 10,
        assignedEngineerId: eng2.id
      }
    });
    servers.push(srv);
  }

  // Seed London devices
  const lonRouter = await prisma.device.create({
    data: {
      hostname: 'lon-edge-router',
      ipAddress: '192.168.10.1',
      deviceType: 'ROUTER',
      vendor: 'Juniper',
      model: 'MX240',
      location: 'MDF Room London',
      siteId: lonSite.id,
      status: 'HEALTHY',
      pingEnabled: true,
      monitoringInterval: 15,
      assignedEngineerId: eng1.id
    }
  });

  const lonSwitch = await prisma.device.create({
    data: {
      hostname: 'lon-core-switch',
      ipAddress: '192.168.10.10',
      deviceType: 'SWITCH',
      vendor: 'Arista',
      model: '7050SX',
      location: 'MDF Room London',
      siteId: lonSite.id,
      parentDeviceId: lonRouter.id,
      status: 'HEALTHY',
      pingEnabled: true,
      monitoringInterval: 15
    }
  });

  for (let i = 1; i <= 6; i++) {
    await prisma.device.create({
      data: {
        hostname: `lon-office-srv-0${i}`,
        ipAddress: `192.168.10.${50 + i}`,
        deviceType: 'SERVER',
        vendor: 'Dell',
        model: 'PowerEdge R640',
        location: 'London Server Room',
        siteId: lonSite.id,
        parentDeviceId: lonSwitch.id,
        status: 'HEALTHY',
        pingEnabled: true,
        tcpPortChecks: '22',
        agentToken: `agent-token-lon-srv-0${i}`,
        monitoringInterval: 15
      }
    });
  }

  // Seed Tokyo devices
  const tkyRouter = await prisma.device.create({
    data: {
      hostname: 'tky-edge-router',
      ipAddress: '192.168.20.1',
      deviceType: 'ROUTER',
      vendor: 'Cisco',
      model: 'ISR 4431',
      location: 'Tokyo IDF',
      siteId: tkySite.id,
      status: 'HEALTHY',
      pingEnabled: true,
      monitoringInterval: 15,
      assignedEngineerId: eng2.id
    }
  });

  const tkySwitch = await prisma.device.create({
    data: {
      hostname: 'tky-core-switch',
      ipAddress: '192.168.20.10',
      deviceType: 'SWITCH',
      vendor: 'Cisco',
      model: 'Catalyst 9500',
      location: 'Tokyo IDF',
      siteId: tkySite.id,
      parentDeviceId: tkyRouter.id,
      status: 'HEALTHY',
      pingEnabled: true,
      monitoringInterval: 15
    }
  });

  for (let i = 1; i <= 6; i++) {
    await prisma.device.create({
      data: {
        hostname: `tky-office-srv-0${i}`,
        ipAddress: `192.168.20.${50 + i}`,
        deviceType: 'SERVER',
        vendor: 'HP',
        model: 'ProLiant DL360',
        location: 'Tokyo Server Cabinet',
        siteId: tkySite.id,
        parentDeviceId: tkySwitch.id,
        status: 'HEALTHY',
        pingEnabled: true,
        tcpPortChecks: '80',
        agentToken: `agent-token-tky-srv-0${i}`,
        monitoringInterval: 15
      }
    });
  }

  // Seed NY devices
  const nyRouter = await prisma.device.create({
    data: {
      hostname: 'ny-edge-router',
      ipAddress: '192.168.30.1',
      deviceType: 'ROUTER',
      vendor: 'Fortinet',
      model: 'FortiGate 100F',
      location: 'New York Comms Room',
      siteId: nySite.id,
      status: 'HEALTHY',
      pingEnabled: true,
      monitoringInterval: 15,
      assignedEngineerId: eng1.id
    }
  });

  const nySwitch = await prisma.device.create({
    data: {
      hostname: 'ny-core-switch',
      ipAddress: '192.168.30.10',
      deviceType: 'SWITCH',
      vendor: 'Cisco',
      model: 'Catalyst 9300',
      location: 'New York Comms Room',
      siteId: nySite.id,
      parentDeviceId: nyRouter.id,
      status: 'HEALTHY',
      pingEnabled: true,
      monitoringInterval: 15
    }
  });

  for (let i = 1; i <= 6; i++) {
    await prisma.device.create({
      data: {
        hostname: `ny-srv-0${i}`,
        ipAddress: `192.168.30.${50 + i}`,
        deviceType: 'SERVER',
        vendor: 'Supermicro',
        model: 'SYS-1029P',
        location: 'NY Rack B',
        siteId: nySite.id,
        parentDeviceId: nySwitch.id,
        status: 'HEALTHY',
        pingEnabled: true,
        tcpPortChecks: '80,443',
        agentToken: `agent-token-ny-srv-0${i}`,
        monitoringInterval: 15
      }
    });
  }

  // Seed Sydney devices
  const sydRouter = await prisma.device.create({
    data: {
      hostname: 'syd-edge-router',
      ipAddress: '192.168.40.1',
      deviceType: 'ROUTER',
      vendor: 'Cisco',
      model: 'ASR 1001-X',
      location: 'Sydney Hub Rack 1',
      siteId: sydSite.id,
      status: 'HEALTHY',
      pingEnabled: true,
      monitoringInterval: 15,
      assignedEngineerId: eng2.id
    }
  });

  const sydSwitch = await prisma.device.create({
    data: {
      hostname: 'syd-core-switch',
      ipAddress: '192.168.40.10',
      deviceType: 'SWITCH',
      vendor: 'Aruba',
      model: 'CX 8325',
      location: 'Sydney Hub Rack 1',
      siteId: sydSite.id,
      parentDeviceId: sydRouter.id,
      status: 'HEALTHY',
      pingEnabled: true,
      monitoringInterval: 15
    }
  });

  for (let i = 1; i <= 6; i++) {
    await prisma.device.create({
      data: {
        hostname: `syd-srv-0${i}`,
        ipAddress: `192.168.40.${50 + i}`,
        deviceType: 'SERVER',
        vendor: 'Dell',
        model: 'PowerEdge T340',
        location: 'Sydney Server Cabinet',
        siteId: sydSite.id,
        parentDeviceId: sydSwitch.id,
        status: 'HEALTHY',
        pingEnabled: true,
        tcpPortChecks: '22,80',
        agentToken: `agent-token-syd-srv-0${i}`,
        monitoringInterval: 15
      }
    });
  }

  // Fetch all devices from database to generate links and historical metrics
  const allDevices = await prisma.device.findMany();
  console.log(`Successfully seeded ${allDevices.length} devices.`);

  console.log('Seeding Device Links (Topology Connections)...');
  // Link HQ router to gateway
  await prisma.deviceLink.create({
    data: {
      sourceId: hqCoreRouter.id,
      targetId: hqGateway.id,
      sourceInterface: 'GigabitEthernet0/0/0',
      targetInterface: 'ethernet1/1',
      bandwidth: 10_000_000_000, // 10 Gbps
      utilization: 3_200_000_000, // 3.2 Gbps
      type: 'LAN'
    }
  });

  // Link HQ core to distribution switches
  await prisma.deviceLink.create({
    data: {
      sourceId: hqCoreRouter.id,
      targetId: hqDistSwitch1.id,
      sourceInterface: 'TenGigabitEthernet1/1/1',
      targetInterface: 'TenGigabitEthernet1/0/1',
      bandwidth: 10_000_000_000,
      utilization: 1_500_000_000,
      type: 'LAN'
    }
  });

  await prisma.deviceLink.create({
    data: {
      sourceId: hqCoreRouter.id,
      targetId: hqDistSwitch2.id,
      sourceInterface: 'TenGigabitEthernet1/1/2',
      targetInterface: 'TenGigabitEthernet1/0/1',
      bandwidth: 10_000_000_000,
      utilization: 1_200_000_000,
      type: 'LAN'
    }
  });

  // Redundant link between distribution switches
  await prisma.deviceLink.create({
    data: {
      sourceId: hqDistSwitch1.id,
      targetId: hqDistSwitch2.id,
      sourceInterface: 'FortyGigabitEthernet1/1',
      targetInterface: 'FortyGigabitEthernet1/1',
      bandwidth: 40_000_000_000, // 40G trunk
      utilization: 2_400_000_000,
      type: 'REDUNDANT'
    }
  });

  // WAN links connecting branches to HQ
  const branchRouters = [lonRouter, tkyRouter, nyRouter, sydRouter];
  const interfaces = ['GigabitEthernet0/1', 'GigabitEthernet0/2', 'GigabitEthernet0/3', 'GigabitEthernet0/4'];
  for (let idx = 0; idx < branchRouters.length; idx++) {
    const brRouter = branchRouters[idx];
    await prisma.deviceLink.create({
      data: {
        sourceId: hqCoreRouter.id,
        targetId: brRouter.id,
        sourceInterface: interfaces[idx],
        targetInterface: 'GigabitEthernet0/0',
        bandwidth: 1_000_000_000, // 1 Gbps WAN link
        utilization: Math.floor(Math.random() * 400_000_000) + 100_000_000, // 100-500 Mbps
        type: 'WAN'
      }
    });
  }

  console.log('Seeding Historical Metric Records (24 hours per device)...');
  const now = new Date();
  const metricBatches: any[] = [];
  
  for (const dev of allDevices) {
    for (let hour = 24; hour > 0; hour--) {
      const timestamp = new Date(now.getTime() - hour * 60 * 60 * 1000);
      const isDown = dev.status === 'DOWN';
      
      const cpu = isDown ? 0.0 : Math.random() * 40 + (dev.deviceType === 'SERVER' ? 20 : 10);
      const mem = isDown ? 0.0 : Math.random() * 30 + 40;
      const disk = isDown ? 0.0 : dev.deviceType === 'SERVER' ? 50.0 + Math.random() * 20 : 0.0;
      const interfaceUtil = isDown ? 0.0 : Math.random() * 30 + 10;
      const loss = isDown ? 100.0 : Math.random() < 0.05 ? Math.random() * 2 : 0.0;
      const lat = isDown ? -1.0 : Math.random() * 10 + (dev.siteId === hqSite.id ? 2 : 25); // latency is higher for remote branches

      metricBatches.push({
        deviceId: dev.id,
        timestamp,
        cpuUtilization: parseFloat(cpu.toFixed(2)),
        memoryUtilization: parseFloat(mem.toFixed(2)),
        diskUtilization: parseFloat(disk.toFixed(2)),
        interfaceUtilization: parseFloat(interfaceUtil.toFixed(2)),
        packetLoss: parseFloat(loss.toFixed(2)),
        latency: parseFloat(lat.toFixed(2)),
        status: dev.status
      });
    }
  }

  // Bulk insert metrics in chunks (SQLite bulk insert limit is 999 parameters per query)
  const chunkSize = 100;
  for (let i = 0; i < metricBatches.length; i += chunkSize) {
    const chunk = metricBatches.slice(i, i + chunkSize);
    await prisma.deviceMetric.createMany({ data: chunk });
  }

  console.log(`Seeded ${metricBatches.length} historical metric rows.`);

  console.log('Seeding Active Alerts & Incidents (Sample NOC State)...');
  // Let's manually trigger a down device and create an incident
  const failingServer = allDevices.find(d => d.hostname === 'hq-prod-srv-04') || allDevices[15];
  
  // 1. Mark device status as down in DB
  await prisma.device.update({
    where: { id: failingServer.id },
    data: { status: 'DOWN', lastResponseTime: -1, uptime: 95.8 }
  });

  // 2. Create high latency alert
  const alert = await prisma.alert.create({
    data: {
      severity: 'CRITICAL',
      deviceId: failingServer.id,
      timestamp: new Date(now.getTime() - 25 * 60 * 1000), // 25 mins ago
      description: `Device Ping Failure: hostname ${failingServer.hostname} has stopped responding to ICMP ping checks (100% packet loss).`,
      status: 'ACTIVE',
      escalationLevel: 1
    }
  });

  // 3. Create Incident
  const criticalPolicy = await prisma.slaPolicy.findFirst({ where: { severity: 'CRITICAL' } });
  const incident = await prisma.incident.create({
    data: {
      incidentId: 'INC-0001',
      status: 'INVESTIGATING',
      rootCauseDeviceId: failingServer.id,
      rootCauseDetails: `Primary hardware interface eth0 of device ${failingServer.hostname} failed, causing routing unreachable state.`,
      impactedServices: 'Production DB Host, Billing API',
      assignedEngineerId: eng2.id,
      slaPolicyId: criticalPolicy?.id,
      createdAt: new Date(now.getTime() - 25 * 60 * 1000),
      updatedAt: now
    }
  });

  // Update alert with incident reference
  await prisma.alert.update({
    where: { id: alert.id },
    data: { incidentId: incident.id }
  });

  // Add Incident-Device mapping
  await prisma.incidentDevice.create({
    data: {
      incidentId: incident.id,
      deviceId: failingServer.id
    }
  });

  // Create Incident Timeline
  await prisma.incidentTimeline.createMany({
    data: [
      {
        incidentId: incident.id,
        timestamp: new Date(now.getTime() - 25 * 60 * 1000),
        description: `Alert Generated: Ping check failed on ${failingServer.hostname}.`,
        actionType: 'CREATION'
      },
      {
        incidentId: incident.id,
        timestamp: new Date(now.getTime() - 24 * 60 * 1000),
        description: `Incident auto-created under SLA Critical Priority Policy. SLA Response timer started.`,
        actionType: 'CREATION'
      },
      {
        incidentId: incident.id,
        timestamp: new Date(now.getTime() - 20 * 60 * 1000),
        description: `Incident assigned to Network Engineer ${eng2.firstName} ${eng2.lastName}. Status updated to INVESTIGATING.`,
        actionType: 'ASSIGNMENT',
        userId: eng2.id
      }
    ]
  });

  // Create Incident Comments
  await prisma.incidentComment.create({
    data: {
      incidentId: incident.id,
      userId: eng2.id,
      comment: 'Checking console logs. Ping is completely dead from gateway. Requesting console access.'
    }
  });

  // Create some notifications
  await prisma.notification.createMany({
    data: [
      {
        userId: eng2.id,
        title: 'New Incident Assignment',
        message: `Incident INC-0001 has been assigned to you. Device: ${failingServer.hostname}.`,
        type: 'INCIDENT_ASSIGNMENT',
        read: false
      },
      {
        userId: admin.id,
        title: 'Critical Outage Alert',
        message: `Device ${failingServer.hostname} has gone DOWN. Auto-incident INC-0001 opened.`,
        type: 'CRITICAL_ALERT',
        read: false
      }
    ]
  });

  // Create some audit activity logs
  await prisma.activityLog.createMany({
    data: [
      {
        userId: admin.id,
        action: 'User Login',
        module: 'AUTH',
        details: 'Admin user Sarah Connor logged in from IP 10.0.1.15',
        ipAddress: '10.0.1.15'
      },
      {
        userId: eng2.id,
        action: 'Incident Acknowledged',
        module: 'INCIDENT',
        details: 'Incident INC-0001 claimed by Jane Smith',
        ipAddress: '10.0.1.18'
      }
    ]
  });

  console.log('Seeding finished successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
