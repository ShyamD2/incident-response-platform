export type UserRole = 'ADMIN' | 'ENGINEER' | 'NOC_OPERATOR' | 'VIEWER';

export type DeviceType = 'ROUTER' | 'SWITCH' | 'FIREWALL' | 'WIRELESS_CONTROLLER' | 'ACCESS_POINT' | 'SERVER';

export type DeviceStatus = 'HEALTHY' | 'WARNING' | 'DOWN' | 'MAINTENANCE';

export type AlertSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type AlertStatus = 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED' | 'SUPPRESSED';

export type IncidentStatus = 'OPEN' | 'INVESTIGATING' | 'IDENTIFIED' | 'FIX_IN_PROGRESS' | 'MONITORING' | 'RESOLVED' | 'CLOSED';

export interface AgentHeartbeatPayload {
  agentToken: string;
  cpuUtilization: number;
  memoryUtilization: number;
  diskUtilization: number;
  bandwidthIn: number;
  bandwidthOut: number;
  activeProcesses: {
    pid: number;
    name: string;
    cpu: number;
    memory: number;
  }[];
  interfaces: {
    name: string;
    ipAddress: string;
    macAddress: string;
    status: string; // 'UP' | 'DOWN'
    speed: number;  // in bps
  }[];
}
