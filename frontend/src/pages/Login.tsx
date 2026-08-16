import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Network, Shield, ArrowRight, UserCheck, KeyRound } from 'lucide-react';
import { motion } from 'framer-motion';

export const Login: React.FC = () => {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      if (isLogin) {
        await login(email, password);
        navigate('/');
      } else {
        await register(email, password, firstName, lastName);
        setSuccess('Account registered successfully! Logging you in...');
        setTimeout(() => navigate('/'), 1000);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Authentication failed. Please verify fields.');
    } finally {
      setLoading(false);
    }
  };

  const fillCredentials = (type: string) => {
    if (type === 'admin') {
      setEmail('admin@netpulse.com');
      setPassword('password123');
    } else if (type === 'eng') {
      setEmail('engineer1@netpulse.com');
      setPassword('password123');
    } else if (type === 'noc') {
      setEmail('noc@netpulse.com');
      setPassword('password123');
    } else if (type === 'viewer') {
      setEmail('viewer@netpulse.com');
      setPassword('password123');
    }
  };

  return (
    <div className="min-h-screen bg-[#080C14] flex flex-col justify-center items-center p-6 relative overflow-hidden">
      {/* Background cyber grid and glows */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] z-0" />
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-cyan-500/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-blue-500/10 rounded-full blur-[120px] pointer-events-none" />

      {/* Brand Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="flex items-center gap-3 mb-8 z-10"
      >
        <div className="p-3 bg-cyan-500/10 rounded-xl text-cyan-400 border border-cyan-500/20 shadow-[0_0_15px_rgba(6,182,212,0.15)]">
          <Network className="w-8 h-8" />
        </div>
        <div>
          <h2 className="font-extrabold text-2xl tracking-wider text-slate-100">
            NETPULSE
          </h2>
          <p className="text-[10px] font-mono text-cyan-400 tracking-widest uppercase">
            Incident Response Platform
          </p>
        </div>
      </motion.div>

      {/* Main glass card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="w-full max-w-md glass-panel bg-slate-900/60 p-8 rounded-2xl shadow-2xl border border-slate-800 z-10"
      >
        {/* Tab Selection */}
        <div className="flex gap-4 mb-6 border-b border-slate-800 pb-3">
          <button
            onClick={() => { setIsLogin(true); setError(''); }}
            className={`font-semibold text-sm pb-1.5 transition-all ${
              isLogin ? 'text-cyan-400 border-b-2 border-cyan-500' : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            Sign In
          </button>
          <button
            onClick={() => { setIsLogin(false); setError(''); }}
            className={`font-semibold text-sm pb-1.5 transition-all ${
              !isLogin ? 'text-cyan-400 border-b-2 border-cyan-500' : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-xs font-semibold">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg text-xs font-semibold">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">First Name</label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input focus:border-cyan-500 focus:outline-none"
                  placeholder="John"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Last Name</label>
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input focus:border-cyan-500 focus:outline-none"
                  placeholder="Doe"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">Work Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg glass-input focus:border-cyan-500 focus:outline-none"
              placeholder="name@netpulse.com"
            />
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-[11px] font-semibold text-slate-400">Password</label>
              {isLogin && (
                <button
                  type="button"
                  onClick={() => alert('Simulated Password Recovery: In a real network setting, an SMTP confirmation link would be dispatched. For evaluation, use default pre-seeded credentials below.')}
                  className="text-[10px] text-slate-500 hover:text-cyan-400 hover:underline"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg glass-input focus:border-cyan-500 focus:outline-none"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 mt-6 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-900 font-bold rounded-lg text-sm transition-all shadow-[0_4px_15px_rgba(6,182,212,0.2)] disabled:opacity-50"
          >
            {loading ? 'Processing Session...' : isLogin ? 'Access NOC Console' : 'Register Operator'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Demo Fast Login Shortcuts */}
        {isLogin && (
          <div className="mt-8 border-t border-slate-800 pt-6">
            <span className="block text-[10px] font-mono text-slate-500 uppercase tracking-wider mb-3">
              Fast NOC Operator Profiles (Demo Bypass)
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillCredentials('admin')}
                className="flex items-center gap-2 px-3 py-2 bg-slate-800/40 border border-slate-800 rounded-lg hover:bg-slate-800 hover:border-slate-700 text-[10px] text-slate-300 font-medium text-left transition-all"
              >
                <Shield className="w-3.5 h-3.5 text-red-400" />
                <div>
                  <p className="font-semibold text-slate-200">Sarah Connor</p>
                  <p className="text-[8px] text-slate-400">ADMIN</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => fillCredentials('eng')}
                className="flex items-center gap-2 px-3 py-2 bg-slate-800/40 border border-slate-800 rounded-lg hover:bg-slate-800 hover:border-slate-700 text-[10px] text-slate-300 font-medium text-left transition-all"
              >
                <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                <div>
                  <p className="font-semibold text-slate-200">John Doe</p>
                  <p className="text-[8px] text-slate-400">ENGINEER</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => fillCredentials('noc')}
                className="flex items-center gap-2 px-3 py-2 bg-slate-800/40 border border-slate-800 rounded-lg hover:bg-slate-800 hover:border-slate-700 text-[10px] text-slate-300 font-medium text-left transition-all"
              >
                <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                <div>
                  <p className="font-semibold text-slate-200">Marcus Wright</p>
                  <p className="text-[8px] text-slate-400">OPERATOR</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => fillCredentials('viewer')}
                className="flex items-center gap-2 px-3 py-2 bg-slate-800/40 border border-slate-800 rounded-lg hover:bg-slate-800 hover:border-slate-700 text-[10px] text-slate-300 font-medium text-left transition-all"
              >
                <Shield className="w-3.5 h-3.5 text-slate-400" />
                <div>
                  <p className="font-semibold text-slate-200">Kyle Reese</p>
                  <p className="text-[8px] text-slate-400">VIEWER</p>
                </div>
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
