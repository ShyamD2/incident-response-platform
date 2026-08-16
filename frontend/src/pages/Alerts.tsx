import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import {
  AlertTriangle, Search, Filter, CheckCircle, Clock,
  ShieldAlert, ShieldX, User, ArrowUp, Activity
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const Alerts: React.FC = () => {
  const { socket } = useSocket();
  const { user, hasRole } = useAuth();

  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const fetchAlerts = async () => {
    try {
      const res = await api.get('/alerts');
      setAlerts(res.data);
    } catch (err) {
      console.error('Failed to load alerts feed:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAlerts();
  }, []);

  // Listen for WebSocket updates to keep the console in sync live
  useEffect(() => {
    if (!socket) return;

    const handleAlertUpdate = (updatedAlert: any) => {
      setAlerts(prev => {
        const exists = prev.some(a => a.id === updatedAlert.id);
        if (exists) {
          return prev.map(a => (a.id === updatedAlert.id ? updatedAlert : a));
        }
        return [updatedAlert, ...prev];
      });
    };

    socket.on('alert:update', handleAlertUpdate);
    return () => {
      socket.off('alert:update', handleAlertUpdate);
    };
  }, [socket]);

  // Actions
  const handleAcknowledge = async (alertId: string) => {
    try {
      await api.post(`/alerts/${alertId}/acknowledge`);
      // local state will update via Websocket broadcast
    } catch (err) {
      console.error('Failed to acknowledge alert:', err);
    }
  };

  const handleResolve = async (alertId: string) => {
    try {
      await api.post(`/alerts/${alertId}/resolve`);
    } catch (err) {
      console.error('Failed to resolve alert:', err);
    }
  };

  const handleEscalate = async (alertId: string) => {
    try {
      await api.post(`/alerts/${alertId}/escalate`);
    } catch (err) {
      console.error('Failed to escalate alert:', err);
    }
  };

  const handleSuppress = async (alertId: string) => {
    try {
      await api.post(`/alerts/${alertId}/suppress`);
    } catch (err) {
      console.error('Failed to suppress alert:', err);
    }
  };

  const filteredAlerts = alerts.filter(a => {
    const matchesSearch =
      a.device?.hostname.toLowerCase().includes(search.toLowerCase()) ||
      a.description.toLowerCase().includes(search.toLowerCase());

    const matchesSeverity = severityFilter ? a.severity === severityFilter : true;
    const matchesStatus = statusFilter ? a.status === statusFilter : true;

    return matchesSearch && matchesSeverity && matchesStatus;
  });

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <AlertTriangle className="w-8 h-8 text-cyan-400 animate-pulse" />
          <span className="text-slate-400 font-mono text-xs">Connecting to NOC Alarm Console...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-100">Live NOC Alarm Console</h2>
        <p className="text-xs text-slate-500 mt-1">Review active, acknowledged, resolved, or suppressed hardware alarms</p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 glass-panel rounded-xl">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search device, warning details..."
            className="w-full pl-9 pr-4 py-1.5 text-xs rounded-lg glass-input"
          />
        </div>

        <div>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs rounded-lg glass-input bg-[#080C14]"
          >
            <option value="">All Severities</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </select>
        </div>

        <div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs rounded-lg glass-input bg-[#080C14]"
          >
            <option value="">All Alarm States</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
            <option value="RESOLVED">RESOLVED</option>
            <option value="SUPPRESSED">SUPPRESSED</option>
          </select>
        </div>
      </div>

      {/* Alarm logs list */}
      <div className="glass-panel rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-slate-900/60 border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider">
                <th className="px-6 py-3.5">Timestamp</th>
                <th className="px-6 py-3.5">Severity</th>
                <th className="px-6 py-3.5">Device Hostname</th>
                <th className="px-6 py-3.5">Description</th>
                <th className="px-6 py-3.5">Escalation</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Operator Assignment</th>
                <th className="px-6 py-3.5 text-right">Operational Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredAlerts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center p-8 text-slate-500">No active alarms matching criteria.</td>
                </tr>
              ) : (
                filteredAlerts.map((alert) => (
                  <tr key={alert.id} className={`hover:bg-slate-800/10 transition-colors ${
                    alert.status === 'ACTIVE' && alert.severity === 'CRITICAL' ? 'bg-red-500/5' : ''
                  }`}>
                    <td className="px-6 py-4 font-mono text-slate-400 whitespace-nowrap">
                      {new Date(alert.timestamp).toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-0.5 rounded text-[9px] font-bold font-mono ${
                        alert.severity === 'CRITICAL' ? 'bg-red-500/15 text-red-400 border border-red-500/25' :
                        alert.severity === 'HIGH' ? 'bg-orange-500/15 text-orange-400 border border-orange-500/25' :
                        alert.severity === 'MEDIUM' ? 'bg-amber-500/15 text-amber-400 border border-amber-500/25' :
                        'bg-slate-500/15 text-slate-400 border border-slate-500/25'
                      }`}>
                        {alert.severity}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <Link to={`/devices/${alert.deviceId}`} className="font-semibold text-slate-200 hover:text-cyan-400 hover:underline">
                        {alert.device?.hostname}
                      </Link>
                      <span className="text-[10px] text-slate-500 block font-mono">{alert.device?.ipAddress}</span>
                    </td>
                    <td className="px-6 py-4 text-slate-300 max-w-xs">{alert.description}</td>
                    <td className="px-6 py-4 font-mono text-slate-400">Lv. {alert.escalationLevel}</td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-bold uppercase font-mono ${
                        alert.status === 'ACTIVE' ? 'bg-red-500/10 text-red-400 border border-red-500/20' :
                        alert.status === 'ACKNOWLEDGED' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' :
                        alert.status === 'RESOLVED' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                        'bg-slate-500/10 text-slate-400 border border-slate-500/20'
                      }`}>
                        {alert.status === 'RESOLVED' && <CheckCircle className="w-2.5 h-2.5" />}
                        {alert.status === 'ACKNOWLEDGED' && <Clock className="w-2.5 h-2.5" />}
                        {alert.status === 'ACTIVE' && <ShieldAlert className="w-2.5 h-2.5 animate-pulse" />}
                        {alert.status === 'SUPPRESSED' && <ShieldX className="w-2.5 h-2.5" />}
                        {alert.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-400 whitespace-nowrap">
                      {alert.acknowledgedBy ? (
                        <div className="flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-cyan-400" />
                          <span>{alert.acknowledgedBy.firstName} {alert.acknowledgedBy.lastName}</span>
                        </div>
                      ) : (
                        <span className="text-slate-500 italic">Unassigned</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right space-x-1.5 whitespace-nowrap">
                      {alert.status === 'ACTIVE' && hasRole(['ADMIN', 'ENGINEER', 'NOC_OPERATOR']) && (
                        <button
                          onClick={() => handleAcknowledge(alert.id)}
                          className="px-2 py-1 bg-cyan-500 text-slate-900 font-bold hover:bg-cyan-400 rounded transition-all"
                        >
                          Acknowledge
                        </button>
                      )}

                      {(alert.status === 'ACTIVE' || alert.status === 'ACKNOWLEDGED') && hasRole(['ADMIN', 'ENGINEER']) && (
                        <button
                          onClick={() => handleResolve(alert.id)}
                          className="px-2 py-1 bg-emerald-600 text-slate-100 hover:bg-emerald-500 rounded transition-all font-semibold"
                        >
                          Resolve
                        </button>
                      )}

                      {alert.status === 'ACTIVE' && hasRole(['ADMIN', 'ENGINEER', 'NOC_OPERATOR']) && (
                        <button
                          onClick={() => handleEscalate(alert.id)}
                          className="p-1 text-slate-400 hover:text-slate-200 border border-slate-800 hover:border-slate-700 rounded transition-all inline-flex items-center"
                          title="Escalate Alert Level"
                        >
                          <ArrowUp className="w-3.5 h-3.5 text-orange-400" />
                        </button>
                      )}

                      {alert.status === 'ACTIVE' && hasRole(['ADMIN', 'ENGINEER']) && (
                        <button
                          onClick={() => handleSuppress(alert.id)}
                          className="p-1 text-slate-400 hover:text-slate-200 border border-slate-800 hover:border-slate-700 rounded transition-all inline-flex items-center"
                          title="Suppress Alarm"
                        >
                          <ShieldX className="w-3.5 h-3.5 text-slate-500" />
                        </button>
                      )}

                      {alert.incidentId && (
                        <Link
                          to={`/incidents/${alert.incidentId}`}
                          className="p-1 text-slate-400 hover:text-cyan-400 border border-slate-800 hover:border-slate-700 rounded transition-all inline-flex items-center"
                          title="View Incident Room"
                        >
                          <Activity className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
