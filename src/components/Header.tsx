import React from 'react';
import { UserRole, UserProfile } from '../types';
import { UserCheck, ChefHat, Menu, LogOut } from 'lucide-react';

interface HeaderProps {
  currentRole: UserRole;
  activeDashboardMode: 'manager' | 'head_chef';
  currentUser: UserProfile;
  onSwitchDashboardMode: (mode: 'manager' | 'head_chef') => void;
  onLogout: () => void;
  activeOrdersCount: number;
  lowStockCount: number;
  onToggleMobileMenu?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentRole,
  activeDashboardMode,
  currentUser,
  onSwitchDashboardMode,
  onLogout,
  activeOrdersCount,
  lowStockCount,
  onToggleMobileMenu,
}) => {
  const isManagerAccount = currentRole === 'manager' || currentRole === 'admin';

  return (
    <header className="sticky top-0 z-30 h-14 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 bg-slate-900 border-b border-slate-800 text-white shadow-sm">
      {/* Zone 1: Mobile Menu Toggle + Brand */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="md:hidden w-10 h-10 flex items-center justify-center rounded-lg bg-slate-800 text-slate-200 hover:text-white shrink-0"
            aria-label="Menyuni ochish"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <a
          href="/"
          className="text-sm sm:text-base font-black tracking-tight text-white flex items-center gap-2 min-w-0"
        >
          <span className="w-8 h-8 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-sm shrink-0">
            OC
          </span>
          <span className="truncate hidden sm:inline">Osiyo Catering &amp; Ishonchli Taom</span>
          <span className="sm:hidden truncate text-xs font-bold">Osiyo Catering</span>
        </a>
      </div>

      {/* Zone 2: Compact Desktop Metrics (Manager account only) */}
      {isManagerAccount && (
        <div className="hidden lg:flex items-center gap-4 text-xs text-slate-300 font-medium">
          <span>
            Faol zakazlar:{' '}
            <strong className="text-white font-mono tabular-nums">{activeOrdersCount}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span>
            Defitsit:{' '}
            <strong
              className={`font-mono tabular-nums ${
                lowStockCount > 0 ? 'text-amber-400' : 'text-emerald-400'
              }`}
            >
              {lowStockCount} ta
            </strong>
          </span>
        </div>
      )}

      {/* Zone 3: Role Switcher (Manager only), Profile & Logout */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {isManagerAccount ? (
          <div
            role="group"
            aria-label="Boshqaruv ko‘rinishini tanlash"
            className="flex items-center p-1 bg-slate-950 border border-slate-800 rounded-xl"
          >
            <button
              type="button"
              onClick={() => onSwitchDashboardMode('manager')}
              className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 min-h-[36px] text-[11px] sm:text-xs font-bold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                activeDashboardMode === 'manager'
                  ? 'bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Menejer</span>
            </button>

            <button
              type="button"
              onClick={() => onSwitchDashboardMode('head_chef')}
              className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 min-h-[36px] text-[11px] sm:text-xs font-bold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                activeDashboardMode === 'head_chef'
                  ? 'bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ChefHat className="w-3.5 h-3.5 shrink-0" />
              <span>Oshpaz</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 px-3 min-h-[36px] bg-slate-950 border border-slate-800 rounded-xl text-xs font-bold text-amber-400 whitespace-nowrap">
            <ChefHat className="w-3.5 h-3.5 shrink-0" />
            <span>Bosh Oshpaz</span>
          </div>
        )}

        <div className="hidden xl:flex flex-col text-right">
          <span className="text-xs font-bold text-white whitespace-nowrap truncate max-w-[130px]">
            {currentUser.name}
          </span>
          <span className="text-[10px] text-amber-400 font-mono">
            {currentRole === 'head_chef' ? 'Oshxona (Cheklangan)' : 'Bosh Menejer'}
          </span>
        </div>

        <button
          type="button"
          onClick={onLogout}
          aria-label="Tizimdan chiqish"
          title="Tizimdan chiqish"
          className="flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[36px] rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Chiqish</span>
        </button>
      </div>
    </header>
  );
};
