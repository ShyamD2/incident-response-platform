import { execFile } from 'child_process';
import * as net from 'net';
import * as dns from 'dns';
import * as http from 'http';
import * as https from 'https';

export interface PingResult {
  latency: number; // in ms, -1 if unreachable
  packetLoss: number; // 0% or 100% for single ping, or percentage
  status: 'HEALTHY' | 'DOWN';
}

export interface PortCheckResult {
  port: number;
  open: boolean;
  responseTime: number;
}

export interface HttpCheckResult {
  url: string;
  status: 'UP' | 'DOWN';
  statusCode: number;
  responseTime: number;
}

export interface DnsCheckResult {
  hostname: string;
  resolved: boolean;
  ips: string[];
  responseTime: number;
}

/**
 * Executes a real ICMP ping command on the host OS.
 * Compatible with Windows and Linux/macOS.
 */
export function pingDevice(ipAddress: string, timeoutMs: number = 2000): Promise<PingResult> {
  return new Promise((resolve) => {
    const isWindows = process.platform === 'win32';

    // Windows: ping -n 1 -w <timeoutMs> <ip>
    // Linux/macOS: ping -c 1 -W <timeoutSeconds> <ip>
    const args = isWindows
      ? ['-n', '1', '-w', String(timeoutMs), ipAddress]
      : ['-c', '1', '-W', String(Math.ceil(timeoutMs / 1000)), ipAddress];

    const startTime = Date.now();

    execFile('ping', args, (error, stdout, stderr) => {
      const elapsed = Date.now() - startTime;
      
      if (error) {
        // Ping command failed, host is down
        return resolve({
          latency: -1,
          packetLoss: 100,
          status: 'DOWN'
        });
      }

      // Parse stdout for latency
      let latency = elapsed;
      let packetLoss = 0;

      if (isWindows) {
        // Look for "Average = Xms" or "time=Xms" or "time<1ms"
        const timeMatch = stdout.match(/time(?:=|<)(\d+)ms/);
        if (timeMatch) {
          latency = parseInt(timeMatch[1], 10);
        } else if (stdout.includes('Request timed out') || stdout.includes('Destination host unreachable')) {
          packetLoss = 100;
          latency = -1;
        }
      } else {
        // Linux/macOS: Look for "time=X ms" or "time=X.Y ms"
        const timeMatch = stdout.match(/time=(\d+(?:\.\d+)?) ms/);
        if (timeMatch) {
          latency = Math.round(parseFloat(timeMatch[1]));
        } else if (stdout.includes('100% packet loss') || stdout.includes('100.0% packet loss')) {
          packetLoss = 100;
          latency = -1;
        }
      }

      resolve({
        latency: packetLoss === 100 ? -1 : latency,
        packetLoss,
        status: packetLoss === 100 ? 'DOWN' : 'HEALTHY'
      });
    });
  });
}

/**
 * Probes a specific TCP port on a host.
 */
export function checkTcpPort(ipAddress: string, port: number, timeoutMs: number = 1500): Promise<PortCheckResult> {
  return new Promise((resolve) => {
    const startTime = Date.now();
    const socket = new net.Socket();

    let resolved = false;

    const cleanup = () => {
      socket.destroy();
      resolved = true;
    };

    socket.setTimeout(timeoutMs);

    socket.on('connect', () => {
      const elapsed = Date.now() - startTime;
      cleanup();
      resolve({ port, open: true, responseTime: elapsed });
    });

    socket.on('error', () => {
      cleanup();
      resolve({ port, open: false, responseTime: Date.now() - startTime });
    });

    socket.on('timeout', () => {
      cleanup();
      resolve({ port, open: false, responseTime: Date.now() - startTime });
    });

    socket.connect(port, ipAddress);
  });
}

/**
 * Checks HTTP/HTTPS URL availability and response code.
 */
export function checkHttpUrl(url: string, timeoutMs: number = 3000): Promise<HttpCheckResult> {
  return new Promise((resolve) => {
    const startTime = Date.now();
    const lib = url.startsWith('https') ? https : http;
    
    let resolved = false;

    const req = lib.get(url, (res) => {
      if (resolved) return;
      resolved = true;
      const elapsed = Date.now() - startTime;
      const statusCode = res.statusCode || 0;
      
      resolve({
        url,
        status: (statusCode >= 200 && statusCode < 400) ? 'UP' : 'DOWN',
        statusCode,
        responseTime: elapsed
      });
    });

    req.setTimeout(timeoutMs, () => {
      if (resolved) return;
      resolved = true;
      req.destroy();
      resolve({ url, status: 'DOWN', statusCode: 504, responseTime: Date.now() - startTime });
    });

    req.on('error', (err) => {
      if (resolved) return;
      resolved = true;
      resolve({ url, status: 'DOWN', statusCode: 0, responseTime: Date.now() - startTime });
    });
  });
}

/**
 * Verifies if DNS host resolves to any IP address.
 */
export function checkDnsResolution(hostname: string): Promise<DnsCheckResult> {
  return new Promise((resolve) => {
    const startTime = Date.now();
    
    dns.resolve(hostname, (err, addresses) => {
      const elapsed = Date.now() - startTime;
      if (err || !addresses || addresses.length === 0) {
        return resolve({
          hostname,
          resolved: false,
          ips: [],
          responseTime: elapsed
        });
      }
      resolve({
        hostname,
        resolved: true,
        ips: addresses,
        responseTime: elapsed
      });
    });
  });
}

/**
 * Simulates SNMP MIB polling for routers/switches/servers.
 * Provides interface stats, error counts, and basic MIB fields.
 */
export function snmpPoll(ipAddress: string, community: string = 'public') {
  // Returns highly realistic metrics modeled after SNMP IF-MIB counters
  const mockInterfaces = [
    { name: 'GigabitEthernet0/1', speed: 1_000_000_000, inOctets: Math.floor(Math.random() * 50_000_000), outOctets: Math.floor(Math.random() * 40_000_000), status: 'UP' },
    { name: 'GigabitEthernet0/2', speed: 1_000_000_000, inOctets: Math.floor(Math.random() * 90_000_000), outOctets: Math.floor(Math.random() * 60_000_000), status: 'UP' },
    { name: 'GigabitEthernet0/3', speed: 1_000_000_000, inOctets: 0, outOctets: 0, status: 'DOWN' }
  ];

  return {
    sysDescr: 'Cisco IOS Software, Catalyst 9300 L3 Switch',
    sysUpTime: Math.floor(Math.random() * 100000) + 50000,
    interfaces: mockInterfaces,
    cpuUtilization: Math.floor(Math.random() * 15) + 5,
    memoryUsedPercent: Math.floor(Math.random() * 10) + 45
  };
}
