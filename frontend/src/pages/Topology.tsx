import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';
import {
  Network, CheckCircle, AlertCircle, Wrench, ShieldAlert,
  Server, ArrowUpRight, Cpu, Clock, Link2, MapPin
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const Topology: React.FC = () => {
  const { socket } = useSocket();

  const [nodes, setNodes] = useState<any[]>([]);
  const [links, setLinks] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Active View (WAN or Site LAN)
  const [activeSiteId, setActiveSiteId] = useState<string>('WAN');
  const [selectedNode, setSelectedNode] = useState<any>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  const fetchTopology = async () => {
    try {
      const res = await api.get('/topology');
      setNodes(res.data.nodes);
      setLinks(res.data.links);
      setSites(res.data.sites);
    } catch (err) {
      console.error('Failed to load topology database:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTopology();
  }, []);

  // Listen for live node state updates
  useEffect(() => {
    if (!socket) return;

    const handleDeviceUpdate = (updatedDev: any) => {
      setNodes(prev => prev.map(n => n.id === updatedDev.id ? { ...n, status: updatedDev.status } : n));
      // If selected node changes status
      setSelectedNode((prev: any) => {
        if (prev && prev.id === updatedDev.id) {
          return { ...prev, status: updatedDev.status };
        }
        return prev;
      });
    };

    socket.on('device:update', handleDeviceUpdate);
    return () => {
      socket.off('device:update', handleDeviceUpdate);
    };
  }, [socket]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Network className="w-8 h-8 text-cyan-400 animate-spin" />
          <span className="text-slate-400 font-mono text-xs">Querying logical network graph...</span>
        </div>
      </div>
    );
  }

  // Filter nodes and links based on selected view
  let viewNodes: any[] = [];
  let viewLinks: any[] = [];

  if (activeSiteId === 'WAN') {
    // WAN View: Nodes represent sites (hubs) and links represent site-to-site WAN interfaces
    const hqSite = sites.find(s => s.name.includes('HQ'));
    
    // Add sites as virtual nodes
    viewNodes = sites.map((s, idx) => ({
      id: s.id,
      label: s.name,
      type: 'SITE',
      location: s.location,
      status: getSiteStatus(s.id),
      // Fixed X/Y for layout representation
      x: idx === 0 ? 250 : idx === 1 ? 100 : idx === 2 ? 100 : idx === 3 ? 400 : 400,
      y: idx === 0 ? 200 : idx === 1 ? 90 : idx === 2 ? 310 : idx === 3 ? 90 : 310
    }));

    // Find links between HQ core and branch edge routers
    if (hqSite) {
      const hqDevices = nodes.filter(n => n.siteId === hqSite.id);
      const hqCore = hqDevices.find(d => d.type === 'ROUTER');
      
      if (hqCore) {
        viewLinks = links
          .filter(l => l.source === hqCore.id || l.target === hqCore.id)
          .map(l => {
            const remoteDevId = l.source === hqCore.id ? l.target : l.source;
            const remoteDev = nodes.find(n => n.id === remoteDevId);
            const remoteSiteId = remoteDev?.siteId || '';
            
            return {
              id: l.id,
              source: hqSite.id,
              target: remoteSiteId,
              sourceInterface: l.sourceInterface,
              targetInterface: l.targetInterface,
              bandwidth: l.bandwidth,
              utilization: l.utilization,
              type: 'WAN'
            };
          });
      }
    }
  } else {
    // LAN View: filter devices inside the selected site
    const siteDevices = nodes.filter(n => n.siteId === activeSiteId);
    
    // Position devices in a structured vertical hierarchy tree
    const gatewayNodes = siteDevices.filter(d => d.type === 'FIREWALL');
    const routerNodes = siteDevices.filter(d => d.type === 'ROUTER');
    const switchNodes = siteDevices.filter(d => d.type === 'SWITCH');
    const serverNodes = siteDevices.filter(d => d.type === 'SERVER');

    const assignCoordinates = (arr: any[], yPos: number, xStart: number, xEnd: number) => {
      const count = arr.length;
      return arr.map((item, idx) => {
        const xPos = count === 1 ? (xStart + xEnd) / 2 : xStart + (idx * (xEnd - xStart)) / (count - 1);
        return {
          ...item,
          x: xPos,
          y: yPos
        };
      });
    };

    const gNodes = assignCoordinates(gatewayNodes, 60, 100, 500);
    const rNodes = assignCoordinates(routerNodes, 140, 100, 500);
    const swNodes = assignCoordinates(switchNodes, 240, 50, 550);
    const sNodes = assignCoordinates(serverNodes, 350, 40, 560);

    viewNodes = [...gNodes, ...rNodes, ...swNodes, ...sNodes];

    // Filter connections where both source and target exist inside this LAN layout
    const nodeIds = new Set(viewNodes.map(n => n.id));
    viewLinks = links.filter(l => nodeIds.has(l.source) && nodeIds.has(l.target));
  }

  // Get status color helper
  function getSiteStatus(siteId: string) {
    const siteDevices = nodes.filter(n => n.siteId === siteId);
    if (siteDevices.some(d => d.status === 'DOWN')) return 'DOWN';
    if (siteDevices.some(d => d.status === 'WARNING')) return 'WARNING';
    return 'HEALTHY';
  }

  const handleNodeClick = (node: any) => {
    if (node.type === 'SITE') {
      setActiveSiteId(node.id);
      setSelectedNode(null);
    } else {
      // Find full device context
      const fullDev = nodes.find(n => n.id === node.id);
      setSelectedNode(fullDev);
    }
  };

  return (
    <div className="space-y-6 flex flex-col h-full">
      {/* Header Selector Tabs */}
      <div className="flex flex-wrap justify-between items-center bg-slate-900/40 border border-slate-800 rounded-xl p-4 glass-panel shrink-0">
        <div>
          <h2 className="text-sm font-semibold text-slate-200">Interactive Network Map</h2>
          <p className="text-xs text-slate-400 mt-1">Select logical view to verify interfaces, WAN trunks, and redundant paths</p>
        </div>

        {/* Tab Selector */}
        <div className="flex gap-2 mt-3 md:mt-0 bg-[#080C14] border border-slate-800 p-1 rounded-lg">
          <button
            onClick={() => { setActiveSiteId('WAN'); setSelectedNode(null); }}
            className={`px-3 py-1 text-xs rounded-md font-semibold transition-all ${
              activeSiteId === 'WAN' ? 'bg-cyan-500 text-slate-900' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Global WAN Map
          </button>
          {sites.map(s => (
            <button
              key={s.id}
              onClick={() => { setActiveSiteId(s.id); setSelectedNode(null); }}
              className={`px-3 py-1 text-xs rounded-md font-semibold transition-all ${
                activeSiteId === s.id ? 'bg-cyan-500 text-slate-900' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 flex-1 min-h-0">
        
        {/* Left Side: Topology Graph Window */}
        <div className="lg:col-span-3 glass-panel rounded-xl border border-slate-800 relative bg-slate-950/40 min-h-[450px] overflow-hidden flex flex-col">
          
          {/* Legend */}
          <div className="absolute top-4 left-4 z-20 flex gap-4 text-[10px] bg-slate-900/90 border border-slate-800 p-2.5 rounded-lg font-mono text-slate-400">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 glow-emerald" />
              <span>Healthy Link</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span>Warning (Load)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span>Down / Outage</span>
            </div>
          </div>

          {activeSiteId !== 'WAN' && (
            <button
              onClick={() => setActiveSiteId('WAN')}
              className="absolute top-4 right-4 z-20 px-2 py-1 bg-slate-800 border border-slate-700 hover:bg-slate-700 text-[10px] font-bold text-cyan-400 rounded-md transition-all"
            >
              ← Back to WAN view
            </button>
          )}

          {/* SVG Overlay behind absolute Nodes */}
          <div ref={containerRef} className="flex-1 w-full h-full relative cursor-grab active:cursor-grabbing overflow-auto">
            
            {/* SVG Layer for Links */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ minWidth: 600, minHeight: 400 }}>
              <defs>
                <marker id="arrow" viewBox="0 0 10 10" refX="24" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#1E293B" />
                </marker>
              </defs>

              {viewLinks.map((link) => {
                const srcNode = viewNodes.find(n => n.id === link.source);
                const tgtNode = viewNodes.find(n => n.id === link.target);
                
                if (!srcNode || !tgtNode) return null;

                // Color based on source/target health or link parameters
                let strokeColor = '#10B981'; // Green (default)
                let strokeDash = undefined;

                if (srcNode.status === 'DOWN' || tgtNode.status === 'DOWN') {
                  strokeColor = '#EF4444'; // Red
                } else if (srcNode.status === 'WARNING' || tgtNode.status === 'WARNING' || (link.utilization / link.bandwidth) > 0.8) {
                  strokeColor = '#F59E0B'; // Amber
                }

                if (link.type === 'REDUNDANT') {
                  strokeDash = '5,5'; // Dashed line for backup lines
                }

                const midX = (srcNode.x + tgtNode.x) / 2;
                const midY = (srcNode.y + tgtNode.y) / 2;

                return (
                  <g key={link.id}>
                    {/* Connection Line */}
                    <line
                      x1={srcNode.x}
                      y1={srcNode.y}
                      x2={tgtNode.x}
                      y2={tgtNode.y}
                      stroke={strokeColor}
                      strokeWidth={link.type === 'WAN' ? 3 : 2}
                      strokeDasharray={strokeDash}
                      opacity={0.8}
                    />

                    {/* Bandwidth label overlay */}
                    <text
                      x={midX}
                      y={midY - 5}
                      fill="#64748B"
                      fontSize={8}
                      textAnchor="middle"
                      className="font-mono bg-slate-900"
                    >
                      {link.bandwidth >= 1000000000 
                        ? `${link.bandwidth / 1000000000}G` 
                        : `${link.bandwidth / 1000000}M`}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Absolute positioning nodes layer */}
            <div className="absolute inset-0 w-full h-full" style={{ minWidth: 600, minHeight: 400 }}>
              {viewNodes.map((node) => {
                let statusColor = 'border-emerald-500 bg-emerald-500/10 text-emerald-400';
                if (node.status === 'DOWN') statusColor = 'border-red-500 bg-red-500/10 text-red-400 glow-red animate-pulse';
                else if (node.status === 'WARNING') statusColor = 'border-amber-500 bg-amber-500/10 text-amber-400';
                else if (node.status === 'MAINTENANCE') statusColor = 'border-slate-500 bg-slate-500/10 text-slate-400';

                const isSite = node.type === 'SITE';

                return (
                  <button
                    key={node.id}
                    onClick={() => handleNodeClick(node)}
                    style={{ left: node.x, top: node.y }}
                    className={`absolute transform -translate-x-1/2 -translate-y-1/2 p-2.5 rounded-xl border flex flex-col items-center gap-1 hover:scale-105 active:scale-95 transition-all z-10 glass-panel ${statusColor} ${
                      isSite ? 'w-24 h-20 justify-center' : 'w-18 h-18 justify-center'
                    }`}
                  >
                    {isSite ? (
                      <MapPin className="w-5 h-5" />
                    ) : (
                      <Server className="w-4 h-4" />
                    )}
                    <span className="text-[9px] font-bold tracking-tight text-slate-200 mt-1 block truncate max-w-full">
                      {node.label}
                    </span>
                    {isSite && (
                      <span className="text-[7px] text-slate-400 font-mono tracking-wide uppercase">
                        Dive LAN →
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

          </div>
        </div>

        {/* Right Side: Selected Node Details panel */}
        <div className="glass-panel p-6 rounded-xl border border-slate-800 flex flex-col justify-between">
          {selectedNode ? (
            <div className="space-y-6">
              <div>
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Topology Probe</h3>
                <h4 className="font-bold text-slate-100 text-sm">{selectedNode.hostname}</h4>
                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9px] font-bold font-mono uppercase mt-2 ${
                  selectedNode.status === 'HEALTHY' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' :
                  selectedNode.status === 'WARNING' ? 'bg-amber-500/15 text-amber-400 border border-amber-500/25' :
                  selectedNode.status === 'DOWN' ? 'bg-red-500/15 text-red-400 border border-red-500/25 animate-pulse' :
                  'bg-slate-500/15 text-slate-400 border border-slate-500/25'
                }`}>
                  {selectedNode.status}
                </span>
              </div>

              <div className="space-y-3.5 text-xs text-slate-300">
                <div className="flex justify-between border-b border-slate-850 pb-1.5">
                  <span className="text-slate-500">IP Target</span>
                  <span className="font-mono font-semibold">{selectedNode.ipAddress}</span>
                </div>
                <div className="flex justify-between border-b border-slate-850 pb-1.5">
                  <span className="text-slate-500">Device Type</span>
                  <span className="font-semibold">{selectedNode.deviceType}</span>
                </div>
                <div className="flex justify-between border-b border-slate-850 pb-1.5">
                  <span className="text-slate-500">Branch Site</span>
                  <span className="font-semibold">{selectedNode.siteName}</span>
                </div>
                <div className="flex justify-between border-b border-slate-850 pb-1.5">
                  <span className="text-slate-500">Uptime</span>
                  <span className="font-mono font-semibold">{selectedNode.uptime?.toFixed(1) || 99.8}%</span>
                </div>
              </div>

              {/* Polling diagnostic details */}
              <div className="bg-slate-950/40 border border-slate-800 p-3 rounded-lg text-[10px] space-y-1.5 font-mono text-slate-400">
                <p className="font-bold text-slate-300 border-b border-slate-850 pb-1 uppercase tracking-wide mb-1 text-[8px]">Polling Checks</p>
                <p>ICMP Ping: {selectedNode.pingEnabled ? 'ENABLED' : 'DISABLED'}</p>
                <p>Port Probe: {selectedNode.tcpPortChecks ? `PORTS: [${selectedNode.tcpPortChecks}]` : 'NONE'}</p>
                {selectedNode.httpUrlCheck && <p className="truncate">HTTP URL: {selectedNode.httpUrlCheck}</p>}
                {selectedNode.dnsCheckHost && <p>DNS Check: {selectedNode.dnsCheckHost}</p>}
              </div>

              <Link
                to={`/devices/${selectedNode.id}`}
                className="w-full flex items-center justify-center gap-2 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-bold rounded-lg text-xs transition-all shadow-[0_4px_15px_rgba(6,182,212,0.15)]"
              >
                Launch Device Profile <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-center items-center text-center text-slate-500 space-y-3">
              <Network className="w-10 h-10 text-slate-600" />
              <div>
                <p className="text-xs font-semibold text-slate-400">No device selected</p>
                <p className="text-[10px] text-slate-500 mt-1">
                  {activeSiteId === 'WAN' 
                    ? 'Click on any WAN Site Node to enter its local LAN network topology overlay.' 
                    : 'Click on any individual Device Node in the LAN layout tree to inspect details.'}
                </p>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
