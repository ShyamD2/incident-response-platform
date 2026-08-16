import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Users as UsersIcon, Shield, KeyRound, UserCheck, ShieldAlert } from 'lucide-react';

export const Users: React.FC = () => {
  const { user: currentUser } = useAuth();
  
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchUsers = async () => {
    try {
      const res = await api.get('/users');
      setUsers(res.data);
    } catch (err) {
      console.error('Failed to load users list:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleRoleChange = async (userId: string, newRole: string) => {
    setError('');
    try {
      await api.put(`/users/${userId}/role`, { role: newRole });
      fetchUsers();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update user role.');
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <UsersIcon className="w-8 h-8 text-cyan-400 animate-spin" />
          <span className="text-slate-400 font-mono text-xs">Retrieving staff directories...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-100">NOC/SOC Operators & RBAC Settings</h2>
        <p className="text-xs text-slate-500 mt-1">Review team members, manage active sessions, and configure role-based access control permissions</p>
      </div>

      {error && (
        <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Users Inventory Table */}
      <div className="glass-panel rounded-xl overflow-hidden border border-slate-800">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-900/60 border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider">
              <th className="px-6 py-3.5">User Profile</th>
              <th className="px-6 py-3.5">Email Identity</th>
              <th className="px-6 py-3.5">Account Created</th>
              <th className="px-6 py-3.5">Current Role</th>
              <th className="px-6 py-3.5 text-right">Update Permissions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-850">
            {users.map((u) => {
              const isSelf = u.id === currentUser?.id;
              
              return (
                <tr key={u.id} className="hover:bg-slate-850/20 transition-colors">
                  <td className="px-6 py-4 font-semibold text-slate-200">
                    {u.firstName} {u.lastName} {isSelf && <span className="text-cyan-400 text-[10px] ml-1 font-mono">(You)</span>}
                  </td>
                  <td className="px-6 py-4 font-mono text-slate-400">{u.email}</td>
                  <td className="px-6 py-4 text-slate-400">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[9px] font-bold font-mono uppercase ${
                      u.role === 'ADMIN' ? 'bg-red-500/10 text-red-400 border border-red-500/20' :
                      u.role === 'ENGINEER' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' :
                      u.role === 'NOC_OPERATOR' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                      'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}>
                      {u.role === 'ADMIN' && <Shield className="w-2.5 h-2.5" />}
                      {u.role === 'ENGINEER' && <KeyRound className="w-2.5 h-2.5" />}
                      {u.role === 'NOC_OPERATOR' && <UserCheck className="w-2.5 h-2.5" />}
                      {u.role === 'VIEWER' && <ShieldAlert className="w-2.5 h-2.5" />}
                      {u.role}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <select
                      disabled={isSelf}
                      value={u.role}
                      onChange={(e) => handleRoleChange(u.id, e.target.value)}
                      className="px-2 py-1 text-xs rounded-lg glass-input bg-[#080C14] disabled:opacity-40"
                    >
                      <option value="ADMIN">ADMIN</option>
                      <option value="ENGINEER">ENGINEER</option>
                      <option value="NOC_OPERATOR">NOC OPERATOR</option>
                      <option value="VIEWER">VIEWER</option>
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
