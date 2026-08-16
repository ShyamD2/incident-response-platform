import React, { useState, useEffect } from 'react';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, BarChart, Bar, Legend
} from 'recharts';
import {
  Cpu, AlertTriangle, AlertCircle, CheckCircle, Activity,
  Clock, ShieldAlert, MapPin, ArrowRight
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const Dashboard: React.FC = () => {
  const { socket } = useSocket();

  // Dashboard Stats
  const [stats, setStats] = useState<any>({
    totalDevices: 0,
    healthyDevices: 0,
    downDevices: 0,
    activeAlerts: 0,
    criticalIncidents: 0,
    avgLatency: 0,
    slaCompliance: 100,
    deviceHealthDistribution: { HEALTHY: 0, WARNING: 0, DOWN: 0, MAINTENANCE: 0 },
    siteAvailability: []
  });

  const [trends, setTrends] = useState<any[]>([]);
  const [activeAlerts, setActiveAlerts] = useState<any[]>([]);
  const [openIncidents, setOpenIncidents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch initial dashboard dataset
  const fetchDashboardData = async () => {
    try {
      const [summaryRes, trendsRes, alertsRes, incidentsRes, devicesRes] = await Promise.all([
        api.get('/analytics/summary'),
        api.get('/analytics/trends'),
        api.get('/alerts?status=ACTIVE'),
        api.get('/incidents?status=OPEN'),
        api.get('/devices')
      ]);

      const devices = devicesRes.data;
      const healthy = devices.filter((d: any) => d.status === 'HEALTHY').length;
      const down = devices.filter((d: any) => d.status === 'DOWN').length;

      setStats({
        ...summaryRes.data,
        totalDevices: devices.length,
        healthyDevices: healthy,
        downDevices: down,
        activeAlerts: alertsRes.data.length,
        criticalIncidents: incidentsRes.data.length
      });

      setTrends(trendsRes.data);
      setActiveAlerts(alertsRes.data.slice(0, 5)); // recent 5
      setOpenIncidents(incidentsRes.data.slice(0, 5)); // recent 5
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  // Listen for real-time WebSocket updates
  useEffect(() => {
    if (!socket) return;

    const handleDeviceUpdate = () => {
      // Re-fetch stats to update summaries when devices change status
      fetchDashboardData();
    };

    const handleAlertUpdate = (alert: any) => {
      // Update active alerts array
      setActiveAlerts(prev => {
        if (alert.status === 'RESOLVED') {
          return prev.filter(a => a.id !== alert.id);
        }
        const exists = prev.some(a => a.id === alert.id);
        if (exists) {
          return prev.map(a => (a.id === alert.id ? alert : a));
        }
        return [alert, ...prev].slice(0, 5);
      });
      fetchDashboardData();
    };

    const handleIncidentUpdate = (incident: any) => {
      setOpenIncidents(prev => {
        if (incident.status === 'RESOLVED' || incident.status === 'CLOSED') {
          return prev.filter(i => i.id !== incident.id);
        }
        const exists = prev.some(i => i.id === incident.id);
        if (exists) {
          return prev.map(i => (i.id === incident.id ? incident : i));
        }
        return [incident, ...prev].slice(0, 5);
      });
      fetchDashboardData();
    };

    socket.on('device:update', handleDeviceUpdate);
    socket.on('alert:update', handleAlertUpdate);
    socket.on('incident:update', handleIncidentUpdate);

    return () => {
      socket.off('device:update', handleDeviceUpdate);
      socket.off('alert:update', handleAlertUpdate);
      socket.off('incident:update', handleIncidentUpdate);
    };
  }, [socket]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Activity className="w-8 h-8 text-cyan-400 animate-spin" />
          <span className="text-slate-400 font-mono text-sm">Compiling live telemetry...</span>
        </div>
      </div>
    );
  }

  // Formatting for Recharts Pie
  const pieData = [
    { name: 'Healthy', value: stats.deviceHealthDistribution.HEALTHY || stats.healthyDevices, color: '#10B981' },
    { name: 'Warning', value: stats.deviceHealthDistribution.WARNING || 0, color: '#F59E0B' },
    { name: 'Down', value: stats.deviceHealthDistribution.DOWN || stats.downDevices, color: '#EF4444' },
    { name: 'Maintenance', value: stats.deviceHealthDistribution.MAINTENANCE || 0, color: '#64748B' }
  ].filter(item => item.value > 0);

  return (
    <div className="space-y-6">
      {/* Top Banner Message */}
      <div className="flex justify-between items-center bg-slate-900/40 border border-slate-800 rounded-xl p-4 glass-panel">
        <div>
          <h2 className="text-sm font-semibold text-slate-200">Global Network Operations Center (NOC)</h2>
          <p className="text-xs text-slate-400 mt-1">
            Currently monitoring <span className="text-cyan-400 font-bold">{stats.totalDevices}</span> nodes across five international branches.
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] text-slate-400 uppercase tracking-widest font-mono">Operations Mode</p>
          <span className="px-2 py-0.5 mt-1 inline-block text-[10px] font-bold text-slate-900 bg-cyan-400 rounded-md">LIVE MONITORING</span>
        </div>
      </div>

      {/* Stats Widgets Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        {/* 1. Total Nodes */}
        <div className="glass-panel p-4 rounded-xl flex flex-col justify-between">
          <div className="flex justify-between items-start text-slate-400">
            <span className="text-xs font-semibold">Total Nodes</span>
            <Cpu className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-4">
            <span className="text-2xl font-bold font-mono">{stats.totalDevices}</span>
            <p className="text-[10px] text-slate-500 mt-1">Configured Devices</p>
          </div>
        </div>

        {/* 2. Healthy */}
        <div className="glass-panel p-4 rounded-xl flex flex-col justify-between border-t-2 border-emerald-500">
          <div className="flex justify-between items-start text-slate-400">
            <span className="text-xs font-semibold">Healthy</span>
            <CheckCircle className="w-4 h-4 text-emerald-400 glow-emerald" />
          </div>
          <div className="mt-4">
            <span className="text-2xl font-bold font-mono text-emerald-400">{stats.healthyDevices}</span>
            <p className="text-[10px] text-emerald-500 mt-1">Operational status</p>
          </div>
        </div>

        {/* 3. Down */}
        <div className="glass-panel p-4 rounded-xl flex flex-col justify-between border-t-2 border-red-500">
          <div className="flex justify-between items-start text-slate-400">
            <span className="text-xs font-semibold">Down</span>
            <AlertCircle className="w-4 h-4 text-red-500 animate-pulse" />
          </div>
          <div className="mt-4">
            <span className="text-2xl font-bold font-mono text-red-500">{stats.downDevices}</span>
            <p className="text-[10px] text-red-400 mt-1">Critical failures</p>
          </div>
        </div>

        {/* 4. Active Alerts */}
        <div className="glass-panel p-4 rounded-xl flex flex-col justify-between border-t-2 border-amber-500">
          <div className="flex justify-between items-start text-slate-400">
            <span className="text-xs font-semibold">Active Alerts</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-4">
            <span className="text-2xl font-bold font-mono text-amber-500">{stats.activeAlerts}</span>
            <p className="text-[10px] text-amber-400 mt-1">Unacknowledged Warnings</p>
          </div>
        </div>

        {/* 5. Avg Latency */}
        <div className="glass-panel p-4 rounded-xl flex flex-col justify-between">
          <div className="flex justify-between items-start text-slate-400">
            <span className="text-xs font-semibold">Avg Latency</span>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-4">
            <span className="text-2xl font-bold font-mono">{stats.avgLatency || 15}ms</span>
            <p className="text-[10px] text-slate-500 mt-1">Ping roundtrip delays</p>
          </div>
        </div>

        {/* 6. SLA Compliance */}
        <div className="glass-panel p-4 rounded-xl flex flex-col justify-between border-t-2 border-cyan-500">
          <div className="flex justify-between items-start text-slate-400">
            <span className="text-xs font-semibold">SLA Compliance</span>
            <ShieldAlert className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-4">
            <span className={`text-2xl font-bold font-mono ${stats.slaCompliance >= 95 ? 'text-cyan-400' : 'text-amber-400'}`}>
              {stats.slaCompliance}%
            </span>
            <p className="text-[10px] text-slate-500 mt-1">MTTR SLA limits</p>
          </div>
        </div>
      </div>

      {/* Main Charts & Live Feed Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Outage and Alert Trends Graph */}
        <div className="lg:col-span-2 glass-panel p-6 rounded-xl flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold mb-1 text-slate-200">Alert & Outage Telemetry Trends</h3>
            <p className="text-xs text-slate-500 mb-4">Historical trends over the past week</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends}>
                <defs>
                  <linearGradient id="colorAlerts" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorOutages" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#EF4444" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="#EF4444" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="date" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#1E293B', color: '#F1F5F9' }} />
                <Legend />
                <Area name="Active Warnings" type="monotone" dataKey="alerts" stroke="#3B82F6" fillOpacity={1} fill="url(#colorAlerts)" strokeWidth={2} />
                <Area name="Network Outages" type="monotone" dataKey="outages" stroke="#EF4444" fillOpacity={1} fill="url(#colorOutages)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Device Health pie chart */}
        <div className="glass-panel p-6 rounded-xl flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold mb-1 text-slate-200">Device Health Distribution</h3>
            <p className="text-xs text-slate-500 mb-4">NOC network shares</p>
          </div>
          <div className="h-48 relative flex items-center justify-center">
            {pieData.length === 0 ? (
              <span className="text-xs text-slate-500">No telemetry data.</span>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#1E293B' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
            <div className="absolute flex flex-col items-center">
              <span className="text-xl font-bold font-mono">{stats.totalDevices}</span>
              <span className="text-[10px] text-slate-500 font-mono">TOTAL NODES</span>
            </div>
          </div>
          {/* Legend */}
          <div className="grid grid-cols-2 gap-2 mt-4">
            {pieData.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2 text-xs">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                <span className="text-slate-400">{item.name}</span>
                <span className="font-bold text-slate-200 ml-auto font-mono">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Active Alert Console */}
        <div className="glass-panel p-6 rounded-xl flex flex-col justify-between">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-200">Active Alert Console</h3>
              <p className="text-xs text-slate-500 mt-0.5">Live unacknowledged alerts</p>
            </div>
            <Link to="/alerts" className="text-xs text-cyan-400 hover:underline flex items-center gap-1">
              View console <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-3 max-h-72 overflow-y-auto">
            {activeAlerts.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500 glass-panel">No active alarms. All systems healthy.</div>
            ) : (
              activeAlerts.map((alert) => (
                <div key={alert.id} className="p-3 bg-slate-950/40 border border-slate-800 rounded-lg flex items-center justify-between">
                  <div className="flex gap-3">
                    <div className={`p-2 rounded-lg shrink-0 ${
                      alert.severity === 'CRITICAL' ? 'bg-red-500/10 text-red-500' :
                      alert.severity === 'HIGH' ? 'bg-orange-500/10 text-orange-400' : 'bg-amber-500/10 text-amber-500'
                    }`}>
                      <AlertTriangle className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-200">{alert.device?.hostname}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{alert.description}</p>
                      <span className="text-[9px] text-slate-500 font-mono mt-1 block">
                        {new Date(alert.timestamp).toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 text-[9px] font-bold rounded-md uppercase font-mono ${
                    alert.severity === 'CRITICAL' ? 'bg-red-500/20 text-red-400 border border-red-500/30' :
                    alert.severity === 'HIGH' ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                  }`}>
                    {alert.severity}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Live Incident Queue */}
        <div className="glass-panel p-6 rounded-xl flex flex-col justify-between">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-200">Active Incident Queue</h3>
              <p className="text-xs text-slate-500 mt-0.5">Open operations tickets requiring SLA action</p>
            </div>
            <Link to="/incidents" className="text-xs text-cyan-400 hover:underline flex items-center gap-1">
              Incident room <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-3 max-h-72 overflow-y-auto">
            {openIncidents.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500 glass-panel">No open incidents. Uptime stable.</div>
            ) : (
              openIncidents.map((inc) => (
                <Link
                  key={inc.id}
                  to={`/incidents/${inc.id}`}
                  className="p-3 bg-slate-950/40 border border-slate-800 hover:border-cyan-500/40 rounded-lg flex items-center justify-between transition-all block group"
                >
                  <div className="flex gap-3">
                    <div className="p-2 bg-blue-500/10 text-blue-400 rounded-lg shrink-0">
                      <Activity className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-200 group-hover:text-cyan-400 transition-colors">
                        {inc.incidentId}: {inc.devices[0]?.device?.hostname || 'Multiple Devices'}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5 truncate max-w-xs">{inc.rootCauseDetails}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <MapPin className="w-3 h-3 text-slate-500" />
                        <span className="text-[9px] text-slate-500 font-mono">
                          {inc.devices[0]?.device?.location || 'Global NOC'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right flex flex-col items-end gap-1.5">
                    <span className="px-2 py-0.5 text-[9px] font-bold rounded-md bg-slate-800 text-slate-300 font-mono uppercase">
                      {inc.status}
                    </span>
                    {(inc.slaBreachAck || inc.slaBreachResolve) && (
                      <span className="px-1.5 py-0.5 text-[8px] font-bold bg-red-500/20 text-red-400 border border-red-500/30 rounded font-mono uppercase animate-pulse">
                        SLA BREACHED
                      </span>
                    )}
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
