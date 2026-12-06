import React, { useState } from 'react';
import { ChefHat, ShieldCheck, UserCheck, Lock, Mail, ArrowRight, Sparkles } from 'lucide-react';
import { authService, PRESET_STAFF } from '../../services/authService';
import { UserProfile } from '../../types';

interface LoginViewProps {
  onLoginSuccess: (user: UserProfile) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [selectedRole, setSelectedRole] = useState<'manager' | 'head_chef'>('manager');
  const [identifier, setIdentifier] = useState('manager@osiyocatering.uz');
  const [password, setPassword] = useState('manager2026');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRoleSelect = (role: 'manager' | 'head_chef') => {
    setSelectedRole(role);
    setErrorMsg(null);
    if (role === 'manager') {
      setIdentifier('manager@osiyocatering.uz');
      setPassword('manager2026');
    } else {
      setIdentifier('oshpaz@osiyocatering.uz');
      setPassword('oshpaz2026');
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await authService.loginWithCredentials(identifier, password);
      if (res.success && res.user) {
        onLoginSuccess(res.user);
      } else {
        setErrorMsg(res.error || 'Kirishda xatolik yuz berdi');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Tizim xatoligi');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (role: 'manager' | 'head_chef') => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const user = await authService.loginAsRole(role);
      onLoginSuccess(user);
    } catch (err: any) {
      setErrorMsg(err.message || 'Tezkor kirishda xatolik');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center px-4 py-8 relative overflow-hidden">
      {/* Background Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 left-1/4 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md z-10 space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 mb-2">
            <ChefHat className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">
            Osiyo Catering & Ishonchli Taom
          </h1>
          <p className="text-xs text-slate-400 font-medium">
            Boshqaruv Tizimi: Menejer & Oshpaz Avtorizatsiyasi
          </p>
        </div>

        {/* Role Selector Tabs */}
        <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-900 border border-slate-800 rounded-2xl">
          <button
            type="button"
            onClick={() => handleRoleSelect('manager')}
            className={`flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs font-bold transition-all ${
              selectedRole === 'manager'
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Menejer</span>
          </button>

          <button
            type="button"
            onClick={() => handleRoleSelect('head_chef')}
            className={`flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs font-bold transition-all ${
              selectedRole === 'head_chef'
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ChefHat className="w-4 h-4" />
            <span>Bosh Oshpaz</span>
          </button>
        </div>

        {/* Login Form Box */}
        <div className="bg-slate-900/90 border border-slate-800 backdrop-blur-xl rounded-3xl p-6 shadow-xl space-y-5">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-white flex items-center justify-between">
              <span>
                {selectedRole === 'manager'
                  ? '👨‍💼 Menejer Kirishi'
                  : '👨‍🍳 Bosh Oshpaz Kirishi'}
              </span>
              <span className="text-[10px] font-mono text-amber-400 font-normal">
                Firebase Firestore RBAC
              </span>
            </h2>
            <p className="text-[11px] text-slate-400 mt-1">
              {selectedRole === 'manager'
                ? 'Buyurtmalar, filiallar, kassa va tushumni boshqarish'
                : 'Oshxona pishirish rejasi, idishlarga suzish va peresipka signallari'}
            </p>
          </div>

          {errorMsg && (
            <div className="bg-rose-950/80 border border-rose-500/50 text-rose-300 text-xs p-3 rounded-xl">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleFormSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Login / Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="manager yoki manager@osiyocatering.uz"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl pl-10 pr-3.5 py-2.5 text-xs text-white font-mono focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Parol
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Parolni kiriting"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl pl-10 pr-3.5 py-2.5 text-xs text-white font-mono focus:outline-none transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 active:scale-98 transition-all disabled:opacity-50"
            >
              <span>{loading ? 'Tekshirilmoqda...' : 'Tizimga kirish'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Quick Access Helper */}
          <div className="pt-4 border-t border-slate-800/80 space-y-2">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">
              Tezkor 1-bosishda kirish:
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleQuickLogin('manager')}
                className="py-2 px-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/80 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>👨‍💼 Menejer</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin('head_chef')}
                className="py-2 px-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/80 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>👨‍🍳 Bosh Oshpaz</span>
              </button>
            </div>
          </div>
        </div>

        {/* Credentials hints card */}
        <div className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-3.5 text-slate-400 text-[11px] space-y-1">
          <div className="font-bold text-slate-300 text-xs">Standart login-parollar:</div>
          <div className="flex justify-between">
            <span>Menejer: <strong className="text-amber-400 font-mono">manager</strong></span>
            <span>Parol: <strong className="text-amber-400 font-mono">manager2026</strong></span>
          </div>
          <div className="flex justify-between">
            <span>Oshpaz: <strong className="text-amber-400 font-mono">oshpaz</strong></span>
            <span>Parol: <strong className="text-amber-400 font-mono">oshpaz2026</strong></span>
          </div>
        </div>
      </div>
    </div>
  );
};
