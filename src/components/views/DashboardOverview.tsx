import React from 'react';
import {
  Order,
  GroupOrder,
  ProductionForecast,
  InventoryItem,
  UserRole,
  CashTransaction,
  Dish,
  KitchenUsageReport,
  Recipe,
} from '../../types';
import {
  TrendingUp,
  ShoppingBag,
  AlertTriangle,
  Receipt,
  ArrowRight,
  CheckCircle2,
  Plus,
  Wallet,
  TrendingDown,
  Boxes,
  Clock,
  ClipboardCheck,
  Sparkles,
} from 'lucide-react';
import { NavView } from '../Sidebar';
import {
  buildErpChainAlerts,
  computeFinanceKpiSummary,
  getExpiringInventoryAlerts,
} from '../../utils/calculator';
import { ParsedDailyMenuResult } from '../../utils/menuParser';
import { getTashkentDateKey } from '../../utils/tashkentTime';

interface DashboardOverviewProps {
  orders: Order[];
  groupOrders?: GroupOrder[];
  forecast: ProductionForecast;
  inventory: InventoryItem[];
  transactions: CashTransaction[];
  dishes: Dish[];
  recipes?: Record<string, Recipe>;
  usageReports?: KitchenUsageReport[];
  lastKollektivMenu?: ParsedDailyMenuResult | null;
  currentRole: UserRole;
  onNavigate: (view: NavView) => void;
  onOpenNewOrderModal: () => void;
  onOpenReceiptModal: () => void;
  onApproveOrder: (orderId: string) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  orders,
  groupOrders = [],
  forecast,
  inventory,
  transactions,
  dishes,
  recipes = {},
  usageReports = [],
  lastKollektivMenu = null,
  currentRole,
  onNavigate,
  onOpenNewOrderModal,
  onOpenReceiptModal,
  onApproveOrder,
}) => {
  const kpi = computeFinanceKpiSummary({
    transactions,
    groupOrders,
    orders,
    kitchenUsageReports: usageReports,
    inventory,
  });
  const activeGroupOrders = groupOrders.filter((o) => o.status !== 'cancelled');
  const totalRevenue = kpi.collectedTotal;

  const totalPortions =
    forecast.planned_dishes.length > 0
      ? forecast.planned_dishes.reduce((sum, d) => sum + d.chef_adjusted_portions, 0)
      : activeGroupOrders.reduce((sum, o) => sum + o.totalQuantity, 0);
  const totalOrderCount = orders.length + activeGroupOrders.length;

  // 2. Kassa qoldig'i (Naqd + Karta + Bank)
  const cashBalance = kpi.collectedTotal - kpi.totalExpense;

  // 3. Xarajatlar (OpEx) va Zakup (COGS)
  const totalZakup = kpi.purchaseExpense;
  const totalExpenses = kpi.operationalExpense;

  // 4. Ombor holati va Yaroqlilik muddati (FIFO)
  const lowStockItems = inventory.filter((i) => i.current_stock <= i.min_stock_alert);
  const expiringAlerts = getExpiringInventoryAlerts(inventory);

  // 5. Tasdiqlash kutilayotgan so'rovlar (Korporativ buyurtmalar + Oshpaz sarf hisobotlari)
  const pendingOrders = orders.filter((o) => o.status === 'review_pending' || o.status === 'draft');
  const pendingUsageReports = usageReports.filter((r) => r.status === 'pending_approval');
  const totalPendingApprovals = pendingOrders.length + pendingUsageReports.length;

  // 6. Filiallar kesimi (Osiyo vs Ishonchli Taom)
  const osiyoOrders = activeGroupOrders.filter((o) => o.branch !== 'ishonch');
  const ishonchOrders = activeGroupOrders.filter((o) => o.branch === 'ishonch');

  // 7. AI Zanjir Nazorati Ogohlantirishlari
  const chainAlerts = buildErpChainAlerts({
    dateKey: forecast.date || getTashkentDateKey(),
    lastKollektivMenu,
    groupOrders,
    inventory,
    usageReports,
    forecast,
    recipes,
    dishes,
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Boshqaruv & Filiallar
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Sana: <strong className="text-slate-800 font-mono tabular-nums">{forecast.date}</strong>
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onOpenNewOrderModal}
            className="flex items-center justify-center gap-1.5 px-3 sm:px-4 min-h-[42px] text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Yangi buyurtma</span>
          </button>
          {(currentRole === 'admin' || currentRole === 'manager') && (
            <button
              type="button"
              onClick={onOpenReceiptModal}
              className="flex items-center justify-center gap-1.5 px-3 sm:px-4 min-h-[42px] text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors shadow-xs"
            >
              <Receipt className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Omborga kirim</span>
            </button>
          )}
        </div>
      </div>

      {/* 6 Asosiy Manager KPI Ko'rsatkichlari */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* 1. Kunlik savdo */}
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Kunlik savdo</span>
            <ShoppingBag className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {totalPortions} <span className="text-xs font-normal text-slate-500">porsiya</span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>{totalOrderCount} ta buyurtma</span>
            <span className="font-mono text-[11px] text-slate-600">
              Osiyo: {osiyoOrders.length} · Ishonch: {ishonchOrders.length}
            </span>
          </div>
        </div>

        {/* 2. Kunlik tushum */}
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Qabul qilingan tushum</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {totalRevenue.toLocaleString('uz-UZ')} <span className="text-xs font-normal text-slate-500">so‘m</span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between gap-2">
            <span className="text-[11px] text-amber-700 font-medium">
              Kutish/Qarz: {(kpi.expectedPendingIncome + kpi.activeDebtTotal).toLocaleString('uz-UZ')}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="text-indigo-600 hover:text-indigo-700 font-medium hover:underline inline-flex items-center gap-1 shrink-0"
            >
              <span>Kassa & Moliya</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* 3. Kassa qoldig'i */}
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Kassa qoldig‘i (Sof foyda)</span>
            <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {cashBalance.toLocaleString('uz-UZ')} <span className="text-xs font-normal text-slate-500">so‘m</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            <span>Prognoz (qarzlar bilan): <strong className="text-slate-700">{kpi.projectedProfitWithReceivables.toLocaleString('uz-UZ')}</strong></span>
          </div>
        </div>

        {/* 4. Xarajatlar va Zakup */}
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Xarajatlar & Zakup</span>
            <TrendingDown className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {(totalExpenses + totalZakup).toLocaleString('uz-UZ')}{' '}
            <span className="text-xs font-normal text-slate-500">so‘m</span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>Xarajat: <strong className="text-rose-700">{totalExpenses.toLocaleString('uz-UZ')}</strong></span>
            <span>Zakup: <strong className="text-amber-700">{totalZakup.toLocaleString('uz-UZ')}</strong></span>
          </div>
        </div>

        {/* 5. Ombor holati */}
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Ombor holati</span>
            <Boxes className={`w-4 h-4 ${lowStockItems.length > 0 || expiringAlerts.length > 0 ? 'text-amber-600' : 'text-emerald-600'}`} />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {inventory.length} <span className="text-xs font-normal text-slate-500">mahsulot</span>
          </div>
          <div className="mt-2 text-xs flex items-center justify-between gap-2">
            <span className={lowStockItems.length > 0 ? 'text-amber-700 font-semibold' : 'text-emerald-600 font-medium'}>
              {lowStockItems.length > 0 ? `${lowStockItems.length} defitsit` : 'Zaxira yetarli'}
              {expiringAlerts.length > 0 ? ` · ${expiringAlerts.length} muddat` : ''}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-indigo-600 hover:text-indigo-700 font-medium hover:underline inline-flex items-center gap-1"
            >
              <span>Ombor</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* 6. Tasdiqlash kutilayotgan so'rovlar */}
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Tasdiqlash kutilayotgan so‘rovlar</span>
            <Clock className={`w-4 h-4 ${totalPendingApprovals > 0 ? 'text-amber-600' : 'text-slate-400'}`} />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {totalPendingApprovals} <span className="text-xs font-normal text-slate-500">ta so‘rov</span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>Oshpaz sarfi: <strong>{pendingUsageReports.length}</strong> · Zakaz: <strong>{pendingOrders.length}</strong></span>
            {pendingUsageReports.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="text-amber-700 hover:text-amber-800 font-semibold hover:underline inline-flex items-center gap-1"
              >
                <span>Tekshirish</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* AI Zanjir Nazorati & Ro'llar Ogohlantirishlari */}
      {chainAlerts.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Zanjir nazorati</span>
            </h2>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 shrink-0">
              {chainAlerts.length} ta vazifa
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {chainAlerts.map((alert) => {
              const roleBadge =
                alert.targetRole === 'admin'
                  ? 'Admin (Bot)'
                  : alert.targetRole === 'head_chef'
                  ? 'Oshpaz'
                  : 'Menejer';
              const targetNav: NavView =
                alert.actionTab === 'inventory'
                  ? 'inventory'
                  : alert.actionTab === 'finance'
                  ? 'finance'
                  : alert.actionTab === 'ai_forecast'
                  ? 'forecast'
                  : alert.actionTab === 'menu'
                  ? 'menu'
                  : 'dashboard';

              return (
                <div
                  key={alert.id}
                  className={`p-3 rounded-lg border text-xs flex flex-col justify-between gap-2 ${
                    alert.severity === 'critical'
                      ? 'bg-rose-50/70 border-rose-200'
                      : alert.severity === 'warning'
                      ? 'bg-amber-50/70 border-amber-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                        {roleBadge}
                      </span>
                      <span
                        className={`text-[10px] font-bold ${
                          alert.severity === 'critical'
                            ? 'text-rose-700'
                            : alert.severity === 'warning'
                            ? 'text-amber-700'
                            : 'text-indigo-700'
                        }`}
                      >
                        {alert.severity === 'critical' ? 'Shoshilinch' : alert.severity === 'warning' ? 'Diqqat' : 'Eslatma'}
                      </span>
                    </div>
                    <div className="font-semibold text-slate-900">{alert.title}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">{alert.description}</div>
                  </div>
                  {alert.actionTab !== 'telegram_app' && (
                    <button
                      type="button"
                      onClick={() => onNavigate(targetNav)}
                      className="text-[11px] font-semibold text-indigo-700 hover:underline self-start inline-flex items-center gap-1"
                    >
                      <span>Bo‘limga o‘tish</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chap ustun: Tasdiqlash kutilayotgan so'rovlar & Buyurtmalar (2 cols) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Oshpazdan kelgan mahsulot sarfi hisobotlari */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm sm:text-base font-semibold text-slate-900 flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Oshpaz sarf hisobotlari</span>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700 hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
              >
                <span>Ombor bo‘limi</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {pendingUsageReports.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                Tasdiqlash kutilayotgan sarf hisobotlari yo‘q.
              </div>
            ) : (
              <div className="space-y-3">
                {pendingUsageReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-4 border border-amber-200 bg-amber-50/40 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-900 text-xs">
                          {rep.date} kunlik sarf hisoboti
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                          Kutilmoqda
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 mt-1">
                        Oshpaz: <strong>{rep.submitted_by_name}</strong> ·{' '}
                        {rep.dishes_produced.map((d) => `${d.dish_name} (${d.portions_produced})`).join(', ')} ·{' '}
                        {rep.items.length} ta xomashyo
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('inventory')}
                      className="px-3 min-h-[38px] text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors shrink-0"
                    >
                      Ko‘rib chiqish
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Buyurtmalar va Telegram Guruh Oqimi */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                Filiallar buyurtmalari
              </h2>
              <span className="text-xs font-bold text-slate-600 font-mono bg-slate-100 px-2.5 py-1 rounded-lg shrink-0">
                {pendingOrders.length + activeGroupOrders.length} ta faol
              </span>
            </div>

            {pendingOrders.length === 0 && activeGroupOrders.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                Hozircha faol buyurtmalar mavjud emas.
              </div>
            ) : (
              <div className="space-y-3">
                {pendingOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-4 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900 text-xs">{ord.client.name}</span>
                        <span className="text-xs text-slate-400 font-mono">{ord.order_number}</span>
                        <span className="text-[11px] text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded font-medium">
                          {ord.source}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {ord.event_date} {ord.event_time} · {ord.total_portions} porsiya ·{' '}
                        <strong className="text-slate-900 font-mono tabular-nums">
                          {ord.final_amount.toLocaleString('uz-UZ')} so‘m
                        </strong>
                      </div>
                    </div>

                    {(currentRole === 'admin' || currentRole === 'manager') && (
                      <button
                        type="button"
                        onClick={() => onApproveOrder(ord.id)}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-md hover:bg-emerald-700 transition-colors flex items-center gap-1.5 shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Tasdiqlash</span>
                      </button>
                    )}
                  </div>
                ))}

                {activeGroupOrders.slice(0, 6).map((gOrd) => (
                  <div
                    key={gOrd.id}
                    className="p-3.5 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900 text-xs">{gOrd.orderNumber}</span>
                        <span className="text-[11px] bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded font-medium">
                          {gOrd.branch === 'ishonch' ? 'Ishonchli Taom' : 'Osiyo Catering'}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">{gOrd.targetTime}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {gOrd.items.map((it) => `${it.foodName} ${it.quantity}`).join(', ')} ·{' '}
                        <strong className="text-slate-900 font-mono tabular-nums">
                          {gOrd.totalAmount.toLocaleString('uz-UZ')} so‘m
                        </strong>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200 shrink-0">
                      Telegram
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* O'ng ustun: Ombor defitsit xulosasi */}
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Xavfli qoldiqlar</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="text-xs text-indigo-600 hover:underline font-medium"
              >
                Ombor
              </button>
            </div>

            <div className="space-y-2.5">
              {lowStockItems.length === 0 ? (
                <div className="text-xs text-emerald-600 font-medium flex items-center gap-1.5 py-4">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{inventory.length === 0 ? 'Omborga mahsulotlar hali kiritilmagan.' : 'Barcha xomashyo qoldiqlari me’yorida.'}</span>
                </div>
              ) : (
                lowStockItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 bg-amber-50/60 border border-amber-200/70 rounded-lg flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">{item.name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Min: <span className="font-mono">{item.min_stock_alert} {item.unit}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-amber-700 font-mono tabular-nums">
                        {item.current_stock} {item.unit}
                      </div>
                      <span className="text-[10px] text-amber-800 font-medium">Defitsit</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onNavigate('forecast')}
                className="w-full min-h-[42px] py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors text-center"
              >
                AI Xaridlar rejasini ko‘rish
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
