import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  Settings as SettingsIcon, ShieldAlert, Wrench, Plus,
  Trash2, Clock, CheckCircle, AlertCircle, Play
} from 'lucide-react';

export const Settings: React.FC = () => {
  const { user, hasRole } = useAuth();

  const [policies, setPolicies] = useState<any[]>([]);
  const [windows, setWindows] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // New Maintenance Window Form State
  const [newWindow, setNewWindow] = useState({
    deviceId: '',
    name: '',
    startTime: '',
    endTime: ''
  });
  const [windowError, setWindowError] = useState('');
  const [windowSuccess, setWindowSuccess] = useState('');

  // SLA Policy Edit States
  const [editPolicyId, setEditPolicyId] = useState('');
  const [editAckLimit, setEditAckLimit] = useState(300);
  const [editResLimit, setEditResLimit] = useState(1800);

  const fetchSettings = async () => {
    try {
      const [policiesRes, windowsRes, devicesRes] = await Promise.all([
        api.get('/sla-policies'),
        api.get('/maintenance'),
        api.get('/devices')
      ]);
      setPolicies(policiesRes.data);
      setWindows(windowsRes.data);
      setDevices(devicesRes.data);
    } catch (err) {
      console.error('Failed to load settings data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleCreateMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    setWindowError('');
    setWindowSuccess('');

    if (!newWindow.deviceId || !newWindow.name || !newWindow.startTime || !newWindow.endTime) {
      setWindowError('All fields are required.');
      return;
    }

    try {
      await api.post('/maintenance', newWindow);
      setWindowSuccess('Maintenance window successfully scheduled!');
      // Reset form
      setNewWindow({ deviceId: '', name: '', startTime: '', endTime: '' });
      fetchSettings();
    } catch (err: any) {
      setWindowError(err.response?.data?.error || 'Failed to schedule maintenance.');
    }
  };

  const handleDeleteMaintenance = async (windowId: string) => {
    if (window.confirm('Cancel this maintenance window? Outage alerts will re-engage immediately.')) {
      try {
        await api.post(`/maintenance/delete/${windowId}`);
        fetchSettings();
      } catch (err) {
        console.error('Failed to cancel maintenance:', err);
      }
    }
  };

  const handleUpdatePolicy = async (policyId: string) => {
    try {
      await api.put(`/sla-policies/${policyId}`, {
        ackLimitSeconds: editAckLimit,
        resLimitSeconds: editResLimit
      });
      setEditPolicyId('');
      fetchSettings();
    } catch (err) {
      console.error('Failed to update policy:', err);
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <SettingsIcon className="w-8 h-8 text-cyan-400 animate-spin" />
          <span className="text-slate-400 font-mono text-xs">Accessing NetPulse System settings...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-100">SLA Policies & Maintenance Windows</h2>
        <p className="text-xs text-slate-500 mt-1">Configure service response limits and schedule offline windows for hardware upgrades</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* SLA Policies Column */}
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-panel p-6 rounded-xl border border-slate-800">
            <h3 className="text-sm font-semibold text-slate-200 mb-1 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-cyan-400" /> Active SLA Policies
            </h3>
            <p className="text-xs text-slate-500 mb-4">Response and resolution target goals mapped to incident priority</p>

            <div className="space-y-4">
              {policies.map((p) => {
                const isEditing = editPolicyId === p.id;
                return (
                  <div key={p.id} className="p-4 bg-slate-950/40 border border-slate-800 rounded-xl space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-xs text-slate-200">{p.name}</span>
                      <span className="px-2 py-0.5 rounded text-[8px] font-bold bg-slate-800 text-cyan-400 font-mono">
                        {p.severity}
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="grid grid-cols-2 gap-4 text-xs">
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-1">Acknowledge Goal (Seconds)</label>
                          <input
                            type="number"
                            value={editAckLimit}
                            onChange={(e) => setEditAckLimit(parseInt(e.target.value, 10))}
                            className="w-full px-2.5 py-1 rounded-md glass-input"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-1">Resolution Goal (Seconds)</label>
                          <input
                            type="number"
                            value={editResLimit}
                            onChange={(e) => setEditResLimit(parseInt(e.target.value, 10))}
                            className="w-full px-2.5 py-1 rounded-md glass-input"
                          />
                        </div>
                        <div className="col-span-2 flex justify-end gap-2 mt-2">
                          <button
                            onClick={() => setEditPolicyId('')}
                            className="px-3 py-1 bg-slate-800 text-slate-400 hover:text-slate-200 rounded text-[11px]"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => handleUpdatePolicy(p.id)}
                            className="px-3 py-1 bg-cyan-500 text-slate-900 font-bold rounded text-[11px]"
                          >
                            Save Limits
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 text-xs font-mono text-slate-400">
                        <div>
                          <span className="text-slate-500">Ack Time Limit:</span> {Math.round(p.ackLimitSeconds / 60)} mins ({p.ackLimitSeconds}s)
                        </div>
                        <div>
                          <span className="text-slate-500">Res Time Limit:</span> {Math.round(p.resLimitSeconds / 60)} mins ({p.resLimitSeconds}s)
                        </div>
                        {hasRole(['ADMIN']) && (
                          <button
                            onClick={() => {
                              setEditPolicyId(p.id);
                              setEditAckLimit(p.ackLimitSeconds);
                              setEditResLimit(p.resLimitSeconds);
                            }}
                            className="text-left text-[10px] text-cyan-400 hover:underline mt-2 col-span-2"
                          >
                            Modify Policy Parameters
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Maintenance Windows List */}
          <div className="glass-panel p-6 rounded-xl border border-slate-800">
            <h3 className="text-sm font-semibold text-slate-200 mb-1 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-cyan-400" /> Active & Scheduled Maintenance Windows
            </h3>
            <p className="text-xs text-slate-500 mb-4">Devices currently bypassing alert/incident triggers</p>

            <div className="space-y-3 max-h-60 overflow-y-auto">
              {windows.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500 glass-panel">No maintenance windows scheduled.</div>
              ) : (
                windows.map((win) => {
                  const now = new Date();
                  const start = new Date(win.startTime);
                  const end = new Date(win.endTime);
                  const isActive = start <= now && end >= now;

                  return (
                    <div key={win.id} className="p-3 bg-slate-950/40 border border-slate-800 rounded-lg flex items-center justify-between text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-200">{win.name}</span>
                          <span className={`px-2 py-0.2 rounded text-[8px] font-bold font-mono uppercase ${
                            isActive ? 'bg-orange-500/20 text-orange-400 animate-pulse' : 'bg-slate-800 text-slate-400'
                          }`}>
                            {isActive ? 'ACTIVE NOW' : 'PENDING'}
                          </span>
                        </div>
                        <p className="text-slate-400 text-[10px] mt-1">Device: {win.device?.hostname}</p>
                        <p className="text-slate-500 text-[9px] font-mono mt-0.5">
                          {start.toLocaleString()} - {end.toLocaleString()}
                        </p>
                      </div>

                      {hasRole(['ADMIN', 'ENGINEER']) && (
                        <button
                          onClick={() => handleDeleteMaintenance(win.id)}
                          className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/5 rounded transition-all"
                          title="Cancel Maintenance Schedule"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Schedule Maintenance Window Form */}
        {hasRole(['ADMIN', 'ENGINEER']) && (
          <div className="glass-panel p-6 rounded-xl border border-slate-800 flex flex-col">
            <h3 className="text-sm font-semibold text-slate-200 mb-1 flex items-center gap-2">
              <Plus className="w-4 h-4 text-cyan-400" /> Schedule Maintenance
            </h3>
            <p className="text-xs text-slate-500 mb-4">Set time bounds to suppress telemetry alarms during updates</p>

            {windowError && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-xs font-semibold">
                {windowError}
              </div>
            )}

            {windowSuccess && (
              <div className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg text-xs font-semibold">
                {windowSuccess}
              </div>
            )}

            <form onSubmit={handleCreateMaintenance} className="space-y-4 text-xs flex-1 flex flex-col justify-between">
              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Target Network Element</label>
                  <select
                    required
                    value={newWindow.deviceId}
                    onChange={(e) => setNewWindow({ ...newWindow, deviceId: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg glass-input bg-[#080C14]"
                  >
                    <option value="">Select device...</option>
                    {devices.map(d => <option key={d.id} value={d.id}>{d.hostname} ({d.ipAddress})</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Schedule Name / Reason</label>
                  <input
                    type="text"
                    required
                    value={newWindow.name}
                    onChange={(e) => setNewWindow({ ...newWindow, name: e.target.value })}
                    placeholder="e.g. Firmware patch upgrade v2.4"
                    className="w-full px-3 py-1.5 rounded-lg glass-input"
                  />
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Maintenance Window Start</label>
                  <input
                    type="datetime-local"
                    required
                    value={newWindow.startTime}
                    onChange={(e) => setNewWindow({ ...newWindow, startTime: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg glass-input"
                  />
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Maintenance Window End</label>
                  <input
                    type="datetime-local"
                    required
                    value={newWindow.endTime}
                    onChange={(e) => setNewWindow({ ...newWindow, endTime: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg glass-input"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-900 font-bold rounded-lg mt-6 shadow-[0_4px_15px_rgba(6,182,212,0.15)]"
              >
                Schedule Suppression Window
              </button>
            </form>
          </div>
        )}

      </div>
    </div>
  );
};
