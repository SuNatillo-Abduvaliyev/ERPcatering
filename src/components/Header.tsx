import React from 'react';
import { UserRole, UserProfile } from '../types';
import { UserCheck, ChefHat, Menu } from 'lucide-react';

interface HeaderProps {
  currentRole: UserRole;
  currentUser: UserProfile;
  onRoleChange: (role: UserRole) => void;
  activeOrdersCount: number;
  lowStockCount: number;
  onToggleMobileMenu?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentRole,
  currentUser,
  onRoleChange,
  activeOrdersCount,
  lowStockCount,
  onToggleMobileMenu,
}) => {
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
          <span className="truncate hidden sm:inline">Osiyo Catering & Ishonchli Taom</span>
          <span className="sm:hidden truncate text-xs font-bold">Osiyo Catering</span>
        </a>
      </div>

      {/* Zone 2: Compact Desktop Metrics (Manager only) */}
      {currentRole !== 'head_chef' && (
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

      {/* Zone 3: Role Switcher & Profile */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div className="flex items-center p-1 bg-slate-950 border border-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => onRoleChange('manager')}
            className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 min-h-[36px] text-[11px] sm:text-xs font-bold rounded-lg transition-all whitespace-nowrap shrink-0 ${
              currentRole === 'manager' || currentRole === 'admin'
                ? 'bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/20'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Menejer</span>
          </button>

          <button
            type="button"
            onClick={() => onRoleChange('head_chef')}
            className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 min-h-[36px] text-[11px] sm:text-xs font-bold rounded-lg transition-all whitespace-nowrap shrink-0 ${
              currentRole === 'head_chef'
                ? 'bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/20'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ChefHat className="w-3.5 h-3.5 shrink-0" />
            <span>Oshpaz</span>
          </button>
        </div>

        <div className="hidden xl:flex flex-col text-right">
          <span className="text-xs font-bold text-white whitespace-nowrap truncate max-w-[130px]">
            {currentUser.name}
          </span>
          <span className="text-[10px] text-amber-400 font-mono">
            {currentRole === 'head_chef' ? 'Bosh Oshpaz' : 'Bosh Menejer'}
          </span>
        </div>
      </div>
    </header>
  );
};
