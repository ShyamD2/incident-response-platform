import React, { useState, useEffect } from 'react';
import api from '../services/api';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import {
  BarChart3, Activity, Clock, ShieldAlert, Cpu, MapPin, Printer
} from 'lucide-react';

export const Analytics: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [trends, setTrends] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = async () => {
    try {
      const [summaryRes, trendsRes] = await Promise.all([
        api.get('/analytics/summary'),
        api.get('/analytics/trends')
      ]);
      setData(summaryRes.data);
      setTrends(trendsRes.data);
    } catch (err) {
      console.error('Failed to load analytics charts:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <BarChart3 className="w-8 h-8 text-cyan-400 animate-spin" />
          <span className="text-slate-400 font-mono text-xs">Generating operation reports...</span>
        </div>
      </div>
    );
  }

  const availabilityData = data?.siteAvailability || [];
  const unstableDevices = data?.unstableDevices || [];
  const affectedSites = data?.affectedSites || [];

  return (
    <div className="space-y-6 print:p-8 print:bg-white print:text-black">
      {/* Header */}
      <div className="flex justify-between items-center print:hidden">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-100">Operations Analytics & KPIs</h2>
          <p className="text-xs text-slate-500 mt-1">Review historical outage drivers, response times, and SLA compliance metrics</p>
        </div>
        <button
          onClick={handlePrint}
          className="flex items-center gap-2 px-3 py-2 bg-slate-800 border border-slate-700 hover:bg-slate-700 text-xs font-semibold text-slate-200 rounded-lg transition-all"
        >
          <Printer className="w-4 h-4" /> Export Operations Report (PDF)
        </button>
      </div>

      {/* SLA Metric Gauges row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* MTTR */}
        <div className="glass-panel p-5 rounded-xl border border-slate-800 flex items-center gap-4">
          <div className="p-3 bg-cyan-500/10 text-cyan-400 rounded-xl">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-medium">MTTR (Mean Time to Resolve)</span>
            <p className="text-2xl font-bold font-mono text-slate-100 mt-1">{data?.mttr || 0} mins</p>
            <p className="text-[10px] text-slate-500 mt-0.5">Target: &lt; 30 mins</p>
          </div>
        </div>

        {/* MTTA */}
        <div className="glass-panel p-5 rounded-xl border border-slate-800 flex items-center gap-4">
          <div className="p-3 bg-blue-500/10 text-blue-400 rounded-xl">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-medium">MTTA (Mean Time to Acknowledge)</span>
            <p className="text-2xl font-bold font-mono text-slate-100 mt-1">{data?.mtta || 0} mins</p>
            <p className="text-[10px] text-slate-500 mt-0.5">Target: &lt; 5 mins</p>
          </div>
        </div>

        {/* SLA Compliance */}
        <div className="glass-panel p-5 rounded-xl border border-slate-800 flex items-center gap-4">
          <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-medium">Overall SLA Compliance</span>
            <p className="text-2xl font-bold font-mono text-emerald-400 mt-1">{data?.slaCompliance || 100}%</p>
            <p className="text-[10px] text-emerald-500 mt-0.5">Target SLA: &gt;= 99.0%</p>
          </div>
        </div>
      </div>

      {/* Detailed Graphs grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Site Availability Bar chart */}
        <div className="glass-panel p-6 rounded-xl border border-slate-800 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-200 mb-1">Site Availability (%)</h3>
            <p className="text-xs text-slate-500 mb-4">Average uptime metrics per branch office location</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={availabilityData} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis type="number" domain={[90, 100]} stroke="#64748B" fontSize={10} />
                <YAxis dataKey="siteName" type="category" stroke="#64748B" fontSize={10} />
                <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#1E293B' }} />
                <Bar name="Availability" dataKey="availability" fill="#06B6D4" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Incident Frequency trends */}
        <div className="glass-panel p-6 rounded-xl border border-slate-800 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-200 mb-1">Daily Incident Frequencies</h3>
            <p className="text-xs text-slate-500 mb-4">Total outage event occurrences per day</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="date" stroke="#64748B" fontSize={10} />
                <YAxis stroke="#64748B" fontSize={10} />
                <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#1E293B' }} />
                <Bar name="Incident occurrences" dataKey="outages" fill="#EF4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Unstable Devices list */}
        <div className="glass-panel p-6 rounded-xl border border-slate-800">
          <h3 className="text-sm font-semibold text-slate-200 mb-1">Top Outage Drivers (Devices)</h3>
          <p className="text-xs text-slate-500 mb-4">Devices triggering the highest count of alerts</p>
          
          <div className="space-y-3">
            {unstableDevices.length === 0 ? (
              <p className="text-xs text-slate-500 italic text-center p-4">No alarms recorded recently. Systems quiet.</p>
            ) : (
              unstableDevices.map((dev: any, idx: number) => (
                <div key={idx} className="p-3 bg-slate-950/40 border border-slate-800 rounded-lg flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <Cpu className="w-4 h-4 text-cyan-400" />
                    <div>
                      <p className="font-semibold text-slate-200">{dev.hostname}</p>
                      <p className="text-[10px] text-slate-500 font-mono mt-0.5">{dev.ip} • {dev.type}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-red-400 font-bold font-mono">{dev.alertCount} alerts</span>
                    <span className="block text-[9px] text-slate-500 mt-0.5">unstable flags</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Affected Sites list */}
        <div className="glass-panel p-6 rounded-xl border border-slate-800">
          <h3 className="text-sm font-semibold text-slate-200 mb-1">Top Incident Locations (Sites)</h3>
          <p className="text-xs text-slate-500 mb-4">Site locations with highest alert frequency logs</p>

          <div className="space-y-3">
            {affectedSites.length === 0 ? (
              <p className="text-xs text-slate-500 italic text-center p-4">No branch site anomalies detected.</p>
            ) : (
              affectedSites.map((site: any, idx: number) => (
                <div key={idx} className="p-3 bg-slate-950/40 border border-slate-800 rounded-lg flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <MapPin className="w-4 h-4 text-orange-400" />
                    <span className="font-semibold text-slate-200">{site.siteName}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-orange-400 font-bold font-mono">{site.alertCount} warnings</span>
                    <span className="block text-[9px] text-slate-500 mt-0.5">NOC warnings logged</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
