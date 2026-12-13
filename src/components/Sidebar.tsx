import React from 'react';
import {
  LayoutDashboard,
  UtensilsCrossed,
  Boxes,
  Sparkles,
  Wallet,
  History,
  Layers,
  X,
} from 'lucide-react';
import { UserRole } from '../types';

export type NavView =
  | 'dashboard'
  | 'chef_kitchen'
  | 'bom_report'
  | 'menu'
  | 'inventory'
  | 'forecast'
  | 'finance'
  | 'audit';

interface SidebarProps {
  currentView: NavView;
  onViewChange: (view: NavView) => void;
  currentRole: UserRole;
  currentUserName?: string;
  pendingOrdersCount: number;
  unapprovedForecastCount: number;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onViewChange,
  currentRole,
  currentUserName,
  unapprovedForecastCount,
  isMobileOpen = false,
  onCloseMobile,
}) => {
  const allNavItems: {
    id: NavView;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    allowedRoles: UserRole[];
    badge?: number;
    hideOnBottomBar?: boolean;
  }[] = [
    // Menejer ekranlari
    {
      id: 'dashboard',
      label: 'Boshqaruv & Filiallar',
      mobileLabel: 'Boshqaruv',
      icon: LayoutDashboard,
      allowedRoles: ['admin', 'manager'],
    },
    {
      id: 'finance',
      label: 'Kassa & Moliya',
      mobileLabel: 'Kassa',
      icon: Wallet,
      allowedRoles: ['admin', 'manager'],
    },
    {
      id: 'forecast',
      label: 'AI Reja & Xaridlar',
      mobileLabel: 'AI Reja',
      icon: Sparkles,
      allowedRoles: ['admin', 'manager'],
      badge: unapprovedForecastCount > 0 ? unapprovedForecastCount : undefined,
    },
    {
      id: 'inventory',
      label: 'Markaziy ombor',
      mobileLabel: 'Ombor',
      icon: Boxes,
      allowedRoles: ['admin', 'manager'],
    },
    {
      id: 'menu',
      label: 'Menyu & Narxlar',
      mobileLabel: 'Menyu',
      icon: UtensilsCrossed,
      allowedRoles: ['admin', 'manager'],
    },
    {
      id: 'audit',
      label: 'Audit jurnali',
      mobileLabel: 'Audit',
      icon: History,
      allowedRoles: ['admin', 'manager'],
      hideOnBottomBar: true,
    },

    // Bosh Oshpaz ekranlari (Menejer ham ko'ra oladi, Oshpaz esa faqat shularni ko'radi)
    {
      id: 'chef_kitchen',
      label: 'Oshxona (KDS)',
      mobileLabel: 'Oshxona',
      icon: LayoutDashboard,
      allowedRoles: ['head_chef', 'admin', 'manager'],
      hideOnBottomBar: currentRole !== 'head_chef',
    },
    {
      id: 'bom_report',
      label: 'Xomashyo sarfi',
      mobileLabel: 'Sarf',
      icon: Layers,
      allowedRoles: ['head_chef', 'admin', 'manager'],
      hideOnBottomBar: currentRole !== 'head_chef',
    },
    {
      id: 'menu',
      label: 'Taom retseptlari',
      mobileLabel: 'Retsept',
      icon: UtensilsCrossed,
      allowedRoles: ['head_chef'],
    },
    {
      id: 'inventory',
      label: 'Oshxona ombori',
      mobileLabel: 'Ombor',
      icon: Boxes,
      allowedRoles: ['head_chef'],
    },
  ];

  const visibleNavItems = allNavItems.filter((item) =>
    item.allowedRoles.includes(currentRole)
  );
  const bottomBarItems = visibleNavItems.filter((item) => !item.hideOnBottomBar);

  const sidebarContent = (
    <aside className="w-64 bg-slate-900 text-slate-300 flex flex-col shrink-0 h-full min-h-[calc(100vh-56px)] border-r border-slate-800">
      <div className="px-4 py-3.5 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400 truncate">
          {currentUserName ? `${currentUserName} · ` : ''}
          {currentRole === 'head_chef' ? 'Bosh Oshpaz Paneli' : 'Menejer Paneli'}
        </span>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="md:hidden w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Menyuni yopish"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <nav className="p-3 space-y-1.5 flex-1 overflow-y-auto">
        {visibleNavItems.map((item) => {
          const isActive = currentView === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onViewChange(item.id);
                if (onCloseMobile) onCloseMobile();
              }}
              className={`w-full flex items-center justify-between px-3 min-h-[44px] text-xs font-medium rounded-xl transition-all whitespace-nowrap text-left ${
                isActive
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20 font-bold'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-slate-950' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </div>
              {item.badge !== undefined && (
                <span
                  className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded font-bold ${
                    isActive ? 'bg-slate-950 text-white' : 'bg-amber-500/20 text-amber-400'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden md:flex shrink-0">{sidebarContent}</div>

      {/* Mobile slide-over drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Mobile bottom thumb-zone navigation bar (h-16 = 64px) */}
      <nav
        aria-label="Mobil navigatsiya"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-slate-900 border-t border-slate-800 px-1 flex items-center justify-around shadow-lg"
      >
        {bottomBarItems.map((item) => {
          const isActive = currentView === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onViewChange(item.id)}
              className={`relative flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors ${
                isActive ? 'text-amber-400 font-bold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[10px] leading-tight truncate max-w-full">
                {item.mobileLabel}
              </span>
              {item.badge !== undefined && (
                <span className="absolute top-1.5 right-1/4 w-2 h-2 rounded-full bg-amber-400" />
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
};
