import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';
import {
  Activity, Search, Filter, ShieldAlert, CheckCircle,
  AlertCircle, Clock, MapPin, User, ArrowRight
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const Incidents: React.FC = () => {
  const { socket } = useSocket();

  const [incidents, setIncidents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const fetchIncidents = async () => {
    try {
      const res = await api.get('/incidents');
      setIncidents(res.data);
    } catch (err) {
      console.error('Failed to load incidents index:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIncidents();
  }, []);

  // Socket updates
  useEffect(() => {
    if (!socket) return;

    const handleIncidentUpdate = (updatedInc: any) => {
      setIncidents(prev => {
        const exists = prev.some(i => i.id === updatedInc.id);
        if (exists) {
          return prev.map(i => (i.id === updatedInc.id ? updatedInc : i));
        }
        return [updatedInc, ...prev];
      });
    };

    socket.on('incident:update', handleIncidentUpdate);
    return () => {
      socket.off('incident:update', handleIncidentUpdate);
    };
  }, [socket]);

  const filteredIncidents = incidents.filter((inc) => {
    const matchesStatus = statusFilter ? inc.status === statusFilter : true;
    const matchesPriority = priorityFilter ? inc.slaPolicy?.severity === priorityFilter : true;
    return matchesStatus && matchesPriority;
  });

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Activity className="w-8 h-8 text-cyan-400 animate-spin" />
          <span className="text-slate-400 font-mono text-xs">Accessing Incident Command registry...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-100">Incident Command Queue</h2>
        <p className="text-xs text-slate-500 mt-1">Review, assign, and track live network outage incidents and SLA timers</p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 glass-panel rounded-xl">
        <div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs rounded-lg glass-input bg-[#080C14]"
          >
            <option value="">All Workflow States</option>
            <option value="OPEN">OPEN</option>
            <option value="INVESTIGATING">INVESTIGATING</option>
            <option value="IDENTIFIED">IDENTIFIED</option>
            <option value="FIX_IN_PROGRESS">FIX IN PROGRESS</option>
            <option value="MONITORING">MONITORING</option>
            <option value="RESOLVED">RESOLVED</option>
            <option value="CLOSED">CLOSED</option>
          </select>
        </div>

        <div>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs rounded-lg glass-input bg-[#080C14]"
          >
            <option value="">All Priorities</option>
            <option value="CRITICAL">CRITICAL (SLA: 30m)</option>
            <option value="HIGH">HIGH (SLA: 2hr)</option>
            <option value="MEDIUM">MEDIUM (SLA: 8hr)</option>
            <option value="LOW">LOW (SLA: 24hr)</option>
          </select>
        </div>
      </div>

      {/* Incidents table/card list */}
      <div className="grid grid-cols-1 gap-4">
        {filteredIncidents.length === 0 ? (
          <div className="text-center p-8 glass-panel text-slate-500">No active incidents matching criteria.</div>
        ) : (
          filteredIncidents.map((inc) => (
            <IncidentCard key={inc.id} incident={inc} />
          ))
        )}
      </div>
    </div>
  );
};

// Sub-component for individual card with live SLA countdowns
const IncidentCard: React.FC<{ incident: any }> = ({ incident }) => {
  const [ackTimeLeft, setAckTimeLeft] = useState('');
  const [resTimeLeft, setResTimeLeft] = useState('');

  useEffect(() => {
    if (!incident.slaPolicy) return;
    if (incident.status === 'RESOLVED' || incident.status === 'CLOSED') {
      setAckTimeLeft('MET');
      setResTimeLeft('MET');
      return;
    }

    const timer = setInterval(() => {
      const now = Date.now();
      const creation = new Date(incident.createdAt).getTime();
      const elapsedSec = (now - creation) / 1000;

      // 1. Acknowledge limit
      if (incident.assignedEngineer) {
        setAckTimeLeft('MET');
      } else {
        const ackLimit = incident.slaPolicy.ackLimitSeconds;
        const ackRemaining = ackLimit - elapsedSec;
        if (ackRemaining <= 0 || incident.slaBreachAck) {
          setAckTimeLeft('BREACHED');
        } else {
          setAckTimeLeft(formatTime(ackRemaining));
        }
      }

      // 2. Resolution limit
      const resLimit = incident.slaPolicy.resLimitSeconds;
      const resRemaining = resLimit - elapsedSec;
      if (resRemaining <= 0 || incident.slaBreachResolve) {
        setResTimeLeft('BREACHED');
      } else {
        setResTimeLeft(formatTime(resRemaining));
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [incident]);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    if (m > 60) {
      const h = Math.floor(m / 60);
      const rm = m % 60;
      return `${h}h ${rm}m`;
    }
    return `${m}m ${s}s`;
  };

  const severity = incident.slaPolicy?.severity || 'LOW';

  return (
    <div className={`p-5 glass-panel rounded-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 hover:border-cyan-500/30 transition-all border-l-4 ${
      severity === 'CRITICAL' ? 'border-l-red-500' :
      severity === 'HIGH' ? 'border-l-orange-400' :
      severity === 'MEDIUM' ? 'border-l-amber-500' : 'border-l-slate-500'
    }`}>
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <span className="font-mono text-cyan-400 font-bold">{incident.incidentId}</span>
          <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase ${
            incident.status === 'OPEN' ? 'bg-red-500/10 text-red-400 border border-red-500/25' :
            incident.status === 'INVESTIGATING' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/25' :
            incident.status === 'RESOLVED' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25' :
            'bg-slate-500/15 text-slate-400 border border-slate-500/25'
          }`}>
            {incident.status}
          </span>
          <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold font-mono ${
            severity === 'CRITICAL' ? 'bg-red-500/20 text-red-400' :
            severity === 'HIGH' ? 'bg-orange-500/20 text-orange-400' : 'bg-amber-500/20 text-amber-400'
          }`}>
            {severity}
          </span>
        </div>

        <div>
          <h3 className="font-semibold text-slate-200">
            {incident.devices[0]?.device?.hostname || 'Multiple Devices'}
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-xl">{incident.rootCauseDetails}</p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[10px] text-slate-500 font-mono">
          <div className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5" />
            <span>{incident.devices[0]?.device?.location || 'Global NOC'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5" />
            <span>
              Assigned: {incident.assignedEngineer ? `${incident.assignedEngineer.firstName} ${incident.assignedEngineer.lastName}` : 'Unassigned'}
            </span>
          </div>
        </div>
      </div>

      {/* Right Column: SLA Timers & Action button */}
      <div className="flex items-end justify-between md:justify-start md:flex-col gap-4 w-full md:w-auto border-t md:border-t-0 border-slate-800/60 pt-3 md:pt-0">
        {/* SLA Timers grid */}
        <div className="grid grid-cols-2 md:flex md:flex-col gap-2 font-mono text-[10px] text-slate-400 text-left md:text-right">
          <div>
            <span>SLA Acknowledge: </span>
            <span className={`font-bold ml-1 ${
              ackTimeLeft === 'BREACHED' ? 'text-red-500 animate-pulse' :
              ackTimeLeft === 'MET' ? 'text-emerald-400 font-semibold' : 'text-slate-200'
            }`}>{ackTimeLeft}</span>
          </div>
          <div>
            <span>SLA Resolution: </span>
            <span className={`font-bold ml-1 ${
              resTimeLeft === 'BREACHED' ? 'text-red-500 animate-pulse' :
              resTimeLeft === 'MET' ? 'text-emerald-400 font-semibold' : 'text-slate-200'
            }`}>{resTimeLeft}</span>
          </div>
        </div>

        <Link
          to={`/incidents/${incident.id}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-850 hover:bg-slate-800 text-xs font-bold text-cyan-400 rounded-lg border border-slate-750 transition-all ml-auto md:ml-0"
        >
          Incident Room <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
};
