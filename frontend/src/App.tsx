import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { Layout } from './components/Layout';

// Pages
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Devices } from './pages/Devices';
import { DeviceDetails } from './pages/DeviceDetails';
import { Alerts } from './pages/Alerts';
import { Incidents } from './pages/Incidents';
import { IncidentDetails } from './pages/IncidentDetails';
import { Topology } from './pages/Topology';
import { Analytics } from './pages/Analytics';
import { Settings } from './pages/Settings';
import { Users } from './pages/Users';
import { ActivityLogs } from './pages/ActivityLogs';
import { Activity } from 'lucide-react';

const queryClient = new QueryClient();

// Protected Route Wrapper
const ProtectedRoute: React.FC<{ children: React.ReactNode; allowedRoles?: string[] }> = ({ children, allowedRoles }) => {
  const { user, loading, hasRole } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080C14] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Activity className="w-8 h-8 text-cyan-400 animate-spin" />
          <span className="text-slate-400 font-mono text-sm font-semibold">Verifying secure NetPulse credentials...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !hasRole(allowedRoles)) {
    return <Navigate to="/" replace />;
  }

  return <Layout>{children}</Layout>;
};

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <AuthProvider>
          <SocketProvider>
            <Routes>
              {/* Public route */}
              <Route path="/login" element={<Login />} />

              {/* Protected dashboard and core routes */}
              <Route path="/" element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              } />

              <Route path="/devices" element={
                <ProtectedRoute>
                  <Devices />
                </ProtectedRoute>
              } />

              <Route path="/devices/:id" element={
                <ProtectedRoute>
                  <DeviceDetails />
                </ProtectedRoute>
              } />

              <Route path="/alerts" element={
                <ProtectedRoute>
                  <Alerts />
                </ProtectedRoute>
              } />

              <Route path="/incidents" element={
                <ProtectedRoute>
                  <Incidents />
                </ProtectedRoute>
              } />

              <Route path="/incidents/:id" element={
                <ProtectedRoute>
                  <IncidentDetails />
                </ProtectedRoute>
              } />

              <Route path="/topology" element={
                <ProtectedRoute>
                  <Topology />
                </ProtectedRoute>
              } />

              <Route path="/analytics" element={
                <ProtectedRoute>
                  <Analytics />
                </ProtectedRoute>
              } />

              {/* Setting views (NOC, Eng, Admin) */}
              <Route path="/settings" element={
                <ProtectedRoute allowedRoles={['ADMIN', 'ENGINEER', 'NOC_OPERATOR']}>
                  <Settings />
                </ProtectedRoute>
              } />

              {/* Admin specific views */}
              <Route path="/users" element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <Users />
                </ProtectedRoute>
              } />

              <Route path="/logs" element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <ActivityLogs />
                </ProtectedRoute>
              } />

              {/* Redirects */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </SocketProvider>
        </AuthProvider>
      </Router>
    </QueryClientProvider>
  );
}

export default App;
