import React, { useState } from 'react';
import { ChefHat, UserCheck, Lock, User, Eye, EyeOff, AlertCircle, LogIn } from 'lucide-react';
import { UserProfile } from '../../types';
import { authService } from '../../services/authService';

interface LoginViewProps {
  onLoginSuccess: (user: UserProfile) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [selectedRoleTab, setSelectedRoleTab] = useState<'manager' | 'head_chef'>('manager');
  const [identifier, setIdentifier] = useState('manager');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSelectTab = (role: 'manager' | 'head_chef') => {
    setSelectedRoleTab(role);
    setIdentifier(role === 'head_chef' ? 'oshpaz' : 'manager');
    setPassword('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      setError('Iltimos, login va parolni kiriting.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await authService.loginWithCredentials(identifier, password);
      if (res.success && res.user) {
        onLoginSuccess(res.user);
      } else {
        setError(res.error || 'Login yoki parol noto‘g‘ri.');
      }
    } catch (err: any) {
      setError(err?.message || 'Tizimga kirishda xatolik yuz berdi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6 font-sans text-slate-100">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center font-black text-xl shadow-lg shadow-amber-500/20">
            OC
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            Osiyo Catering &amp; Ishonchli Taom
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            ERP Boshqaruv Tizimiga Kirish
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-5">
          {/* Role Preset Switcher (fills username only, requires password) */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 border border-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => handleSelectTab('manager')}
              className={`flex items-center justify-center gap-2 min-h-[42px] px-3 rounded-lg text-xs font-bold transition-all ${
                selectedRoleTab === 'manager'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>Menejer · Alisher</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('head_chef')}
              className={`flex items-center justify-center gap-2 min-h-[42px] px-3 rounded-lg text-xs font-bold transition-all ${
                selectedRoleTab === 'head_chef'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ChefHat className="w-4 h-4 shrink-0" />
              <span>Oshpaz · Dilshod</span>
            </button>
          </div>

          <div className="text-xs text-slate-400 bg-slate-950/60 border border-slate-800/80 rounded-xl px-3.5 py-2.5 leading-relaxed">
            {selectedRoleTab === 'head_chef' ? (
              <span>
                <strong className="text-amber-400">Dilshod (Bosh Oshpaz):</strong> faqat Oshxona (KDS), Xomashyo sarfi, Retseptlar va Oshxona omboriga kirish huquqi.
              </span>
            ) : (
              <span>
                <strong className="text-amber-400">Alisher (Menejer):</strong> Moliya, Filiallar, Ombor, Reja hamda Oshpaz KDS jarayonlarini to‘liq nazorat qilish.
              </span>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="login-identifier"
                className="block text-xs font-semibold text-slate-300"
              >
                Login yoki Email
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="manager yoki oshpaz"
                  className="w-full min-h-[44px] pl-10 pr-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-300"
              >
                Parol
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Parolni kiriting"
                  className="w-full min-h-[44px] pl-10 pr-11 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Parolni yashirish' : 'Parolni ko‘rsatish'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300"
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm transition-colors shadow-md shadow-amber-500/15"
            >
              <LogIn className="w-4 h-4" />
              <span>{submitting ? 'Tekshirilmoqda...' : 'Tizimga kirish'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
