import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { History, Search, Filter, Terminal, User, ShieldAlert } from 'lucide-react';

export const ActivityLogs: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Filters
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');

  const fetchLogs = async () => {
    try {
      const res = await api.get(`/logs`);
      setLogs(res.data);
    } catch (err) {
      console.error('Failed to load activity logs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const filteredLogs = logs.filter((log) => {
    const matchesSearch =
      log.action.toLowerCase().includes(search.toLowerCase()) ||
      (log.details && log.details.toLowerCase().includes(search.toLowerCase())) ||
      (log.user && log.user.email.toLowerCase().includes(search.toLowerCase()));

    const matchesModule = moduleFilter ? log.module === moduleFilter : true;

    return matchesSearch && matchesModule;
  });

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <History className="w-8 h-8 text-cyan-400 animate-spin" />
          <span className="text-slate-400 font-mono text-xs">Retrieving audit journals...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-100">System Audit Trails & Logs</h2>
        <p className="text-xs text-slate-500 mt-1">Review chronological records of configuration changes, user logins, and incident updates</p>
      </div>

      {/* Filter toolbar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 glass-panel rounded-xl">
        <div className="relative md:col-span-2">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action details, operator emails..."
            className="w-full pl-9 pr-4 py-1.5 text-xs rounded-lg glass-input"
          />
        </div>

        <div>
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs rounded-lg glass-input bg-[#080C14]"
          >
            <option value="">All System Modules</option>
            <option value="AUTH">AUTH</option>
            <option value="DEVICE">DEVICE</option>
            <option value="ALERT">ALERT</option>
            <option value="INCIDENT">INCIDENT</option>
            <option value="USER">USER</option>
            <option value="SETTING">SETTING</option>
          </select>
        </div>
      </div>

      {/* Audit List Table */}
      <div className="glass-panel rounded-xl overflow-hidden border border-slate-800">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-900/60 border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider">
              <th className="px-6 py-3.5">Timestamp</th>
              <th className="px-6 py-3.5">Module</th>
              <th className="px-6 py-3.5">Audit Action</th>
              <th className="px-6 py-3.5">Operations Details</th>
              <th className="px-6 py-3.5">Operator Name</th>
              <th className="px-6 py-3.5">Source IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-850">
            {filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center p-8 text-slate-500 font-mono">No audit trail records found.</td>
              </tr>
            ) : (
              filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-850/15 transition-colors">
                  <td className="px-6 py-4 font-mono text-slate-400 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="px-6 py-4">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-cyan-400 font-bold font-mono">
                      {log.module}
                    </span>
                  </td>
                  <td className="px-6 py-4 font-semibold text-slate-200">{log.action}</td>
                  <td className="px-6 py-4 text-slate-300 max-w-sm font-mono text-[10px]">{log.details || 'N/A'}</td>
                  <td className="px-6 py-4">
                    {log.user ? (
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                        <div>
                          <p className="font-semibold text-slate-200">{log.user.firstName} {log.user.lastName}</p>
                          <p className="text-[10px] text-slate-500 font-mono">{log.user.email}</p>
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-500 italic">SYSTEM</span>
                    )}
                  </td>
                  <td className="px-6 py-4 font-mono text-slate-450">{log.ipAddress || 'local'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
