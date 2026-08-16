import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import {
  Activity, ArrowLeft, Send, CheckCircle, Clock,
  ShieldAlert, User, AlertCircle, MessageSquare, ListCollapse, Settings
} from 'lucide-react';

export const IncidentDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user, hasRole } = useAuth();
  const { socket } = useSocket();

  const [incident, setIncident] = useState<any>(null);
  const [commentText, setCommentText] = useState('');
  const [loading, setLoading] = useState(true);
  const [submittingComment, setSubmittingComment] = useState(false);

  const fetchIncident = async () => {
    try {
      const res = await api.get(`/incidents/${id}`);
      setIncident(res.data);
    } catch (err) {
      console.error('Failed to load incident detail:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIncident();
  }, [id]);

  // Socket updates
  useEffect(() => {
    if (!socket || !id) return;

    const handleIncidentUpdate = (updatedInc: any) => {
      if (updatedInc.id === id) {
        setIncident(updatedInc);
      }
    };

    socket.on('incident:update', handleIncidentUpdate);
    return () => {
      socket.off('incident:update', handleIncidentUpdate);
    };
  }, [socket, id]);

  const handleClaim = async () => {
    try {
      await api.post(`/incidents/${id}/assign`, {});
      // Local state updates via Socket.IO
    } catch (err) {
      console.error('Failed to claim incident:', err);
    }
  };

  const handleStatusChange = async (status: string) => {
    const rootCause = window.prompt('Specify incident root cause details (optional):') || '';
    const resolutionNotes = window.prompt('Provide resolution notes (optional):') || '';
    
    try {
      await api.post(`/incidents/${id}/status`, {
        status,
        rootCause: rootCause || undefined,
        resolutionNotes: resolutionNotes || undefined
      });
    } catch (err) {
      console.error('Failed to update incident status:', err);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;

    setSubmittingComment(true);
    try {
      await api.post(`/incidents/${id}/comment`, { comment: commentText });
      setCommentText('');
    } catch (err) {
      console.error('Failed to post comment:', err);
    } finally {
      setSubmittingComment(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Activity className="w-8 h-8 text-cyan-400 animate-spin" />
          <span className="text-slate-400 font-mono text-xs font-semibold">Accessing Incident Command Room...</span>
        </div>
      </div>
    );
  }

  if (!incident) {
    return (
      <div className="text-center p-8 glass-panel rounded-xl">
        <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
        <h3 className="text-base font-bold text-slate-200">Incident ticket not found.</h3>
        <Link to="/incidents" className="text-xs text-cyan-400 hover:underline mt-2 inline-block">Back to list</Link>
      </div>
    );
  }

  const workflowStates = ['OPEN', 'INVESTIGATING', 'IDENTIFIED', 'FIX_IN_PROGRESS', 'MONITORING', 'RESOLVED', 'CLOSED'];
  const severity = incident.slaPolicy?.severity || 'LOW';

  return (
    <div className="space-y-6">
      {/* Navigation header */}
      <div className="flex flex-wrap items-center gap-4">
        <Link
          to="/incidents"
          className="p-2 bg-slate-800/40 border border-slate-800 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-slate-100">Incident {incident.incidentId} Room</h2>
            <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold font-mono uppercase ${
              incident.status === 'RESOLVED' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' :
              incident.status === 'CLOSED' ? 'bg-slate-500/15 text-slate-400 border border-slate-500/25' :
              'bg-red-500/15 text-red-400 border border-red-500/25'
            }`}>
              {incident.status}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 font-mono">Priority: {severity} • SLA: {incident.slaPolicy?.name}</p>
        </div>

        {/* SLA Compliance Status */}
        <div className="ml-auto flex items-center gap-2">
          {incident.slaBreachAck || incident.slaBreachResolve ? (
            <span className="px-3 py-1 text-xs font-bold bg-red-500/20 text-red-400 border border-red-500/30 rounded-lg font-mono uppercase animate-pulse">
              SLA BREACHED
            </span>
          ) : (
            <span className="px-3 py-1 text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-lg font-mono uppercase">
              SLA COMPLIANT
            </span>
          )}
        </div>
      </div>

      {/* Main Grid: Info columns vs Live Timeline/Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left: Incident profile, RCA, affected nodes */}
        <div className="space-y-6">
          {/* RCA Details */}
          <div className="glass-panel p-6 rounded-xl border border-slate-800">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-400" /> RCA Diagnosis
            </h3>
            
            <div className="space-y-3.5 text-xs">
              <div>
                <span className="text-slate-500 block">Identified Root Cause Device</span>
                {incident.rootCauseDeviceId ? (
                  <Link to={`/devices/${incident.rootCauseDeviceId}`} className="font-semibold text-cyan-400 hover:underline mt-1 block">
                    {incident.devices.find((d: any) => d.deviceId === incident.rootCauseDeviceId)?.device?.hostname || 'Inspect Outage Device'}
                  </Link>
                ) : (
                  <span className="font-semibold text-slate-400 italic mt-1 block">RCA scanning...</span>
                )}
              </div>
              <div>
                <span className="text-slate-500 block">Impacted Services</span>
                <span className="font-semibold text-slate-200 mt-1 block">{incident.impactedServices || 'All services'}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Root Cause Details</span>
                <p className="text-slate-300 font-mono text-[11px] bg-slate-950/60 p-2.5 border border-slate-800/80 rounded-lg mt-1">
                  {incident.rootCauseDetails || 'Root cause investigation under progress.'}
                </p>
              </div>
            </div>
          </div>

          {/* Workflow Transitions */}
          {hasRole(['ADMIN', 'ENGINEER', 'NOC_OPERATOR']) && (
            <div className="glass-panel p-6 rounded-xl border border-slate-800">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                <Settings className="w-4 h-4 text-cyan-400" /> NOC Workflows
              </h3>
              
              <div className="space-y-3">
                {!incident.assignedEngineerId && (
                  <button
                    onClick={handleClaim}
                    className="w-full py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-900 font-bold rounded-lg text-xs"
                  >
                    Claim & Acknowledge Ticket
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    disabled={incident.status === 'RESOLVED'}
                    onClick={() => handleStatusChange('RESOLVED')}
                    className="py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg text-xs disabled:opacity-40"
                  >
                    Set RESOLVED
                  </button>
                  <button
                    disabled={incident.status === 'CLOSED'}
                    onClick={() => handleStatusChange('CLOSED')}
                    className="py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-lg text-xs disabled:opacity-40"
                  >
                    Close Ticket
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-800">
                  <label className="block text-[10px] text-slate-500 mb-1">Advance Status Workflow</label>
                  <select
                    value={incident.status}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs rounded-lg glass-input bg-[#080C14]"
                  >
                    {workflowStates.map(state => <option key={state} value={state}>{state}</option>)}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Affected Nodes & Links */}
          <div className="glass-panel p-6 rounded-xl border border-slate-800">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Affected Devices List</h3>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {incident.devices.map((d: any) => (
                <div key={d.device.id} className="p-2.5 bg-slate-950/40 border border-slate-800 rounded-lg flex justify-between items-center text-xs">
                  <div>
                    <Link to={`/devices/${d.device.id}`} className="font-semibold text-slate-200 hover:text-cyan-400 hover:underline">
                      {d.device.hostname}
                    </Link>
                    <span className="text-[10px] text-slate-500 block font-mono">{d.device.ipAddress}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[8px] font-bold font-mono uppercase ${
                    d.device.status === 'DOWN' ? 'bg-red-500/15 text-red-400 border border-red-500/25 animate-pulse' :
                    d.device.status === 'WARNING' ? 'bg-amber-500/15 text-amber-400 border border-amber-500/25' : 'bg-emerald-500/15 text-emerald-400'
                  }`}>
                    {d.device.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Live Chat Comments & Auditing Timeline */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Engineering Discussion chat room */}
          <div className="glass-panel p-6 rounded-xl border border-slate-800 flex flex-col h-[400px]">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-2">
              <MessageSquare className="w-4.5 h-4.5 text-cyan-400" /> Engineering Discussion
            </h3>
            
            {/* Scrollable messages area */}
            <div className="flex-1 overflow-y-auto space-y-3.5 pr-2 mb-4">
              {incident.comments.length === 0 ? (
                <div className="text-center py-12 text-slate-500 text-xs">No entries. Post comments to log diagnostic findings.</div>
              ) : (
                incident.comments.map((comm: any) => {
                  const isCurrentUser = comm.userId === user?.id;
                  return (
                    <div key={comm.id} className={`flex flex-col ${isCurrentUser ? 'items-end' : 'items-start'}`}>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono mb-1">
                        <span className="font-bold text-slate-400">{comm.user.firstName} {comm.user.lastName}</span>
                        <span>• {comm.user.role}</span>
                        <span>• {new Date(comm.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <div className={`p-3 rounded-xl text-xs max-w-md ${
                        isCurrentUser ? 'bg-cyan-500 text-slate-900 font-medium' : 'bg-slate-800 text-slate-200'
                      }`}>
                        {comm.comment}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Message input */}
            <form onSubmit={handlePostComment} className="flex gap-2">
              <input
                type="text"
                required
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                disabled={submittingComment}
                placeholder="Post diagnostics, log outputs, or resolution steps..."
                className="flex-1 px-4 py-2 text-xs rounded-xl glass-input"
              />
              <button
                type="submit"
                disabled={submittingComment}
                className="px-4 py-2 bg-cyan-500 text-slate-900 rounded-xl hover:bg-cyan-400 font-bold flex items-center justify-center shrink-0 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Auditing timeline */}
          <div className="glass-panel p-6 rounded-xl border border-slate-800">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-2">
              <ListCollapse className="w-4.5 h-4.5 text-slate-400" /> Auditable Operations Timeline
            </h3>

            <div className="relative border-l border-slate-800 ml-3 space-y-6">
              {incident.timeline.map((event: any) => {
                let colorClass = 'bg-slate-800 text-slate-400';
                if (event.actionType === 'CREATION') colorClass = 'bg-red-500/10 text-red-400 border border-red-500/20';
                else if (event.actionType === 'ASSIGNMENT') colorClass = 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20';
                else if (event.actionType === 'RECOVERY') colorClass = 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
                else if (event.actionType === 'RESOLVED') colorClass = 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
                else if (event.actionType === 'SLA_BREACH') colorClass = 'bg-red-500/20 text-red-500 border border-red-500/40 animate-pulse';

                return (
                  <div key={event.id} className="relative pl-6">
                    {/* Circle icon placement */}
                    <span className={`absolute -left-3 top-0.5 rounded-full p-1.5 flex items-center justify-center text-[10px] w-6.5 h-6.5 ${colorClass}`}>
                      {event.actionType === 'CREATION' && <AlertCircle className="w-3.5 h-3.5" />}
                      {event.actionType === 'ASSIGNMENT' && <User className="w-3.5 h-3.5" />}
                      {event.actionType === 'RECOVERY' && <CheckCircle className="w-3.5 h-3.5" />}
                      {event.actionType === 'RESOLVED' && <CheckCircle className="w-3.5 h-3.5" />}
                      {event.actionType === 'SLA_BREACH' && <Clock className="w-3.5 h-3.5" />}
                      {event.actionType === 'STATUS_CHANGE' && <Clock className="w-3.5 h-3.5" />}
                      {event.actionType === 'COMMENT' && <MessageSquare className="w-3.5 h-3.5" />}
                    </span>

                    <div className="text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-200">{event.description}</span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {new Date(event.timestamp).toLocaleString()}
                        </span>
                      </div>
                      {event.user && (
                        <p className="text-[10px] text-slate-500 font-mono mt-0.5">Logged by operator: {event.user.firstName} {event.user.lastName}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
