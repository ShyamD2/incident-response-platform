import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line
} from 'recharts';
import {
  Cpu, Clock, ShieldAlert, CheckCircle, AlertCircle, Wrench,
  ArrowLeft, HardDrive, Network, ListCollapse, User, Server, ListFilter
} from 'lucide-react';

export const DeviceDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { socket } = useSocket();

  const [device, setDevice] = useState<any>(null);
  const [metrics, setMetrics] = useState<any[]>([]);
  const [hoursFilter, setHoursFilter] = useState(24);
  const [loading, setLoading] = useState(true);

  // Fetch device profile and metrics
  const fetchDetails = async () => {
    try {
      const [devRes, metricsRes] = await Promise.all([
        api.get(`/devices/${id}`),
        api.get(`/devices/${id}/metrics?hours=${hoursFilter}`)
      ]);
      setDevice(devRes.data);
      setMetrics(metricsRes.data);
    } catch (err) {
      console.error('Failed to load device profile:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, [id, hoursFilter]);

  // WebSocket Live Updates Subscription
  useEffect(() => {
    if (!socket || !id) return;

    // Join device specific room
    socket.emit('subscribe:device', id);

    const handleLiveMetric = (newMetric: any) => {
      // Append to metrics array and keep sliding window
      setMetrics(prev => {
        const withNew = [...prev, newMetric];
        // Keep sliding window size of hoursFilter * 6 points (assuming 10s poll, actually we can limit to recent 40 points for smooth charts)
        if (withNew.length > 50) {
          return withNew.slice(withNew.length - 50);
        }
        return withNew;
      });
    };

    const handleDeviceUpdate = (updatedDev: any) => {
      if (updatedDev.id === id) {
        setDevice((prev: any) => ({ ...prev, ...updatedDev }));
      }
    };

    socket.on('metric:device', handleLiveMetric);
    socket.on('device:update', handleDeviceUpdate);

    return () => {
      socket.emit('unsubscribe:device', id);
      socket.off('metric:device', handleLiveMetric);
      socket.off('device:update', handleDeviceUpdate);
    };
  }, [socket, id]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Server className="w-8 h-8 text-cyan-400 animate-spin" />
          <span className="text-slate-400 font-mono text-xs">Querying device telemetry logs...</span>
        </div>
      </div>
    );
  }

  if (!device) {
    return (
      <div className="text-center p-8 glass-panel rounded-xl">
        <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
        <h3 className="text-base font-bold text-slate-200">Device profile not found.</h3>
        <Link to="/devices" className="text-xs text-cyan-400 hover:underline mt-2 inline-block">Back to inventory</Link>
      </div>
    );
  }

  // Parse JSON columns from agent metrics
  const latestMetric = metrics[metrics.length - 1] || {};
  
  let processes: any[] = [];
  try {
    if (latestMetric.agentActiveProcesses) {
      processes = JSON.parse(latestMetric.agentActiveProcesses);
    }
  } catch (e) {}

  let interfaces: any[] = [];
  try {
    if (latestMetric.agentInterfaces) {
      interfaces = JSON.parse(latestMetric.agentInterfaces);
    }
  } catch (e) {}

  return (
    <div className="space-y-6">
      {/* Navigation & Header */}
      <div className="flex items-center gap-4">
        <Link
          to="/devices"
          className="p-2 bg-slate-800/40 border border-slate-800 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-slate-100">{device.hostname}</h2>
            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold font-mono uppercase ${
              device.status === 'HEALTHY' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' :
              device.status === 'WARNING' ? 'bg-amber-500/15 text-amber-400 border border-amber-500/25' :
              device.status === 'DOWN' ? 'bg-red-500/15 text-red-400 border border-red-500/25 animate-pulse' :
              'bg-slate-500/15 text-slate-400 border border-slate-500/25'
            }`}>
              {device.status}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 font-mono">{device.ipAddress} • {device.deviceType}</p>
        </div>

        {/* History Filter */}
        <div className="ml-auto flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1">
          <ListFilter className="w-3.5 h-3.5 text-slate-500" />
          <select
            value={hoursFilter}
            onChange={(e) => setHoursFilter(parseInt(e.target.value, 10))}
            className="bg-transparent text-xs text-slate-300 font-medium focus:outline-none cursor-pointer"
          >
            <option value="1">Last Hour (Live Feed)</option>
            <option value="6">Last 6 Hours</option>
            <option value="24">Last 24 Hours</option>
          </select>
        </div>
      </div>

      {/* Grid: Metrics Charts & Device Profile info */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Device Profile details */}
        <div className="glass-panel p-6 rounded-xl space-y-6">
          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4">Device Metadata</h3>
            
            <div className="space-y-3.5 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-800/40">
                <span className="text-slate-500">Hardware Vendor</span>
                <span className="font-semibold text-slate-200">{device.vendor}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/40">
                <span className="text-slate-500">Model Name</span>
                <span className="font-semibold text-slate-200">{device.model}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/40">
                <span className="text-slate-500">Site Location</span>
                <span className="font-semibold text-slate-200">{device.site?.name}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/40">
                <span className="text-slate-500">Rack Coordinate</span>
                <span className="font-semibold text-slate-200">{device.location}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/40">
                <span className="text-slate-500">Polling Interval</span>
                <span className="font-semibold text-slate-200 font-mono">{device.monitoringInterval}s</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/40">
                <span className="text-slate-500">Node Uptime</span>
                <span className="font-semibold text-slate-200 font-mono">{device.uptime.toFixed(1)}%</span>
              </div>
              {device.parentDevice && (
                <div className="flex justify-between py-1 border-b border-slate-800/40">
                  <span className="text-slate-500">RCA Parent Node</span>
                  <Link to={`/devices/${device.parentDevice.id}`} className="font-semibold text-cyan-400 hover:underline">
                    {device.parentDevice.hostname}
                  </Link>
                </div>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4">Assigned Support</h3>
            <div className="flex items-center gap-3 p-3 bg-slate-950/40 border border-slate-800 rounded-lg">
              <div className="p-2 bg-cyan-500/10 text-cyan-400 rounded-lg">
                <User className="w-4 h-4" />
              </div>
              <div className="text-xs">
                {device.assignedEngineer ? (
                  <>
                    <p className="font-semibold text-slate-200">{device.assignedEngineer.firstName} {device.assignedEngineer.lastName}</p>
                    <p className="text-slate-500 font-mono mt-0.5">{device.assignedEngineer.email}</p>
                  </>
                ) : (
                  <p className="text-slate-500 font-medium italic">Unassigned support engineer</p>
                )}
              </div>
            </div>
          </div>

          {/* Active alerts panel */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Active Alerts</h3>
            {device.alerts.length === 0 ? (
              <div className="p-3 bg-emerald-500/5 border border-emerald-500/10 text-emerald-400 rounded-lg text-xs text-center font-medium">
                No active alerts logged.
              </div>
            ) : (
              <div className="space-y-2">
                {device.alerts.map((alert: any) => (
                  <div key={alert.id} className="p-2.5 bg-red-500/5 border border-red-500/10 text-red-400 rounded-lg text-[11px]">
                    <p className="font-semibold uppercase tracking-wider font-mono text-[9px] text-red-400 mb-1">{alert.severity} Alert</p>
                    <p className="text-slate-300">{alert.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Charts Panel */}
        <div className="lg:col-span-2 space-y-6">
          {/* Chart 1: CPU & Memory load */}
          <div className="glass-panel p-6 rounded-xl">
            <h3 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-400" /> CPU & Memory Utilization (%)
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={metrics}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="timestamp" tickFormatter={(t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} stroke="#64748B" fontSize={10} />
                  <YAxis stroke="#64748B" domain={[0, 100]} fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#1E293B' }} />
                  <Area name="CPU load" type="monotone" dataKey="cpuUtilization" stroke="#06B6D4" fill="rgba(6, 182, 212, 0.05)" strokeWidth={2} />
                  <Area name="Memory load" type="monotone" dataKey="memoryUtilization" stroke="#3B82F6" fill="rgba(59, 130, 246, 0.05)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 2: Latency & Packet Loss */}
          {device.pingEnabled && (
            <div className="glass-panel p-6 rounded-xl">
              <h3 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-400" /> Latency (ms) & Packet Loss (%)
              </h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={metrics}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="timestamp" tickFormatter={(t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} stroke="#64748B" fontSize={10} />
                    <YAxis stroke="#64748B" fontSize={10} />
                    <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#1E293B' }} />
                    <Line name="Ping Latency (ms)" type="monotone" dataKey="latency" stroke="#F59E0B" dot={false} strokeWidth={2} />
                    <Line name="Packet Loss (%)" type="monotone" dataKey="packetLoss" stroke="#EF4444" dot={false} strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* NetPulse Agent Details - Process Lists & Interfaces */}
      {device.agentToken && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 border-t border-slate-800/60 pt-6">
          {/* CPU, Memory, Disk Gauge overview */}
          <div className="glass-panel p-6 rounded-xl flex flex-col justify-between">
            <h3 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-cyan-400" /> Agent Server Health Stats
            </h3>
            
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1 text-slate-400">
                  <span>Disk Utilization</span>
                  <span className="font-mono text-slate-200">{latestMetric.diskUtilization?.toFixed(1) || 0}%</span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2">
                  <div className="bg-cyan-500 h-2 rounded-full" style={{ width: `${latestMetric.diskUtilization || 0}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1 text-slate-400">
                  <span>CPU Utilization</span>
                  <span className="font-mono text-slate-200">{latestMetric.cpuUtilization?.toFixed(1) || 0}%</span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2">
                  <div className="bg-emerald-500 h-2 rounded-full" style={{ width: `${latestMetric.cpuUtilization || 0}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1 text-slate-400">
                  <span>Memory Utilization</span>
                  <span className="font-mono text-slate-200">{latestMetric.memoryUtilization?.toFixed(1) || 0}%</span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2">
                  <div className="bg-blue-500 h-2 rounded-full" style={{ width: `${latestMetric.memoryUtilization || 0}%` }} />
                </div>
              </div>
            </div>

            <div className="mt-6 p-3 bg-slate-950/40 border border-slate-800 rounded-lg text-[11px] text-slate-500 font-mono">
              <p className="font-semibold text-slate-400 uppercase mb-1">Agent Details</p>
              <p>Heartbeat Token: {device.agentToken}</p>
              <p>Last Heartbeat: {device.agentLastSeen ? new Date(device.agentLastSeen).toLocaleString() : 'Never'}</p>
            </div>
          </div>

          {/* Running Process list */}
          <div className="glass-panel p-6 rounded-xl flex flex-col justify-between lg:col-span-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-200 mb-1 flex items-center gap-2">
                <ListCollapse className="w-4 h-4 text-cyan-400" /> Active System Processes
              </h3>
              <p className="text-xs text-slate-500 mb-4">Processes sorted by CPU footprint</p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider">
                    <th className="py-2">PID</th>
                    <th className="py-2">Process Name</th>
                    <th className="py-2 text-right">CPU</th>
                    <th className="py-2 text-right">Memory</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850">
                  {processes.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-4 text-slate-500 font-mono">No active process reports logged by agent.</td>
                    </tr>
                  ) : (
                    processes.sort((a, b) => b.cpu - a.cpu).map((p, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/10">
                        <td className="py-2.5 font-mono text-slate-500">{p.pid}</td>
                        <td className="py-2.5 font-semibold text-slate-300">{p.name}</td>
                        <td className="py-2.5 text-right font-mono text-cyan-400">{p.cpu}%</td>
                        <td className="py-2.5 text-right font-mono text-slate-300">{p.memory.toFixed(1)} MB</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Network interface cards */}
          <div className="glass-panel p-6 rounded-xl lg:col-span-3">
            <h3 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <Network className="w-4 h-4 text-cyan-400" /> Network Interface statistics
            </h3>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {interfaces.length === 0 ? (
                <div className="col-span-3 text-center p-4 text-slate-500">No active interface logs reported.</div>
              ) : (
                interfaces.map((nic, idx) => (
                  <div key={idx} className="p-3 bg-slate-950/40 border border-slate-800 rounded-lg flex flex-col justify-between">
                    <div className="flex justify-between items-start">
                      <span className="font-semibold text-slate-200 text-xs">{nic.name}</span>
                      <span className={`px-2 py-0.5 rounded text-[8px] font-bold uppercase font-mono ${
                        nic.status === 'UP' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
                      }`}>
                        {nic.status}
                      </span>
                    </div>
                    <div className="mt-3 text-[10px] text-slate-500 font-mono space-y-1">
                      <p className="text-slate-300">IP: {nic.ipAddress}</p>
                      <p>MAC: {nic.macAddress}</p>
                      <p>Speed: {(nic.speed / 1_000_000).toLocaleString()} Mbps</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
