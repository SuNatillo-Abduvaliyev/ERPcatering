import React, { useState } from 'react';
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
  Calendar,
  Utensils,
  Flame,
} from 'lucide-react';
import { NavView } from '../Sidebar';
import {
  buildErpChainAlerts,
  computeDailyManagerReport,
  formatMeasurementUnit,
  getExpiringInventoryAlerts,
} from '../../utils/calculator';
import { ParsedDailyMenuResult } from '../../utils/menuParser';
import { getTashkentDateKey } from '../../utils/tashkentTime';
import { StoredFoodCalculatorPlan } from '../../services/foodCalculatorStorage';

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
  selectedDate?: string;
  onSelectDate?: (dateKey: string) => void;
  selectedDayPlan?: StoredFoodCalculatorPlan | null;
  isDayLoading?: boolean;
  currentRole: UserRole;
  onNavigate: (view: NavView) => void;
  onOpenNewOrderModal: () => void;
  onOpenReceiptModal: () => void;
  onApproveOrder: (orderId: string) => void;
}

type DailyReportTab = 'sotuv' | 'harajat' | 'sarf' | 'qoldiq';

function getYesterdayTashkentDateKey(): string {
  return getTashkentDateKey(new Date(Date.now() - 24 * 60 * 60 * 1000));
}

function getUsageStatusMeta(status: 'none' | 'draft' | 'pending_approval' | 'approved' | 'returned') {
  switch (status) {
    case 'approved':
      return { label: 'Tasdiqlangan', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'pending_approval':
      return { label: 'Tasdiqlash kutilmoqda', className: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'returned':
      return { label: 'Qaytarilgan', className: 'bg-rose-50 text-rose-700 border-rose-200' };
    case 'draft':
      return { label: 'Qoralama', className: 'bg-slate-100 text-slate-700 border-slate-200' };
    default:
      return { label: 'Topshirilmagan', className: 'bg-slate-100 text-slate-500 border-slate-200' };
  }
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
  selectedDate,
  onSelectDate,
  selectedDayPlan = null,
  isDayLoading = false,
  currentRole,
  onNavigate,
  onOpenNewOrderModal,
  onOpenReceiptModal,
  onApproveOrder,
}) => {
  const todayKey = getTashkentDateKey();
  const yesterdayKey = getYesterdayTashkentDateKey();
  const [internalDate, setInternalDate] = useState<string>(todayKey);
  const activeDate = selectedDate || internalDate;
  const handleDateChange = (nextDate: string) => {
    if (!nextDate) return;
    if (onSelectDate) {
      onSelectDate(nextDate);
    } else {
      setInternalDate(nextDate);
    }
  };

  const [activeDailyTab, setActiveDailyTab] = useState<DailyReportTab>('sotuv');

  const isTodaySelected = activeDate === todayKey;

  const dailyReport = computeDailyManagerReport({
    dateKey: activeDate,
    transactions,
    groupOrders,
    orders,
    kitchenUsageReports: usageReports,
    inventory,
    dayFoods: selectedDayPlan?.foods || [],
    dayPlanGroupOrders: selectedDayPlan?.group_orders || [],
  });

  // Ombor holati va Yaroqlilik muddati (FIFO)
  const lowStockItems = inventory.filter((i) => i.current_stock <= i.min_stock_alert);
  const expiringAlerts = getExpiringInventoryAlerts(inventory, activeDate);

  // Tasdiqlash kutilayotgan so'rovlar (Korporativ buyurtmalar + Oshpaz sarf hisobotlari)
  const pendingOrders = orders.filter((o) => o.status === 'review_pending' || o.status === 'draft');
  const pendingUsageReports = usageReports.filter((r) => r.status === 'pending_approval');

  // AI Zanjir Nazorati Ogohlantirishlari
  const chainAlerts = isTodaySelected
    ? buildErpChainAlerts({
        dateKey: activeDate,
        lastKollektivMenu: selectedDayPlan?.last_kollektiv_menu ?? lastKollektivMenu,
        groupOrders: dailyReport.sales.groupOrders,
        inventory,
        usageReports,
        forecast,
        recipes,
        dishes,
      })
    : [];

  const usageStatusMeta = getUsageStatusMeta(dailyReport.usage.reportStatus);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 max-w-7xl mx-auto">
      {/* Top Header + Sana Tanlash (Date Picker) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Boshqaruv & Kunlik Hisobot
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1 text-xs sm:text-sm text-slate-500">
            <span>
              Tanlangan sana:{' '}
              <strong className="text-slate-900 font-mono tabular-nums">{activeDate}</strong>
            </span>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                isTodaySelected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-indigo-50 text-indigo-700 border-indigo-200'
              }`}
            >
              {isTodaySelected ? 'Bugungi jonli holat' : 'Tarixiy kun hisoboti'}
            </span>
            {isDayLoading && <span className="text-[11px] text-slate-400">Yuklanmoqda...</span>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Kunlik sana tanlash paneli */}
          <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg p-1 shadow-xs">
            <label htmlFor="manager-report-date" className="sr-only">
              Hisobot sanasi
            </label>
            <Calendar className="w-4 h-4 text-slate-500 ml-1.5 shrink-0" />
            <input
              id="manager-report-date"
              type="date"
              aria-label="Hisobot sanasi"
              value={activeDate}
              max={todayKey}
              onChange={(e) => handleDateChange(e.target.value)}
              className="text-xs font-mono font-semibold text-slate-800 bg-transparent px-1.5 py-1.5 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleDateChange(yesterdayKey)}
              className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors ${
                activeDate === yesterdayKey
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Kecha
            </button>
            <button
              type="button"
              onClick={() => handleDateChange(todayKey)}
              className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors ${
                isTodaySelected
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Bugun
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenNewOrderModal}
            className="flex items-center justify-center gap-1.5 px-3 sm:px-4 min-h-[40px] text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Yangi buyurtma</span>
          </button>
          {(currentRole === 'admin' || currentRole === 'manager') && (
            <button
              type="button"
              onClick={onOpenReceiptModal}
              className="flex items-center justify-center gap-1.5 px-3 sm:px-4 min-h-[40px] text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors shadow-xs"
            >
              <Receipt className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Omborga kirim</span>
            </button>
          )}
        </div>
      </div>

      {/* 6 Asosiy Kunlik Manager KPI Ko'rsatkichlari (Sotuv, Tushum, Harajat, Sarf, Qoldiq, Foyda) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* 1. Kunlik Sotuv */}
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Kunlik sotuv ({activeDate})</span>
            <ShoppingBag className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {dailyReport.sales.totalSoldPortions}{' '}
            <span className="text-xs font-normal text-slate-500">porsiya</span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between gap-2">
            <span>{dailyReport.sales.totalOrdersCount} ta buyurtma</span>
            <span className="font-mono text-[11px] text-slate-600">
              Osiyo: {dailyReport.sales.osiyoOrdersCount} · Ishonch: {dailyReport.sales.ishonchOrdersCount}
            </span>
          </div>
        </div>

        {/* 2. Kunlik Tushum */}
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Kunlik tushum (Savdo)</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {dailyReport.sales.collectedTotal.toLocaleString('uz-UZ')}{' '}
            <span className="text-xs font-normal text-slate-500">so‘m</span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between gap-2">
            <span className="text-[11px] text-amber-700 font-medium">
              Kutish/Qarz: {(dailyReport.sales.expectedPendingIncome + dailyReport.sales.activeDebtTotal).toLocaleString('uz-UZ')}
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

        {/* 3. Kunlik Harajatlar (Zakup + Operatsion) */}
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Kunlik harajat & Zakup</span>
            <TrendingDown className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {dailyReport.expenses.totalExpense.toLocaleString('uz-UZ')}{' '}
            <span className="text-xs font-normal text-slate-500">so‘m</span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between gap-2">
            <span>
              Xarajat: <strong className="text-rose-700">{dailyReport.expenses.operationalExpense.toLocaleString('uz-UZ')}</strong>
            </span>
            <span>
              Zakup: <strong className="text-amber-700">{dailyReport.expenses.purchaseExpense.toLocaleString('uz-UZ')}</strong>
            </span>
          </div>
        </div>

        {/* 4. Oshxona Sarfi (Xomashyo COGS) */}
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Oshxona sarfi (Xomashyo)</span>
            <Flame className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {dailyReport.usage.totalCogsCost.toLocaleString('uz-UZ')}{' '}
            <span className="text-xs font-normal text-slate-500">so‘m</span>
          </div>
          <div className="mt-2 text-xs flex items-center justify-between gap-2">
            <span className="text-slate-500">
              {dailyReport.usage.itemsCount} ta xomashyo
            </span>
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${usageStatusMeta.className}`}>
              {usageStatusMeta.label}
            </span>
          </div>
        </div>

        {/* 5. Taomlar Qoldig'i (Oshxona balansi) */}
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Kunlik taom qoldig‘i</span>
            <Utensils className={`w-4 h-4 ${dailyReport.remaining.totalKitchenRemaining < 0 ? 'text-rose-600' : 'text-emerald-600'}`} />
          </div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums ${
              dailyReport.remaining.totalKitchenRemaining < 0 ? 'text-rose-700' : 'text-slate-900'
            }`}
          >
            {dailyReport.remaining.totalKitchenRemaining}{' '}
            <span className="text-xs font-normal text-slate-500">dona</span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between gap-2">
            <span>
              Pishdi: <strong className="text-slate-800">{dailyReport.remaining.totalPlannedCooked}</strong>
            </span>
            <span>
              Sotildi: <strong className="text-indigo-700">{dailyReport.remaining.totalSoldOrDispatched}</strong>
            </span>
          </div>
        </div>

        {/* 6. Kunlik Kassa Sof Foyda & Ombor */}
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Kunlik sof foyda (Kassa)</span>
            <Wallet className={`w-4 h-4 ${dailyReport.remaining.netCashProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`} />
          </div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums ${
              dailyReport.remaining.netCashProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {dailyReport.remaining.netCashProfit.toLocaleString('uz-UZ')}{' '}
            <span className="text-xs font-normal text-slate-500">so‘m</span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between gap-2">
            <span className={lowStockItems.length > 0 ? 'text-amber-700 font-semibold' : 'text-slate-500'}>
              Ombor: {inventory.length} tur{lowStockItems.length > 0 ? ` (${lowStockItems.length} defitsit)` : ''}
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
      </div>

      {/* Kunlik Batafsil Hisobot (Harajat · Sarf · Qoldiq · Sotuv) */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              {activeDate} — Kunlik batafsil hisobot
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tanlangan kundagi barcha sotuv, harajat, oshxona sarfi va taom qoldiqlari
            </p>
          </div>

          <div role="tablist" aria-label="Kunlik hisobot bo‘limlari" className="grid grid-cols-2 sm:flex gap-1.5 bg-slate-100 p-1 rounded-lg">
            {(
              [
                { id: 'sotuv', label: `Sotuv (${dailyReport.sales.totalOrdersCount})` },
                { id: 'harajat', label: `Harajat (${dailyReport.expenses.transactions.length})` },
                { id: 'sarf', label: `Sarf (${dailyReport.usage.itemsCount})` },
                { id: 'qoldiq', label: `Qoldiq (${dailyReport.remaining.dishRows.length})` },
              ] as const
            ).map((tab) => {
              const isActive = activeDailyTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveDailyTab(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4 sm:p-6">
          {/* TAB 1: SOTUV */}
          {activeDailyTab === 'sotuv' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[
                  { label: 'Chaka Savdo', qty: dailyReport.sales.channelPortions.chaka_savdo },
                  { label: 'Lavka', qty: dailyReport.sales.channelPortions.lavka },
                  { label: 'Mahalla', qty: dailyReport.sales.channelPortions.mahalla },
                  { label: 'Ishonchli Taom', qty: dailyReport.sales.channelPortions.ishonch },
                  { label: 'Korporativ', qty: dailyReport.sales.channelPortions.corporate },
                ].map((ch) => (
                  <div key={ch.label} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-[11px] font-medium text-slate-500">{ch.label}</div>
                    <div className="text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                      {ch.qty} <span className="text-[11px] font-normal text-slate-500">porsiya</span>
                    </div>
                  </div>
                ))}
              </div>

              {dailyReport.sales.groupOrders.length === 0 && dailyReport.sales.corporateOrders.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                  {activeDate} sanasida sotuv va buyurtmalar qayd etilmagan.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                        <th className="py-2 pr-3">Buyurtma</th>
                        <th className="py-2 pr-3">Yo‘nalish</th>
                        <th className="py-2 pr-3">Taomlar</th>
                        <th className="py-2 pr-3 text-right">Porsiya</th>
                        <th className="py-2 text-right">Summa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dailyReport.sales.groupOrders.map((gOrd) => (
                        <tr key={gOrd.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                            {gOrd.orderNumber}
                            <div className="text-[10px] font-normal text-slate-400 font-mono">{gOrd.targetTime}</div>
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">
                            {gOrd.branch === 'ishonch'
                              ? 'Ishonchli Taom'
                              : gOrd.channel === 'lavka'
                              ? `Lavka (${gOrd.groupTitle || 'Guruh'})`
                              : gOrd.channel === 'mahalla'
                              ? 'Mahalla'
                              : 'Chaka Savdo'}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-700">
                            {gOrd.items.map((it) => `${it.foodName} (${it.quantity})`).join(', ')}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold text-slate-900">
                            {gOrd.totalQuantity}
                          </td>
                          <td className="py-2.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {(gOrd.paidAmount && gOrd.paidAmount > 0 ? gOrd.paidAmount : gOrd.totalAmount).toLocaleString('uz-UZ')} so‘m
                          </td>
                        </tr>
                      ))}
                      {dailyReport.sales.corporateOrders.map((cOrd) => (
                        <tr key={cOrd.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                            {cOrd.order_number}
                            <div className="text-[10px] font-normal text-slate-400">{cOrd.client.name}</div>
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600">Korporativ ({cOrd.source})</td>
                          <td className="py-2.5 pr-3 text-slate-700">
                            {cOrd.items.map((it) => `${it.dish_name} (${it.portions})`).join(', ')}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold text-slate-900">
                            {cOrd.total_portions}
                          </td>
                          <td className="py-2.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {cOrd.final_amount.toLocaleString('uz-UZ')} so‘m
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: HARAJAT */}
          {activeDailyTab === 'harajat' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-lg">
                  <div className="text-[11px] text-amber-800 font-medium">Xomashyo xaridi (Zakup)</div>
                  <div className="text-lg font-bold text-amber-900 font-mono tabular-nums mt-0.5">
                    {dailyReport.expenses.purchaseExpense.toLocaleString('uz-UZ')} so‘m
                  </div>
                </div>
                <div className="p-3.5 bg-rose-50/60 border border-rose-200 rounded-lg">
                  <div className="text-[11px] text-rose-800 font-medium">Operatsion harajatlar</div>
                  <div className="text-lg font-bold text-rose-900 font-mono tabular-nums mt-0.5">
                    {dailyReport.expenses.operationalExpense.toLocaleString('uz-UZ')} so‘m
                  </div>
                </div>
                <div className="p-3.5 bg-slate-100 border border-slate-200 rounded-lg">
                  <div className="text-[11px] text-slate-600 font-medium">Kunlik jami harajat</div>
                  <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                    {dailyReport.expenses.totalExpense.toLocaleString('uz-UZ')} so‘m
                  </div>
                </div>
              </div>

              {dailyReport.expenses.transactions.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                  {activeDate} sanasida kassa harajatlari yoki xaridlar kiritilmagan.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                        <th className="py-2 pr-3">Tavsif</th>
                        <th className="py-2 pr-3">Turi</th>
                        <th className="py-2 pr-3">To‘lov usuli</th>
                        <th className="py-2 pr-3">Kim kiritdi</th>
                        <th className="py-2 text-right">Summa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dailyReport.expenses.transactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-3 font-medium text-slate-900">{tx.description}</td>
                          <td className="py-2.5 pr-3 text-slate-600">
                            {tx.type === 'purchase_expense' || tx.category === 'zakup' ? 'Zakup (Xarid)' : 'Operatsion harajat'}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600">
                            {tx.payment_method === 'card' ? 'Karta' : tx.payment_method === 'bank_transfer' ? 'Bank' : 'Naqt'}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-500">{tx.performed_by}</td>
                          <td className="py-2.5 text-right font-mono font-semibold text-rose-700 whitespace-nowrap">
                            -{tx.amount.toLocaleString('uz-UZ')} so‘m
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SARF (Xomashyo) */}
          {activeDailyTab === 'sarf' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Oshxona sarfi holati: </span>
                  <span className={`inline-block ml-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${usageStatusMeta.className}`}>
                    {usageStatusMeta.label}
                  </span>
                  {dailyReport.usage.report && (
                    <span className="ml-2 text-slate-500">
                      Oshpaz: <strong>{dailyReport.usage.report.submitted_by_name}</strong> · Tannarx:{' '}
                      <strong className="font-mono text-slate-900">{dailyReport.usage.totalCogsCost.toLocaleString('uz-UZ')} so‘m</strong>
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="text-xs font-semibold text-indigo-600 hover:underline self-start sm:self-auto"
                >
                  Ombordan ko‘rish
                </button>
              </div>

              {dailyReport.usage.items.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                  {activeDate} sanasi uchun oshpaz xomashyo sarfi hisoboti kiritilmagan.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                        <th className="py-2 pr-3">Xomashyo</th>
                        <th className="py-2 pr-3 text-right">Reja (Norma)</th>
                        <th className="py-2 pr-3 text-right">Haqiqiy sarf</th>
                        <th className="py-2 text-right">Farq</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dailyReport.usage.items.map((item) => {
                        const unitLabel = formatMeasurementUnit(item.unit, item.custom_unit_label);
                        return (
                          <tr key={item.ingredient_id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 pr-3 font-medium text-slate-900">{item.ingredient_name}</td>
                            <td className="py-2.5 pr-3 text-right font-mono text-slate-600">
                              {item.planned_quantity} {unitLabel}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono font-semibold text-slate-900">
                              {item.actual_quantity} {unitLabel}
                            </td>
                            <td
                              className={`py-2.5 text-right font-mono font-semibold ${
                                item.variance_status === 'over'
                                  ? 'text-rose-700'
                                  : item.variance_status === 'under'
                                  ? 'text-emerald-700'
                                  : 'text-slate-500'
                              }`}
                            >
                              {item.variance_quantity > 0 ? `+${item.variance_quantity}` : item.variance_quantity} {unitLabel}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: QOLDIQ (Taomlar qoldig'i) */}
          {activeDailyTab === 'qoldiq' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-[11px] text-slate-500">Jami pishdi</div>
                  <div className="text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                    {dailyReport.remaining.totalPlannedCooked} dona
                  </div>
                </div>
                <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-lg">
                  <div className="text-[11px] text-indigo-700">Sotildi / Berildi</div>
                  <div className="text-base font-bold text-indigo-900 font-mono tabular-nums mt-0.5">
                    {dailyReport.remaining.totalSoldOrDispatched} dona
                  </div>
                </div>
                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg">
                  <div className="text-[11px] text-emerald-700">Oshxonada qoldi</div>
                  <div
                    className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                      dailyReport.remaining.totalKitchenRemaining < 0 ? 'text-rose-700' : 'text-emerald-900'
                    }`}
                  >
                    {dailyReport.remaining.totalKitchenRemaining} dona
                  </div>
                </div>
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg">
                  <div className="text-[11px] text-amber-800">Peresipka (Set ⇄ Bit)</div>
                  <div className="text-base font-bold text-amber-900 font-mono tabular-nums mt-0.5">
                    {dailyReport.remaining.totalPeresipka} dona
                  </div>
                </div>
              </div>

              {dailyReport.remaining.dishRows.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                  {activeDate} sanasida kunlik menyu va taom qoldiqlari kiritilmagan.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                        <th className="py-2 pr-3">Taom nomi</th>
                        <th className="py-2 pr-3 text-right">Set (Reja/Qoldiq)</th>
                        <th className="py-2 pr-3 text-right">Bittali (Reja/Qoldiq)</th>
                        <th className="py-2 pr-3 text-right">Jami Sotildi</th>
                        <th className="py-2 text-right">Jami Qoldiq</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dailyReport.remaining.dishRows.map((row) => (
                        <tr key={row.foodId} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-3 font-semibold text-slate-900">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{row.foodName}</span>
                              {row.replateNeeded > 0 && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">
                                  Peresipka: {row.replateNeeded}
                                </span>
                              )}
                              {(row.remainingTotal < 0 || row.singleRemaining < 0 || row.setRemaining < 0) && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                                  ⚠️ Yetmayapti
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-slate-600">
                            {row.setPlanned} /{' '}
                            <span className={row.setRemaining < 0 ? 'text-rose-700 font-bold' : 'text-slate-900 font-semibold'}>
                              {row.setRemaining}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-slate-600">
                            {row.singlePlanned} /{' '}
                            <span className={row.singleRemaining < 0 ? 'text-rose-700 font-bold' : 'text-slate-900 font-semibold'}>
                              {row.singleRemaining}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold text-indigo-700">
                            {row.soldTotal}
                          </td>
                          <td
                            className={`py-2.5 text-right font-mono font-bold ${
                              row.remainingTotal < 0 ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            {row.remainingTotal} dona
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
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
        {/* Chap ustun: Tasdiqlash kutilayotgan so'rovlar */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Tasdiqlash kutilayotgan oshpaz hisobotlari</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700 hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
              >
                <span>Ombor bo‘limi</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {pendingUsageReports.length === 0 && pendingOrders.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                Tasdiqlash kutilayotgan sarf hisobotlari yoki korporativ buyurtmalar yo‘q.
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

                {pendingOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-4 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900 text-xs">{ord.client.name}</span>
                        <span className="text-xs text-slate-400 font-mono">{ord.order_number}</span>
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
              {expiringAlerts.length > 0 && (
                <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Yaroqlilik muddati yaqinlashgan {expiringAlerts.length} ta mahsulot mavjud.
                </div>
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
