import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import {
  Cpu, Plus, Search, Filter, ShieldAlert, CheckCircle,
  AlertCircle, Wrench, Settings, Trash2, ArrowUpRight
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const Devices: React.FC = () => {
  const { user, hasRole } = useAuth();
  const { socket } = useSocket();

  const [devices, setDevices] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [engineers, setEngineers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  // Add Device Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newDevice, setNewDevice] = useState({
    hostname: '',
    ipAddress: '',
    deviceType: 'ROUTER',
    vendor: '',
    model: '',
    location: '',
    siteId: '',
    parentDeviceId: '',
    pingEnabled: true,
    tcpPortChecks: '',
    httpUrlCheck: '',
    dnsCheckHost: '',
    agentToken: '',
    assignedEngineerId: ''
  });
  const [modalError, setModalError] = useState('');

  const fetchDevices = async () => {
    try {
      const [devRes, siteRes, usersRes] = await Promise.all([
        api.get('/devices'),
        api.get('/topology'), // fetch topology nodes to get sites and existing devices
        api.get('/users').catch(() => ({ data: [] })) // Fallback if viewer/engineer cannot view users
      ]);

      setDevices(devRes.data);
      setSites(siteRes.data.sites);
      setEngineers(usersRes.data.filter((u: any) => u.role === 'ENGINEER'));
    } catch (err) {
      console.error('Failed to fetch devices inventory:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDevices();
  }, []);

  // Listen for real-time WebSocket status updates
  useEffect(() => {
    if (!socket) return;

    const handleDeviceUpdate = (updatedDev: any) => {
      setDevices(prev => {
        const exists = prev.some(d => d.id === updatedDev.id);
        if (exists) {
          return prev.map(d => (d.id === updatedDev.id ? updatedDev : d));
        }
        return [...prev, updatedDev];
      });
    };

    socket.on('device:update', handleDeviceUpdate);
    return () => {
      socket.off('device:update', handleDeviceUpdate);
    };
  }, [socket]);

  // Handle Add Device
  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    
    if (!newDevice.siteId) {
      setModalError('Please assign a site.');
      return;
    }

    try {
      await api.post('/devices', newDevice);
      setShowAddModal(false);
      // Reset form
      setNewDevice({
        hostname: '',
        ipAddress: '',
        deviceType: 'ROUTER',
        vendor: '',
        model: '',
        location: '',
        siteId: '',
        parentDeviceId: '',
        pingEnabled: true,
        tcpPortChecks: '',
        httpUrlCheck: '',
        dnsCheckHost: '',
        agentToken: '',
        assignedEngineerId: ''
      });
      fetchDevices();
    } catch (err: any) {
      setModalError(err.response?.data?.error || 'Failed to register new device.');
    }
  };

  // Handle Delete Device
  const handleDelete = async (deviceId: string) => {
    if (window.confirm('Are you sure you want to retire this device from active monitoring?')) {
      try {
        await api.post(`/devices/delete/${deviceId}`);
        fetchDevices();
      } catch (err) {
        console.error('Failed to delete device:', err);
      }
    }
  };

  const filteredDevices = devices.filter((dev) => {
    const matchesSearch =
      dev.hostname.toLowerCase().includes(search.toLowerCase()) ||
      dev.ipAddress.includes(search) ||
      dev.vendor.toLowerCase().includes(search.toLowerCase()) ||
      dev.model.toLowerCase().includes(search.toLowerCase());

    const matchesSite = siteFilter ? dev.siteId === siteFilter : true;
    const matchesStatus = statusFilter ? dev.status === statusFilter : true;
    const matchesType = typeFilter ? dev.deviceType === typeFilter : true;

    return matchesSearch && matchesSite && matchesStatus && matchesType;
  });

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <ActivityIndicator />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Action Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-100">Network Devices Inventory</h2>
          <p className="text-xs text-slate-500 mt-1">Manage network elements, host configurations, and real-world polling</p>
        </div>
        {hasRole(['ADMIN']) && (
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-900 font-bold rounded-lg text-xs transition-all shadow-[0_4px_15px_rgba(6,182,212,0.15)]"
          >
            <Plus className="w-4 h-4" /> Add Network Node
          </button>
        )}
      </div>

      {/* Filters Toolbar */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 glass-panel rounded-xl">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hostname, IP, model..."
            className="w-full pl-9 pr-4 py-1.5 text-xs rounded-lg glass-input"
          />
        </div>

        <div>
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs rounded-lg glass-input bg-[#080C14]"
          >
            <option value="">All Sites / Locations</option>
            {sites.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>

        <div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs rounded-lg glass-input bg-[#080C14]"
          >
            <option value="">All Health Statuses</option>
            <option value="HEALTHY">HEALTHY</option>
            <option value="WARNING">WARNING</option>
            <option value="DOWN">DOWN</option>
            <option value="MAINTENANCE">MAINTENANCE</option>
          </select>
        </div>

        <div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs rounded-lg glass-input bg-[#080C14]"
          >
            <option value="">All Device Types</option>
            <option value="ROUTER">ROUTER</option>
            <option value="SWITCH">SWITCH</option>
            <option value="FIREWALL">FIREWALL</option>
            <option value="WIRELESS_CONTROLLER">WIRELESS CONTROLLER</option>
            <option value="ACCESS_POINT">ACCESS POINT</option>
            <option value="SERVER">SERVER</option>
          </select>
        </div>
      </div>

      {/* Inventory Table Card */}
      <div className="glass-panel rounded-xl overflow-hidden">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="bg-slate-900/60 border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider">
              <th className="px-6 py-3.5">Hostname & IP</th>
              <th className="px-6 py-3.5">Device Type</th>
              <th className="px-6 py-3.5">Vendor & Model</th>
              <th className="px-6 py-3.5">Site / Location</th>
              <th className="px-6 py-3.5">Telemetry Health</th>
              <th className="px-6 py-3.5">Uptime</th>
              <th className="px-6 py-3.5">Latency</th>
              <th className="px-6 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {filteredDevices.length === 0 ? (
              <tr>
                <td colSpan={8} className="text-center p-8 text-slate-500">No devices match active filter settings.</td>
              </tr>
            ) : (
              filteredDevices.map((dev) => (
                <tr key={dev.id} className="hover:bg-slate-800/10 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-semibold text-slate-200">{dev.hostname}</div>
                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">{dev.ipAddress}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="px-2 py-0.5 rounded bg-slate-800/80 text-[10px] text-slate-300 font-medium">
                      {dev.deviceType}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-slate-300">
                    {dev.vendor} <span className="text-[10px] text-slate-500 block">{dev.model}</span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-slate-300">{dev.site?.name}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{dev.location}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase font-mono ${
                      dev.status === 'HEALTHY' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' :
                      dev.status === 'WARNING' ? 'bg-amber-500/15 text-amber-400 border border-amber-500/25' :
                      dev.status === 'DOWN' ? 'bg-red-500/15 text-red-400 border border-red-500/25 animate-pulse' :
                      'bg-slate-500/15 text-slate-400 border border-slate-500/25'
                    }`}>
                      {dev.status === 'HEALTHY' && <CheckCircle className="w-3 h-3" />}
                      {dev.status === 'WARNING' && <ShieldAlert className="w-3 h-3" />}
                      {dev.status === 'DOWN' && <AlertCircle className="w-3 h-3" />}
                      {dev.status === 'MAINTENANCE' && <Wrench className="w-3 h-3" />}
                      {dev.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 font-mono text-slate-300">{dev.uptime.toFixed(1)}%</td>
                  <td className="px-6 py-4 font-mono text-slate-300">
                    {dev.lastResponseTime >= 0 ? `${dev.lastResponseTime}ms` : 'timeout'}
                  </td>
                  <td className="px-6 py-4 text-right space-x-2">
                    <Link
                      to={`/devices/${dev.id}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-800 text-cyan-400 hover:text-cyan-300 hover:bg-slate-750 border border-slate-700/80 rounded-md transition-all font-semibold"
                    >
                      Metrics <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                    {hasRole(['ADMIN']) && (
                      <button
                        onClick={() => handleDelete(dev.id)}
                        className="p-1 text-slate-500 hover:text-red-400 hover:bg-red-500/5 border border-transparent hover:border-red-500/10 rounded transition-all inline-flex items-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add Device Glass Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="w-full max-w-2xl glass-panel bg-slate-900 p-8 rounded-2xl border border-slate-800 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-100 mb-6">Register Network Element & Configure Polling</h3>
            
            {modalError && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-xs font-semibold">
                {modalError}
              </div>
            )}

            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Hostname</label>
                  <input
                    type="text"
                    required
                    value={newDevice.hostname}
                    onChange={(e) => setNewDevice({ ...newDevice, hostname: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
                    placeholder="e.g. hq-core-router-02"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">IP Address / DNS Target</label>
                  <input
                    type="text"
                    required
                    value={newDevice.ipAddress}
                    onChange={(e) => setNewDevice({ ...newDevice, ipAddress: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
                    placeholder="e.g. 192.168.1.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Device Type</label>
                  <select
                    value={newDevice.deviceType}
                    onChange={(e) => setNewDevice({ ...newDevice, deviceType: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded-lg glass-input bg-[#080C14]"
                  >
                    <option value="ROUTER">ROUTER</option>
                    <option value="SWITCH">SWITCH</option>
                    <option value="FIREWALL">FIREWALL</option>
                    <option value="WIRELESS_CONTROLLER">WIRELESS CONTROLLER</option>
                    <option value="ACCESS_POINT">ACCESS POINT</option>
                    <option value="SERVER">SERVER</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Site Placement</label>
                  <select
                    value={newDevice.siteId}
                    onChange={(e) => setNewDevice({ ...newDevice, siteId: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded-lg glass-input bg-[#080C14]"
                  >
                    <option value="">Select Site Placement</option>
                    {sites.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Vendor</label>
                  <input
                    type="text"
                    value={newDevice.vendor}
                    onChange={(e) => setNewDevice({ ...newDevice, vendor: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
                    placeholder="e.g. Cisco"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Model</label>
                  <input
                    type="text"
                    value={newDevice.model}
                    onChange={(e) => setNewDevice({ ...newDevice, model: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
                    placeholder="e.g. Catalyst 9300"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Location Details</label>
                  <input
                    type="text"
                    value={newDevice.location}
                    onChange={(e) => setNewDevice({ ...newDevice, location: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
                    placeholder="e.g. Rack A1"
                  />
                </div>
              </div>

              {/* Advanced Monitoring Configs */}
              <div className="border-t border-slate-800 pt-4 mt-6">
                <span className="block text-xs font-semibold text-cyan-400 uppercase tracking-wider mb-3">
                  Advanced Polling & Agent parameters
                </span>
                
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">Parent Node (Dependency RCA Tree)</label>
                    <select
                      value={newDevice.parentDeviceId}
                      onChange={(e) => setNewDevice({ ...newDevice, parentDeviceId: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs rounded-lg glass-input bg-[#080C14]"
                    >
                      <option value="">No parent (Internet Gateway / Core Root)</option>
                      {devices.map(d => <option key={d.id} value={d.id}>{d.hostname} ({d.ipAddress})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">NetPulse Agent Token (Optional)</label>
                    <input
                      type="text"
                      value={newDevice.agentToken}
                      onChange={(e) => setNewDevice({ ...newDevice, agentToken: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
                      placeholder="e.g. agent-token-hq-srv-02"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="pingEnabled"
                      checked={newDevice.pingEnabled}
                      onChange={(e) => setNewDevice({ ...newDevice, pingEnabled: e.target.checked })}
                      className="rounded border-slate-700 bg-slate-800/60 text-cyan-500"
                    />
                    <label htmlFor="pingEnabled" className="text-xs text-slate-300">Enable ICMP Ping latency monitoring</label>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">TCP Port Checks (comma-separated)</label>
                    <input
                      type="text"
                      value={newDevice.tcpPortChecks}
                      onChange={(e) => setNewDevice({ ...newDevice, tcpPortChecks: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
                      placeholder="e.g. 22,80,443"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">HTTP Url Health Check Target</label>
                    <input
                      type="text"
                      value={newDevice.httpUrlCheck}
                      onChange={(e) => setNewDevice({ ...newDevice, httpUrlCheck: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
                      placeholder="e.g. http://google.com/health"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">DNS Lookup Check Target Hostname</label>
                    <input
                      type="text"
                      value={newDevice.dnsCheckHost}
                      onChange={(e) => setNewDevice({ ...newDevice, dnsCheckHost: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs rounded-lg glass-input"
                      placeholder="e.g. github.com"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">Assigned Support Engineer</label>
                    <select
                      value={newDevice.assignedEngineerId}
                      onChange={(e) => setNewDevice({ ...newDevice, assignedEngineerId: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs rounded-lg glass-input bg-[#080C14]"
                    >
                      <option value="">Claim / Unassigned</option>
                      {engineers.map(e => <option key={e.id} value={e.id}>{e.firstName} {e.lastName}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex gap-4 justify-end mt-8 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg text-xs font-semibold hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-900 font-bold rounded-lg text-xs"
                >
                  Register Node
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

const ActivityIndicator = () => (
  <div className="flex flex-col items-center gap-3">
    <Cpu className="w-8 h-8 text-cyan-400 animate-spin" />
    <span className="text-slate-400 font-mono text-xs">Accessing devices repository...</span>
  </div>
);
