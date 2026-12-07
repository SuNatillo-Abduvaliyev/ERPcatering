import React, { useState, useEffect } from 'react';
import {
  ChefHat,
  Flame,
  CheckCircle2,
  Clock,
  Layers,
  Box,
  AlertTriangle,
  RefreshCw,
  Utensils,
  Soup,
  ShieldCheck,
  ChevronRight,
  TrendingUp,
  PackageCheck
} from 'lucide-react';
import { FoodCalculatorItem, InventoryItem, KitchenUsageReport } from '../../types';
import { getExpiringInventoryAlerts } from '../../utils/calculator';
import {
  calculateSetRemainingBalance,
  calculateBitaliRemainingBalance,
  calculateTotalCooked,
} from '../../utils/foodCalculatorMath';
import { getTashkentDateKey } from '../../utils/tashkentTime';

interface ChefKitchenViewProps {
  onRefresh?: () => void;
  inventory?: InventoryItem[];
  usageReports?: KitchenUsageReport[];
  onNavigate?: (view: 'inventory' | 'bom_report' | 'menu') => void;
}

type CookingStatus = 'planned' | 'cooking' | 'ready';

interface DishCookingState {
  status: CookingStatus;
  setDispatched: number;
  singleDispatched: number;
  notes?: string;
}

export const ChefKitchenView: React.FC<ChefKitchenViewProps> = ({
  onRefresh,
  inventory = [],
  usageReports = [],
  onNavigate,
}) => {
  const [foods, setFoods] = useState<FoodCalculatorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateKey, setDateKey] = useState<string>(getTashkentDateKey());
  const [soupCount, setSoupCount] = useState<number>(0);

  // Cooking state tracking (per dish)
  const [cookingStates, setCookingStates] = useState<Record<string, DishCookingState>>({});
  const [activeTab, setActiveTab] = useState<'pots' | 'portioning' | 'peresipka' | 'bom'>('pots');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Fetch current production plan from server
  const fetchPlan = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/food-calculator/state?_ts=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.foods)) {
          setFoods(data.foods);
          setDateKey(data.dateKey || getTashkentDateKey());
          const shurvaItem = data.foods.find((f: FoodCalculatorItem) => f.id === 'food_shurva');
          setSoupCount(data.last_kollektiv_menu?.soup_count ?? shurvaItem?.single_planned_count ?? 0);

          // Initialize cooking states if empty
          setCookingStates((prev) => {
            const next = { ...prev };
            for (const f of data.foods) {
              if (!next[f.id]) {
                next[f.id] = {
                  status: (f.set_sold_count || 0) + (f.single_sold_count || 0) > 0 ? 'ready' : 'cooking',
                  setDispatched: (f.set_sold_count || 0),
                  singleDispatched: (f.single_sold_count || 0),
                };
              }
            }
            return next;
          });
        }
      }
    } catch (err) {
      console.warn('Oshxona rejasini yuklashda xatolik:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlan();
    const interval = setInterval(fetchPlan, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleUpdateStatus = (foodId: string, newStatus: CookingStatus) => {
    setCookingStates((prev) => ({
      ...prev,
      [foodId]: {
        ...(prev[foodId] || { setDispatched: 0, singleDispatched: 0 }),
        status: newStatus,
      },
    }));

    const statusNames = {
      planned: 'Rejaga qaytarildi',
      cooking: 'Qozonda pishirilmoqda 🔥',
      ready: 'Tayyor bo‘ldi va suzishga tayyor! ✅',
    };

    setFeedbackMsg(`Holat o‘zgartirildi: ${statusNames[newStatus]}`);
    setTimeout(() => setFeedbackMsg(null), 3000);
  };

  const handlePortionIncrement = (foodId: string, type: 'set' | 'single', delta: number) => {
    setCookingStates((prev) => {
      const cur = prev[foodId] || { status: 'cooking', setDispatched: 0, singleDispatched: 0 };
      if (type === 'set') {
        return { ...prev, [foodId]: { ...cur, setDispatched: Math.max(0, cur.setDispatched + delta) } };
      } else {
        return { ...prev, [foodId]: { ...cur, singleDispatched: Math.max(0, cur.singleDispatched + delta) } };
      }
    });
  };

  // Calculations
  const activeFoods = foods.filter(
    (f) => f.id !== 'food_shurva' && ((f.set_planned_count || 0) > 0 || (f.single_planned_count || 0) > 0)
  );

  const displayFoods = activeFoods;

  const totalPlannedItogo = displayFoods.reduce(
    (acc, f) => acc + (f.set_planned_count || 0) + (f.single_planned_count || 0),
    0
  ) + soupCount;

  const totalSetCount = displayFoods.reduce((acc, f) => acc + (f.set_planned_count || 0), 0);
  const totalSingleCount = displayFoods.reduce((acc, f) => acc + (f.single_planned_count || 0), 0) + soupCount;

  // Check if peresipka or food shortage is triggered anywhere
  const peresipkaAlerts = foods.filter((f) => (f.replate_needed || 0) > 0 || (f.replate_to_set || 0) > 0);
  const shortageAlerts = foods.filter((f) => {
    if (calculateTotalCooked(f) <= 0) return false;
    const setShort = !f.is_bitali_only && (f.set_planned_count || 0) > 0 && calculateSetRemainingBalance(f) < 0;
    const bitShort = calculateBitaliRemainingBalance(f) < 0;
    return setShort || bitShort;
  });
  const totalAlertCount = new Set([...peresipkaAlerts.map((f) => f.id), ...shortageAlerts.map((f) => f.id)]).size;
  const expiringAlerts = getExpiringInventoryAlerts(inventory, dateKey).filter(
    (e) => e.evaluation.status === 'expired' || e.evaluation.status === 'critical_soon'
  );
  const todayUsageReport = usageReports.find((r) => r.date === dateKey);

  return (
    <div className="space-y-4 sm:space-y-6 max-w-7xl mx-auto pb-4">
      {/* AI & Manager Alerts Strip for Head Chef */}
      {(expiringAlerts.length > 0 || !todayUsageReport || todayUsageReport.status === 'returned') && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {expiringAlerts.length > 0 && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-rose-900">
                    Muddati tugayotgan mahsulotlar ({expiringAlerts.length} ta)
                  </div>
                  <div className="text-[11px] text-rose-700 mt-0.5">
                    {expiringAlerts
                      .slice(0, 3)
                      .map((e) => `${e.item.name} (${e.evaluation.label})`)
                      .join(' · ')}
                  </div>
                </div>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="px-3 min-h-[38px] text-[11px] font-bold bg-rose-600 text-white rounded-lg hover:bg-rose-700 shrink-0 self-start sm:self-auto"
                >
                  Omborda ko‘rish
                </button>
              )}
            </div>
          )}

          {(!todayUsageReport || todayUsageReport.status === 'returned') && (
            <div
              className={`p-3.5 border rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
                todayUsageReport?.status === 'returned'
                  ? 'bg-rose-50 border-rose-200'
                  : 'bg-amber-50 border-amber-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <Clock
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    todayUsageReport?.status === 'returned' ? 'text-rose-600' : 'text-amber-600'
                  }`}
                />
                <div>
                  <div className="font-bold text-slate-900">
                    {todayUsageReport?.status === 'returned'
                      ? 'Sarf hisoboti qaytarildi'
                      : 'Kunlik sarf hisoboti topshirilmagan'}
                  </div>
                  {todayUsageReport?.manager_comment && (
                    <div className="text-[11px] text-rose-700 mt-0.5">
                      {todayUsageReport.manager_comment}
                    </div>
                  )}
                </div>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('bom_report')}
                  className="px-3 min-h-[38px] text-[11px] font-bold bg-slate-900 text-white rounded-lg hover:bg-slate-800 shrink-0 self-start sm:self-auto"
                >
                  Sarf kiritish
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Top Header Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold border border-amber-500/30 shrink-0">
              <ChefHat className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight truncate">
                Oshxona & Pishirish (KDS)
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Sana: <span className="font-mono text-amber-400 font-semibold">{dateKey}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => {
                fetchPlan();
                if (onRefresh) onRefresh();
              }}
              className="px-3 min-h-[42px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white transition-colors inline-flex items-center gap-1.5 text-xs font-semibold"
              title="Yangilash"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-400' : ''}`} />
              <span>Yangilash</span>
            </button>
          </div>
        </div>

        {/* Big Stat Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-800">
          <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
            <div className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
              <Utensils className="w-3.5 h-3.5 text-amber-400" />
              <span>Jami Pishirish (Itogo)</span>
            </div>
            <div className="text-2xl font-black font-mono text-white mt-1">
              {totalPlannedItogo} <span className="text-xs text-slate-400 font-normal">porsiya</span>
            </div>
          </div>

          <div className="bg-purple-950/30 p-3 rounded-xl border border-purple-500/20">
            <div className="text-[11px] font-medium text-purple-300 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-purple-400" />
              <span>Setli Idishga (Osiyo)</span>
            </div>
            <div className="text-2xl font-black font-mono text-purple-300 mt-1">
              {totalSetCount} <span className="text-xs text-purple-400/80 font-normal">ta idish</span>
            </div>
          </div>

          <div className="bg-emerald-950/30 p-3 rounded-xl border border-emerald-500/20">
            <div className="text-[11px] font-medium text-emerald-300 flex items-center gap-1.5">
              <Box className="w-3.5 h-3.5 text-emerald-400" />
              <span>Bittali Idishga (Ishonch+Osiyo)</span>
            </div>
            <div className="text-2xl font-black font-mono text-emerald-300 mt-1">
              {totalSingleCount} <span className="text-xs text-emerald-400/80 font-normal">ta idish</span>
            </div>
          </div>

          <div className="bg-amber-950/30 p-3 rounded-xl border border-amber-500/20">
            <div className="text-[11px] font-medium text-amber-300 flex items-center gap-1.5">
              <Soup className="w-3.5 h-3.5 text-amber-400" />
              <span>Suyuq Sho‘rva (Faqat Osiyo)</span>
            </div>
            <div className="text-2xl font-black font-mono text-amber-300 mt-1">
              {soupCount} <span className="text-xs text-amber-400/80 font-normal">kosa/idish</span>
            </div>
          </div>
        </div>
      </div>

      {/* Peresipka & Shortage Alert Banner (If Any) */}
      {totalAlertCount > 0 && (
        <div className="bg-rose-900 border-2 border-rose-600 rounded-2xl p-4 text-white shadow-md">
          <div className="flex items-center space-x-3">
            <AlertTriangle className="w-7 h-7 text-amber-300 shrink-0" />
            <div>
              <h3 className="text-base font-bold text-white">
                🚨 DIQQAT OSHPAZ: Peresipka va Taom Yetishmovchiligi Signallari!
              </h3>
              <div className="text-xs text-rose-100 mt-1 space-y-1">
                {peresipkaAlerts.map((f) => (
                  <React.Fragment key={f.id}>
                    {(f.replate_needed || 0) > 0 && (
                      <div className="font-semibold">
                        • <b>{f.food_name}</b>: Setli idishdan <b>{f.replate_needed} dona</b> bittali idishga o‘tkazilsin (Set ➔ Bittali)!
                      </div>
                    )}
                    {(f.replate_to_set || 0) > 0 && (
                      <div className="font-semibold">
                        • <b>{f.food_name}</b>: Bittali idishdan <b>{f.replate_to_set} dona</b> setli idishga o‘tkazilsin (Bittali ➔ Setli)!
                      </div>
                    )}
                  </React.Fragment>
                ))}
                {shortageAlerts.map((f) => {
                  const setRem = !f.is_bitali_only && (f.set_planned_count || 0) > 0 ? calculateSetRemainingBalance(f) : 0;
                  const bitRem = calculateBitaliRemainingBalance(f);
                  return (
                    <div key={`short-${f.id}`} className="font-bold text-amber-200">
                      ⚠️ <b>{f.food_name}</b>: YETMAYAPTI (
                      {setRem < 0 ? `Set: ${setRem}` : ''}
                      {setRem < 0 && bitRem < 0 ? ', ' : ''}
                      {bitRem < 0 ? `Bittali: ${bitRem}` : ''}) — Zudlik bilan menejerga xabar bering!
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="grid grid-cols-3 sm:flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('pots')}
          className={`flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 min-h-[42px] text-[11px] sm:text-xs font-bold rounded-xl transition-all ${
            activeTab === 'pots'
              ? 'bg-amber-500 text-slate-950 shadow-sm'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
          }`}
        >
          <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span className="truncate">1. Qozonlar</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('portioning')}
          className={`flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 min-h-[42px] text-[11px] sm:text-xs font-bold rounded-xl transition-all ${
            activeTab === 'portioning'
              ? 'bg-amber-500 text-slate-950 shadow-sm'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
          }`}
        >
          <Box className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span className="sm:hidden truncate">2. Suzish</span>
          <span className="hidden sm:inline">2. Suzish (Set/Bittali)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('peresipka')}
          className={`flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 min-h-[42px] text-[11px] sm:text-xs font-bold rounded-xl transition-all ${
            activeTab === 'peresipka'
              ? 'bg-amber-500 text-slate-950 shadow-sm'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span className="truncate">3. Peresipka</span>
          {totalAlertCount > 0 && (
            <span className="bg-rose-500 text-white text-[10px] px-1.5 py-0.2 rounded-full">
              {totalAlertCount}
            </span>
          )}
        </button>
      </div>

      {feedbackMsg && (
        <div className="bg-emerald-100 border border-emerald-300 text-emerald-800 px-4 py-2.5 rounded-xl text-xs font-bold animate-fadeIn">
          {feedbackMsg}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: 🍳 QOZONLAR & PISHIRISH REJASI (ITOGO) */}
      {/* ========================================================================= */}
      {activeTab === 'pots' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Bugungi Qozonlar Rejasi (Itogo)</span>
            </h2>
          </div>

          {displayFoods.length === 0 && soupCount === 0 ? (
            <div className="p-6 sm:p-8 text-center bg-white rounded-2xl border border-dashed border-slate-300 space-y-2">
              <Utensils className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-bold text-slate-800">
                Bugungi Kollektiv menyusi kiritilmagan
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Admin Telegram botga kunlik menyuni yuborganida qozonlar rejasi shu yerda paydo bo‘ladi.
              </p>
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayFoods.map((food) => {
              const state = cookingStates[food.id] || { status: 'cooking', setDispatched: 0, singleDispatched: 0 };
              const setP = food.set_planned_count || 0;
              const singleP = food.single_planned_count || 0;
              const itogo = setP + singleP;

              return (
                <div
                  key={food.id}
                  className={`bg-white rounded-2xl border p-5 transition-all shadow-xs ${
                    state.status === 'ready'
                      ? 'border-emerald-300 ring-2 ring-emerald-500/10'
                      : state.status === 'cooking'
                      ? 'border-amber-300 ring-2 ring-amber-500/10'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">{food.food_name}</h3>
                      <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-500">
                        <span>Setli: <strong className="text-purple-700">{setP}</strong></span>
                        <span>·</span>
                        <span>Bittali: <strong className="text-emerald-700">{singleP}</strong></span>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-2xl font-black font-mono text-slate-900">{itogo}</div>
                      <div className="text-[10px] text-slate-400 font-bold uppercase">Itogo dona</div>
                    </div>
                  </div>

                  {/* Status Indicator Bar */}
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <div className="text-[11px] font-bold text-slate-600 mb-2">Qozon holati:</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        onClick={() => handleUpdateStatus(food.id, 'planned')}
                        className={`py-1.5 text-[10px] font-bold rounded-lg border transition-all ${
                          state.status === 'planned'
                            ? 'bg-slate-800 text-white border-slate-800'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        ⏳ Rejada
                      </button>

                      <button
                        onClick={() => handleUpdateStatus(food.id, 'cooking')}
                        className={`py-1.5 text-[10px] font-bold rounded-lg border transition-all ${
                          state.status === 'cooking'
                            ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-amber-50'
                        }`}
                      >
                        🔥 Pishmoqda
                      </button>

                      <button
                        onClick={() => handleUpdateStatus(food.id, 'ready')}
                        className={`py-1.5 text-[10px] font-bold rounded-lg border transition-all ${
                          state.status === 'ready'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50'
                        }`}
                      >
                        ✅ Tayyor!
                      </button>
                    </div>
                  </div>

                  {/* Quick Dispatch Counter */}
                  <div className="mt-4 bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-[11px] flex items-center justify-between">
                    <span className="text-slate-600 font-medium">Suzishga tayyorlik:</span>
                    <span className={`font-bold ${state.status === 'ready' ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {state.status === 'ready' ? 'Zalga chiqarishga ruxsat ✅' : 'Kutilmoqda...'}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Suyuq Sho'rva Special Card */}
            {soupCount > 0 && (
              <div className="bg-gradient-to-br from-amber-50 to-orange-50/50 rounded-2xl border border-amber-200 p-5 shadow-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <Soup className="w-4 h-4 text-amber-600" />
                      <h3 className="text-base font-extrabold text-slate-900">Suyuq Sho‘rva</h3>
                    </div>
                    <p className="text-[11px] text-amber-800/80 mt-1">
                      Faqat Osiyo Catering filiali mijozlariga beriladi
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-black font-mono text-amber-700">{soupCount}</div>
                    <div className="text-[10px] text-amber-600 font-bold uppercase">Kosa / Idish</div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-amber-200/60 text-xs text-amber-900">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-bold">Maxsus qozonda tayyor</span>
                  </div>
                </div>
              </div>
            )}
          </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: 🍱 IDISHLARGA SUZISH BO'YICHA TAQSIMOT (SETLI VS BITTALI) */}
      {/* ========================================================================= */}
      {activeTab === 'portioning' && (
        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900">
            <h3 className="font-bold text-sm text-amber-950 flex items-center gap-2">
              <Box className="w-4 h-4 text-amber-700" />
              <span>Oshpaz uchun Idishlarga Suzish Bo‘yicha Yo‘riqnoma:</span>
            </h3>
            <p className="mt-1 text-slate-700">
              Oxirgi zakazlarda ovqat ortib yoki yetmay qolmasligi uchun taomlarni quyidagi sonlar bo‘yicha aniq idishlarga ajratib suzing:
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* 1. SETLI IDISHLAR SECTION */}
            <div className="bg-white rounded-2xl border-2 border-purple-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-purple-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-purple-950">SETLI IDISHLAR (Lanchboks / 5-tali)</h3>
                    <p className="text-[11px] text-purple-700">Faqat Osiyo Catering filiali buyurtmalari uchun</p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-black font-mono text-purple-700">{totalSetCount} ta</div>
                  <div className="text-[10px] text-slate-400">Jami setli idish</div>
                </div>
              </div>

              <div className="space-y-3">
                {displayFoods.map((f) => {
                  const setP = f.set_planned_count || 0;
                  const cur = cookingStates[f.id]?.setDispatched || 0;
                  const remaining = Math.max(0, setP - cur);

                  return (
                    <div key={f.id} className="p-3 bg-purple-50/50 rounded-xl border border-purple-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div>
                        <div className="font-bold text-xs text-slate-900">{f.food_name}</div>
                        <div className="text-[11px] text-purple-700 mt-0.5">
                          Reja: <strong className="font-mono text-slate-900">{setP} dona</strong>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2">
                        <div className="sm:text-right mr-2">
                          <div className="text-xs font-bold text-slate-700">Suzildi: {cur}</div>
                          <div className={`text-[10px] font-bold ${remaining === 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
                            Qoldi: {remaining}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePortionIncrement(f.id, 'set', 1)}
                            className="px-3 min-h-[38px] bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-lg active:scale-95"
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePortionIncrement(f.id, 'set', 5)}
                            className="px-3 min-h-[38px] bg-purple-200 hover:bg-purple-300 text-purple-900 font-bold text-xs rounded-lg active:scale-95"
                          >
                            +5
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2. BITTALI IDISHLAR SECTION */}
            <div className="bg-white rounded-2xl border-2 border-emerald-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                    <Box className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-emerald-950">BITTALI IDISHLAR (1-tali idish)</h3>
                    <p className="text-[11px] text-emerald-700">Ishonchli Taom (100% bittali) va Osiyo bittali zakazlari</p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-black font-mono text-emerald-700">{totalSingleCount} ta</div>
                  <div className="text-[10px] text-slate-400">Jami bittali idish</div>
                </div>
              </div>

              <div className="space-y-3">
                {displayFoods.map((f) => {
                  const singleP = f.single_planned_count || 0;
                  const cur = cookingStates[f.id]?.singleDispatched || 0;
                  const remaining = Math.max(0, singleP - cur);

                  return (
                    <div key={f.id} className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div>
                        <div className="font-bold text-xs text-slate-900">{f.food_name}</div>
                        <div className="text-[11px] text-emerald-700 mt-0.5">
                          Reja: <strong className="font-mono text-slate-900">{singleP} dona</strong>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2">
                        <div className="sm:text-right mr-2">
                          <div className="text-xs font-bold text-slate-700">Suzildi: {cur}</div>
                          <div className={`text-[10px] font-bold ${remaining === 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
                            Qoldi: {remaining}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePortionIncrement(f.id, 'single', 1)}
                            className="px-3 min-h-[38px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg active:scale-95"
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePortionIncrement(f.id, 'single', 5)}
                            className="px-3 min-h-[38px] bg-emerald-200 hover:bg-emerald-300 text-emerald-900 font-bold text-xs rounded-lg active:scale-95"
                          >
                            +5
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Soup */}
                <div className="p-3 bg-amber-50/50 rounded-xl border border-amber-200 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-xs text-amber-950 flex items-center gap-1">
                      <span>Suyuq Sho‘rva</span>
                      <span className="text-[9px] bg-amber-200 text-amber-900 px-1 rounded">Osiyo</span>
                    </div>
                    <div className="text-[11px] text-amber-800 mt-0.5">
                      Suzilishi kerak: <strong className="font-mono text-slate-900">{soupCount} dona</strong>
                    </div>
                  </div>
                  <div className="text-xs font-bold text-amber-900 font-mono">
                    Alohida sho‘rva kosasiga
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: 🚨 PERESIPKA SIGNALLARI (Oshxonaga ogohlantirish) */}
      {/* ========================================================================= */}
      {activeTab === 'peresipka' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-indigo-600" />
              <span>Oshxona Peresipka (Set ⇄ Bittali) va Yetishmovchilik Signallari</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Setli va Bittali idishlar o‘rtasida ovqat yetmaganda avtomatik peresipka va qizil yetmayapti signali chiqadi.
            </p>
          </div>

          {totalAlertCount === 0 ? (
            <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
              <ShieldCheck className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
              <div className="text-sm font-bold text-slate-800">
                Hozirda faol peresipka yoki yetishmovchilik signallari yo‘q
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Barcha taomlar reja bo‘yicha o‘z idishlarida to‘g‘ri taqsimlanmoqda.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {peresipkaAlerts.map((f) => (
                <div
                  key={f.id}
                  className="bg-purple-50 border-2 border-purple-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center space-x-3">
                    <RefreshCw className="w-6 h-6 text-purple-600 shrink-0" />
                    <div className="space-y-1">
                      {(f.replate_needed || 0) > 0 && (
                        <div>
                          <div className="font-extrabold text-sm text-purple-950">
                            {f.food_name}: {f.replate_needed} dona Setdan ➔ Bittaliga o‘tkazilsin
                          </div>
                          <div className="text-xs text-purple-800">
                            Bittali idish tugadi. Setli idishdan bittaliga suzib bering.
                          </div>
                        </div>
                      )}
                      {(f.replate_to_set || 0) > 0 && (
                        <div>
                          <div className="font-extrabold text-sm text-indigo-950">
                            {f.food_name}: {f.replate_to_set} dona Bittalidan ➔ Setliga o‘tkazilsin
                          </div>
                          <div className="text-xs text-indigo-800">
                            Setli idish tugadi. Bittali idishdan setli idishga suzib bering.
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setFeedbackMsg(`✅ ${f.food_name} bo‘yicha peresipka bajarildi deb belgilandi.`);
                      setTimeout(() => setFeedbackMsg(null), 3000);
                    }}
                    className="px-3.5 min-h-[42px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm active:scale-95 shrink-0"
                  >
                    Bajarildi
                  </button>
                </div>
              ))}

              {shortageAlerts.map((f) => {
                const setRem = !f.is_bitali_only && (f.set_planned_count || 0) > 0 ? calculateSetRemainingBalance(f) : 0;
                const bitRem = calculateBitaliRemainingBalance(f);
                return (
                  <div
                    key={`tab-short-${f.id}`}
                    className="bg-rose-50 border-2 border-rose-400 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center space-x-3">
                      <AlertTriangle className="w-6 h-6 text-rose-600 shrink-0" />
                      <div>
                        <div className="font-extrabold text-sm text-rose-950">
                          ⚠️ {f.food_name}: TAOM YETMAYAPTI!
                        </div>
                        <div className="text-xs text-rose-800 mt-0.5">
                          {setRem < 0 ? `Setli qoldiq: ${setRem} ta` : ''}
                          {setRem < 0 && bitRem < 0 ? ' • ' : ''}
                          {bitRem < 0 ? `Bittali qoldiq: ${bitRem} ta` : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
