import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import {
  LayoutDashboard,
  Cpu,
  Bell,
  AlertTriangle,
  Network,
  BarChart3,
  Settings,
  Users,
  History,
  LogOut,
  User as UserIcon,
  Activity,
  Menu,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const { user, logout, hasRole } = useAuth();
  const { connected, socket } = useSocket();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  
  // Notification States
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  useEffect(() => {
    if (!socket) return;

    // Listen for global notification events
    const handleNotification = (notif: any) => {
      setNotifications(prev => [notif, ...prev].slice(0, 10)); // Limit to recent 10
    };

    socket.on('notification:global', handleNotification);
    socket.on('alert:update', (alert: any) => {
      if (alert.status === 'ACTIVE') {
        handleNotification({
          id: alert.id,
          title: `Active Alert: ${alert.severity}`,
          message: `${alert.device?.hostname || 'Device'} is reporting ${alert.description}`,
          type: 'CRITICAL_ALERT',
          createdAt: new Date().toISOString()
        });
      }
    });

    return () => {
      socket.off('notification:global', handleNotification);
      socket.off('alert:update');
    };
  }, [socket]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { name: 'NOC Dashboard', path: '/', icon: LayoutDashboard, roles: ['ADMIN', 'ENGINEER', 'NOC_OPERATOR', 'VIEWER'] },
    { name: 'Devices Inventory', path: '/devices', icon: Cpu, roles: ['ADMIN', 'ENGINEER', 'NOC_OPERATOR', 'VIEWER'] },
    { name: 'Alert Console', path: '/alerts', icon: AlertTriangle, roles: ['ADMIN', 'ENGINEER', 'NOC_OPERATOR', 'VIEWER'] },
    { name: 'Incident Room', path: '/incidents', icon: Activity, roles: ['ADMIN', 'ENGINEER', 'NOC_OPERATOR', 'VIEWER'] },
    { name: 'Topology Map', path: '/topology', icon: Network, roles: ['ADMIN', 'ENGINEER', 'NOC_OPERATOR', 'VIEWER'] },
    { name: 'Analytics & KPIs', path: '/analytics', icon: BarChart3, roles: ['ADMIN', 'ENGINEER', 'NOC_OPERATOR', 'VIEWER'] },
    { name: 'SLA & Maintenance', path: '/settings', icon: Settings, roles: ['ADMIN', 'ENGINEER', 'NOC_OPERATOR'] },
    { name: 'User Management', path: '/users', icon: Users, roles: ['ADMIN'] },
    { name: 'Activity Log', path: '/logs', icon: History, roles: ['ADMIN'] },
  ];

  const unreadCount = notifications.length;

  return (
    <div className="flex h-screen bg-[#080C14] text-slate-100 font-sans overflow-hidden">
      {/* Sidebar navigation */}
      <div
        className={`${
          sidebarOpen ? 'w-64' : 'w-20'
        } shrink-0 bg-[#0F1626] border-r border-slate-800 flex flex-col justify-between transition-all duration-300 relative`}
      >
        <div>
          {/* Logo */}
          <div className="flex items-center gap-3 px-6 py-5 border-b border-slate-800">
            <div className="p-2 bg-cyan-500/10 rounded-lg text-cyan-400">
              <Network className="w-6 h-6 animate-pulse" />
            </div>
            {sidebarOpen && (
              <span className="font-bold text-lg tracking-wider bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
                NETPULSE
              </span>
            )}
          </div>

          {/* Nav List */}
          <nav className="mt-6 px-3 space-y-1">
            {navItems.map((item) => {
              if (!hasRole(item.roles)) return null;
              const isActive = location.pathname === item.path;
              const Icon = item.icon;

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-4 px-3 py-3 rounded-lg text-sm font-medium transition-all group ${
                    isActive
                      ? 'bg-cyan-500/10 text-cyan-400 border-l-2 border-cyan-500'
                      : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                  }`}
                >
                  <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-cyan-400' : 'text-slate-400 group-hover:text-slate-200'}`} />
                  {sidebarOpen && <span>{item.name}</span>}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* User profile logout bar */}
        <div className="p-3 border-t border-slate-800">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-4 px-3 py-3 rounded-lg text-sm font-medium text-red-400 hover:bg-red-500/5 hover:text-red-300 transition-all"
          >
            <LogOut className="w-5 h-5 shrink-0" />
            {sidebarOpen && <span>Sign Out</span>}
          </button>
        </div>

        {/* Toggle Collapse */}
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="absolute -right-3 top-16 bg-slate-800 border border-slate-700 rounded-full p-1 text-slate-400 hover:text-slate-200"
        >
          {sidebarOpen ? <X className="w-3 h-3" /> : <Menu className="w-3 h-3" />}
        </button>
      </div>

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className="h-16 border-b border-slate-800 bg-[#0F1626]/80 backdrop-blur-md flex items-center justify-between px-8 z-30">
          <div className="flex items-center gap-4">
            <h1 className="font-semibold text-lg tracking-tight">
              {navItems.find((item) => item.path === location.pathname)?.name || 'NetPulse Enterprise'}
            </h1>

            {/* Socket Status indicator */}
            <div className="flex items-center gap-2 px-3 py-1 rounded-full text-xs glass-panel bg-slate-900">
              <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-500 glow-emerald' : 'bg-red-500'}`} />
              <span className="text-slate-400 font-mono">{connected ? 'WS CONNECTED' : 'WS OFFLINE'}</span>
            </div>
          </div>

          <div className="flex items-center gap-6">
            {/* Notification drop */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowNotifications(!showNotifications);
                  setShowProfile(false);
                }}
                className="relative p-2 bg-slate-800/40 border border-slate-800 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-slate-100 transition-all"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-red-500 text-white font-semibold text-[10px] w-4 h-4 rounded-full flex items-center justify-center animate-bounce">
                    {unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {showNotifications && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="absolute right-0 mt-3 w-80 glass-panel bg-slate-900 border border-slate-800 rounded-lg shadow-2xl overflow-hidden z-50"
                  >
                    <div className="px-4 py-3 border-b border-slate-800 bg-slate-950 flex justify-between items-center">
                      <span className="font-semibold text-xs text-slate-300">Live Notifications Center</span>
                      {unreadCount > 0 && (
                        <button
                          onClick={() => setNotifications([])}
                          className="text-[10px] text-cyan-400 hover:underline"
                        >
                          Clear all
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-800">
                      {notifications.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-500">No recent alerts. NOC quiet.</div>
                      ) : (
                        notifications.map((n, i) => (
                          <div key={i} className="p-3 hover:bg-slate-800/20">
                            <div className="flex items-start gap-2">
                              <span className="w-1.5 h-1.5 mt-1.5 rounded-full bg-cyan-400" />
                              <div className="text-xs">
                                <p className="font-semibold text-slate-200">{n.title}</p>
                                <p className="text-slate-400 mt-0.5">{n.message}</p>
                                <span className="text-[10px] text-slate-500 font-mono mt-1 block">
                                  {new Date(n.createdAt).toLocaleTimeString()}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowProfile(!showProfile);
                  setShowNotifications(false);
                }}
                className="flex items-center gap-3 p-1.5 hover:bg-slate-800/40 rounded-lg transition-all"
              >
                <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center font-bold text-sm">
                  {user?.firstName[0]}
                  {user?.lastName[0]}
                </div>
                <div className="hidden md:block text-left text-xs">
                  <p className="font-semibold text-slate-200">
                    {user?.firstName} {user?.lastName}
                  </p>
                  <p className="text-[10px] font-mono text-cyan-400">{user?.role}</p>
                </div>
              </button>

              <AnimatePresence>
                {showProfile && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="absolute right-0 mt-3 w-48 glass-panel bg-slate-900 border border-slate-800 rounded-lg shadow-2xl z-50 p-2"
                  >
                    <div className="px-3 py-2 border-b border-slate-800 mb-1">
                      <p className="text-xs font-semibold text-slate-300">Signed in as</p>
                      <p className="text-[11px] font-mono text-slate-400 truncate">{user?.email}</p>
                    </div>
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-500/5 hover:text-red-300 rounded-lg transition-all"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Content Viewport */}
        <main className="flex-1 overflow-y-auto px-8 py-8 relative">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="h-full"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
};
