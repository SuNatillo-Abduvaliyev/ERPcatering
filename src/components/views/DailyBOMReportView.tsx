import React, { useState, useEffect, useMemo } from 'react';
import {
  Boxes,
  CheckCircle2,
  RefreshCw,
  Utensils,
  Send,
  AlertTriangle,
  Clock,
  RotateCcw,
  ClipboardCheck,
  Calculator,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Dish,
  Recipe,
  InventoryItem,
  KitchenUsageReport,
  KitchenUsageReportItem,
  UserRole,
  FoodCalculatorItem,
} from '../../types';
import {
  buildKitchenUsageItemsFromProduction,
  computeUsageVariance,
  formatMeasurementUnit,
  generateIdempotencyKey,
} from '../../utils/calculator';
import { getTashkentDateKey } from '../../utils/tashkentTime';

interface DailyBOMReportViewProps {
  inventory: InventoryItem[];
  dishes?: Dish[];
  recipes?: Record<string, Recipe>;
  usageReports?: KitchenUsageReport[];
  currentRole?: UserRole;
  currentUserName?: string;
  currentUserId?: string;
  onSubmitUsageReport?: (report: KitchenUsageReport) => Promise<void> | void;
  onStockDeducted?: (updatedInventory: InventoryItem[]) => void;
}

function normalizeFoodTitle(name: string): string {
  return name
    .toLowerCase()
    .replace(/['‘’`]/g, '')
    .replace(/[^a-zа-яё0-9]+/gi, ' ')
    .trim();
}

export const DailyBOMReportView: React.FC<DailyBOMReportViewProps> = ({
  inventory,
  dishes = [],
  recipes = {},
  usageReports = [],
  currentRole = 'head_chef',
  currentUserName = 'Bosh Oshpaz',
  currentUserId = 'staff_chef_01',
  onSubmitUsageReport,
}) => {
  const todayKey = getTashkentDateKey();
  const [loadingProduction, setLoadingProduction] = useState(true);
  const [portionOverrides, setPortionOverrides] = useState<Record<string, number>>({});
  const [usageItems, setUsageItems] = useState<KitchenUsageReportItem[]>([]);
  const [chefNotes, setChefNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState<string | null>(null);
  const [extraItemId, setExtraItemId] = useState<string>('');
  const [extraQty, setExtraQty] = useState<number>(1);
  const [extraReason, setExtraReason] = useState<string>('');

  const todayReport = useMemo(() => {
    return usageReports.find((r) => r.date === todayKey) || null;
  }, [usageReports, todayKey]);

  const loadProductionCounts = async () => {
    setLoadingProduction(true);
    try {
      const res = await fetch(`/api/food-calculator/state?_ts=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const foods: FoodCalculatorItem[] = data?.state?.foods || data?.foods || [];
        const mappedCounts: Record<string, number> = {};

        for (const dish of dishes) {
          const normDish = normalizeFoodTitle(dish.name);
          const matchedFood = foods.find((f) => {
            const normFood = normalizeFoodTitle(f.food_name);
            return (
              normFood === normDish ||
              normDish.includes(normFood) ||
              normFood.includes(normDish)
            );
          });
          if (matchedFood) {
            const sold = (matchedFood.set_sold_count || 0) + (matchedFood.single_sold_count || 0);
            const planned =
              (matchedFood.set_planned_count || 0) +
              (matchedFood.single_planned_count || 0) +
              (matchedFood.set_excess_count || 0) +
              (matchedFood.single_excess_count || 0);
            mappedCounts[dish.id] = sold > 0 ? sold : planned;
          } else {
            mappedCounts[dish.id] = 0;
          }
        }
        setPortionOverrides(mappedCounts);
      }
    } catch {
      // Fallback: leave manual portion inputs editable
    } finally {
      setLoadingProduction(false);
    }
  };

  useEffect(() => {
    if (dishes.length > 0) {
      loadProductionCounts();
    } else {
      setLoadingProduction(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dishes.length]);

  // If there's an existing returned/pending report for today, hydrate overrides & usageItems cleanly
  useEffect(() => {
    if (todayReport && todayReport.date === todayKey && todayReport.items?.length > 0) {
      setUsageItems(todayReport.items);
      if (todayReport.chef_notes) setChefNotes(todayReport.chef_notes);
      const countsFromReport: Record<string, number> = {};
      for (const d of todayReport.dishes_produced || []) {
        countsFromReport[d.dish_id] = d.portions_produced;
      }
      if (Object.keys(countsFromReport).length > 0) {
        setPortionOverrides((prev) => ({ ...prev, ...countsFromReport }));
      }
    }
  }, [todayReport?.id, todayReport?.updated_at, todayKey]);

  const dishCountsList = useMemo(() => {
    return dishes.map((dish) => ({
      dish_id: dish.id,
      dish_name: dish.name,
      portions_produced: portionOverrides[dish.id] || 0,
    }));
  }, [dishes, portionOverrides]);

  const totalProducedPortions = useMemo(
    () => dishCountsList.reduce((sum, d) => sum + d.portions_produced, 0),
    [dishCountsList]
  );

  // Available inventory items not already listed in usageItems (for extra non-BOM usage: tuz, yog', sut, idish...)
  const availableExtraInventory = useMemo(() => {
    const usedIds = new Set(usageItems.map((u) => u.ingredient_id));
    return inventory.filter((inv) => !usedIds.has(inv.id));
  }, [inventory, usageItems]);

  // Recalculate planned ingredient norms from produced portions + tech cards (preserving manual is_extra items!)
  const recalculateFromTechCards = () => {
    const existingEdits: Record<string, { actual_quantity: number; reason?: string }> = {};
    const extraManualItems: KitchenUsageReportItem[] = [];
    for (const prevItem of usageItems) {
      if (prevItem.is_extra) {
        extraManualItems.push(prevItem);
      } else {
        existingEdits[prevItem.ingredient_id] = {
          actual_quantity: prevItem.actual_quantity,
          reason: prevItem.reason,
        };
      }
    }
    const { items } = buildKitchenUsageItemsFromProduction({
      producedDishes: dishCountsList.filter((d) => d.portions_produced > 0),
      dishes,
      recipes,
      inventory,
      existingEdits,
    });
    const merged = [...items];
    for (const ex of extraManualItems) {
      if (!merged.some((m) => m.ingredient_id === ex.ingredient_id)) {
        merged.push(ex);
      }
    }
    setUsageItems(merged);
  };

  useEffect(() => {
    // Auto-build norms initially if Chef hasn't edited an active report yet (preserve is_extra items)
    if (
      (!todayReport || todayReport.date !== todayKey) &&
      dishes.length > 0 &&
      Object.keys(recipes).length > 0
    ) {
      const { items } = buildKitchenUsageItemsFromProduction({
        producedDishes: dishCountsList.filter((d) => d.portions_produced > 0),
        dishes,
        recipes,
        inventory,
      });
      setUsageItems((prev) => {
        const extraManualItems = prev.filter((p) => p.is_extra && !items.some((i) => i.ingredient_id === p.ingredient_id));
        return [...items, ...extraManualItems];
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portionOverrides, dishes.length, Object.keys(recipes).length]);

  const handleAddExtraItem = () => {
    if (isLockedSubmitted) return;
    const targetId = extraItemId || availableExtraInventory[0]?.id;
    const inv = inventory.find((i) => i.id === targetId);
    if (!inv || extraQty <= 0) return;

    const cleanQty = Math.round(extraQty * 1000) / 1000;
    const newRow: KitchenUsageReportItem = {
      ingredient_id: inv.id,
      ingredient_name: inv.name,
      planned_quantity: 0,
      actual_quantity: cleanQty,
      unit: inv.unit,
      custom_unit_label: inv.custom_unit_label,
      variance_quantity: cleanQty,
      variance_status: 'over',
      reason: extraReason.trim() || 'Texkartadan tashqari kunlik sarf',
      current_stock_snapshot: inv.current_stock,
      is_extra: true,
    };
    setUsageItems((prev) => [...prev, newRow]);
    setExtraItemId('');
    setExtraQty(1);
    setExtraReason('');
  };

  const handleRemoveExtraItem = (ingredientId: string) => {
    if (isLockedSubmitted) return;
    setUsageItems((prev) => prev.filter((item) => item.ingredient_id !== ingredientId));
  };

  const handleActualQuantityChange = (ingredientId: string, nextActual: number) => {
    setUsageItems((prev) =>
      prev.map((item) => {
        if (item.ingredient_id !== ingredientId) return item;
        const safeActual = Math.max(0, nextActual);
        const variance = computeUsageVariance(item.planned_quantity, safeActual);
        return {
          ...item,
          actual_quantity: safeActual,
          variance_quantity: variance.variance_quantity,
          variance_status: variance.variance_status,
        };
      })
    );
  };

  const handleReasonChange = (ingredientId: string, reason: string) => {
    setUsageItems((prev) =>
      prev.map((item) => (item.ingredient_id === ingredientId ? { ...item, reason } : item))
    );
  };

  const isLockedSubmitted =
    todayReport?.date === todayKey &&
    (todayReport.status === 'pending_approval' || todayReport.status === 'approved');

  const handleSubmitToManager = async () => {
    if (!onSubmitUsageReport || usageItems.length === 0 || isLockedSubmitted) return;
    setIsSubmitting(true);
    try {
      const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 16);
      const dishesSummary = dishCountsList
        .filter((d) => d.portions_produced > 0)
        .map((d) => {
          const dish = dishes.find((x) => x.id === d.dish_id);
          const recipe = dish ? recipes[dish.recipe_id] : undefined;
          return {
            dish_id: d.dish_id,
            dish_name: dish?.name || d.dish_id,
            portions_produced: d.portions_produced,
            recipe_id: recipe?.id || '',
            recipe_version: recipe?.version || 1,
          };
        });

      const reportId =
        todayReport && todayReport.date === todayKey && todayReport.status === 'returned'
          ? todayReport.id
          : `usage_${todayKey}`;

      const payload: KitchenUsageReport = {
        id: reportId,
        date: todayKey,
        status: 'pending_approval',
        idempotency_key: generateIdempotencyKey('KITCHEN_USAGE', reportId),
        is_stock_deducted: false,
        dishes_produced: dishesSummary,
        items: usageItems,
        submitted_by_id: currentUserId,
        submitted_by_name: currentUserName,
        submitted_at: nowIso,
        chef_notes: chefNotes.trim() || undefined,
        created_at: todayReport?.created_at || nowIso,
        updated_at: nowIso,
      };

      await onSubmitUsageReport(payload);
      setSubmitBanner(
        'Mahsulot sarfi hisoboti Menejerga tasdiqlash uchun yuborildi. Menejer tasdiqlaganidan so‘ng ombordan ayiriladi.'
      );
      setTimeout(() => setSubmitBanner(null), 6000);
    } finally {
      setIsSubmitting(false);
    }
  };

  const varianceCount = usageItems.filter((i) => i.variance_status !== 'exact').length;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-5 animate-fadeIn">
      {/* Header — Zero financial metrics! */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-900 border border-slate-800 p-4 sm:p-5 rounded-2xl shadow-sm">
        <div>
          <div className="flex items-center space-x-2">
            <span className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Boxes className="w-5 h-5" />
            </span>
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Xomashyo & Sarf Hisoboti
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Tayyorlangan taomlar soni bo‘yicha haqiqiy sarfni kiriting va Menejerga yuboring
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
          <button
            type="button"
            onClick={loadProductionCounts}
            disabled={loadingProduction}
            className="px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loadingProduction ? 'animate-spin text-amber-400' : ''}`} />
            <span>Yangilash</span>
          </button>

          <button
            type="button"
            onClick={recalculateFromTechCards}
            disabled={isLockedSubmitted}
            className="px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Calculator className="w-3.5 h-3.5 shrink-0" />
            <span>Me’yorni hisoblash</span>
          </button>
        </div>
      </div>

      {/* Report Workflow Status Banner */}
      {todayReport && todayReport.date === todayKey && (
        <div
          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
            todayReport.status === 'approved'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : todayReport.status === 'returned'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {todayReport.status === 'approved' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : todayReport.status === 'returned' ? (
              <RotateCcw className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            ) : (
              <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-bold text-sm">
                {todayReport.status === 'approved' && 'Hisobot Menejer tomonidan tasdiqlandi'}
                {todayReport.status === 'pending_approval' && 'Hisobot Menejer tasdig‘ini kutmoqda'}
                {todayReport.status === 'returned' && 'Hisobot Menejer tomonidan izoh bilan qaytarildi'}
              </div>
              {todayReport.status === 'returned' && todayReport.manager_comment && (
                <div className="mt-1 font-medium">
                  Menejer izohi: «{todayReport.manager_comment}» — Miqdorlarni tekshirib, qayta yuboring.
                </div>
              )}
              {todayReport.status === 'approved' && (
                <div className="mt-0.5 text-emerald-700">
                  Tasdiqladi: {todayReport.reviewed_by_name} ({todayReport.reviewed_at}). Ombordan mahsulot sarfi ayirildi.
                </div>
              )}
            </div>
          </div>
          <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white border border-current/20 shrink-0">
            {todayReport.date}
          </span>
        </div>
      )}

      {submitBanner && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between">
          <div className="flex items-center gap-2 font-medium">
            <ClipboardCheck className="w-4 h-4 text-emerald-600" />
            <span>{submitBanner}</span>
          </div>
          <button type="button" onClick={() => setSubmitBanner(null)} className="font-bold ml-4">
            ✕
          </button>
        </div>
      )}

      {/* Non-Financial Summary KPI Cards (Portions, Ingredients, Variances) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="text-xs text-slate-500 font-medium">Bugun tayyorlangan taomlar</div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {totalProducedPortions} <span className="text-xs font-normal text-slate-500">porsiya</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {dishCountsList.filter((d) => d.portions_produced > 0).length} xil taom ishlab chiqarilgan
          </div>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="text-xs text-slate-500 font-medium">Tex-karta bo‘yicha xomashyo turlari</div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {usageItems.length} <span className="text-xs font-normal text-slate-500">ta mahsulot</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Avtomatik porsiya × retsept me’yori
          </div>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="text-xs text-slate-500 font-medium">Me’yordan farqli mahsulotlar</div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {varianceCount} <span className="text-xs font-normal text-slate-500">ta farq</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {varianceCount === 0 ? 'Barcha sarf me’yor darajasida' : 'Farq sababini izohga kiriting'}
          </div>
        </div>
      </div>

      {/* 1. Bugungi Tayyorlangan Taomlar va Porsiyalar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Utensils className="w-4 h-4 text-indigo-600" />
              <span>Bugun Tayyorlangan Taomlar</span>
            </h3>
          </div>
        </div>

        {dishes.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
            Menyuda taomlar mavjud emas. Avval «Retseptlar & Tex-kartalar» bo‘limida taom yarating.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {dishes.map((dish) => {
              const count = portionOverrides[dish.id] || 0;
              const hasRecipe = Boolean(recipes[dish.recipe_id]?.ingredients?.length);
              return (
                <div
                  key={dish.id}
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                    count > 0 ? 'bg-indigo-50/40 border-indigo-200' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-xs text-slate-900 truncate">{dish.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {dish.portion_size} g · {hasRecipe ? 'Tex-karta bor' : 'Tex-karta kiritilmagan'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min="0"
                      disabled={isLockedSubmitted}
                      value={count}
                      onChange={(e) =>
                        setPortionOverrides((prev) => ({
                          ...prev,
                          [dish.id]: Math.max(0, parseInt(e.target.value) || 0),
                        }))
                      }
                      aria-label={`${dish.name} porsiya soni`}
                      className="w-20 px-2.5 py-1.5 text-xs font-mono font-bold border border-slate-300 rounded-lg bg-white text-slate-900 text-center disabled:bg-slate-100"
                    />
                    <span className="text-[11px] text-slate-500">pors</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Texkarta Me'yori vs Haqiqiy Sarf (2.2 & 2.3) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Boxes className="w-4 h-4 text-emerald-600" />
                <span>Mahsulot Sarfini Tekshirish</span>
              </h3>
            </div>
          </div>

          {!isLockedSubmitted && availableExtraInventory.length > 0 && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col md:flex-row items-stretch md:items-end gap-2.5 text-xs">
              <div className="flex-1">
                <label htmlFor="bom-extra-item-select" className="text-[11px] font-semibold text-slate-700 block mb-1">
                  Ombordan qo‘shimcha mahsulot qo‘shish (tuz, yog‘, sut, idish...)
                </label>
                <select
                  id="bom-extra-item-select"
                  value={extraItemId || availableExtraInventory[0]?.id || ''}
                  onChange={(e) => setExtraItemId(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-slate-900 text-xs"
                >
                  {availableExtraInventory.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.name} (Qoldiq: {inv.current_stock} {formatMeasurementUnit(inv.unit, inv.custom_unit_label)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-full md:w-28">
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">Miqdor</label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  aria-label="Qo‘shimcha mahsulot miqdori"
                  value={extraQty || ''}
                  onChange={(e) => setExtraQty(parseFloat(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-slate-900 text-xs"
                />
              </div>
              <div className="flex-1">
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">Sabab / Izoh</label>
                <input
                  type="text"
                  aria-label="Qo‘shimcha sarf izohi"
                  value={extraReason}
                  onChange={(e) => setExtraReason(e.target.value)}
                  placeholder="Masalan: Kundalik ziravor / qozonga qo‘shildi"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-slate-900 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={handleAddExtraItem}
                disabled={extraQty <= 0}
                className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-semibold rounded-lg flex items-center justify-center gap-1.5 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Qo‘shish</span>
              </button>
            </div>
          )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-slate-500 font-medium">
                <th className="py-3 px-3">Mahsulot nomi</th>
                <th className="py-3 px-3 text-right">Me’yor (Tex-karta)</th>
                <th className="py-3 px-3 text-right">Haqiqiy sarf</th>
                <th className="py-3 px-3 text-center">Farq (Me’yordan farq)</th>
                <th className="py-3 px-3">Sabab / Izoh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {usageItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                    Yuqorida bugun tayyorlangan taom porsiyalarini kiriting — mahsulotlar me’yori avtomatik hisoblanadi.
                  </td>
                </tr>
              ) : (
                usageItems.map((item) => {
                  const uLabel = formatMeasurementUnit(item.unit, item.custom_unit_label);
                  const hasVariance = item.variance_status !== 'exact';

                  return (
                    <tr key={item.ingredient_id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-900">{item.ingredient_name}</span>
                          {item.is_extra && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                              Qo‘shimcha
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Omborda: {item.current_stock_snapshot} {uLabel}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-700">
                        {item.is_extra ? '—' : `${item.planned_quantity} ${uLabel}`}
                      </td>

                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            disabled={isLockedSubmitted}
                            value={item.actual_quantity}
                            onChange={(e) =>
                              handleActualQuantityChange(
                                item.ingredient_id,
                                parseFloat(e.target.value) || 0
                              )
                            }
                            aria-label={`${item.ingredient_name} haqiqiy sarf`}
                            className="w-24 px-2.5 py-1.5 text-xs font-mono font-bold border border-slate-300 rounded-lg text-right text-slate-900 bg-white disabled:bg-slate-100"
                          />
                          <span className="text-[11px] text-slate-500 w-9 text-left">{uLabel}</span>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-center font-mono">
                        {item.is_extra ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            Qo‘shimcha sarf
                          </span>
                        ) : item.variance_status === 'exact' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Me’yorida (0)
                          </span>
                        ) : item.variance_status === 'over' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            <AlertTriangle className="w-3 h-3" />+{item.variance_quantity} {uLabel} Ortiqcha sarf
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                            {item.variance_quantity} {uLabel} Kam sarf
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            disabled={isLockedSubmitted}
                            value={item.reason || ''}
                            onChange={(e) => handleReasonChange(item.ingredient_id, e.target.value)}
                            placeholder={
                              hasVariance
                                ? 'Farq sababini yozing...'
                                : 'Ixtiyoriy izoh...'
                            }
                            className={`w-full px-2.5 py-1.5 text-xs border rounded-lg text-slate-900 disabled:bg-slate-100 ${
                              hasVariance && !item.reason?.trim()
                                ? 'border-amber-300 bg-amber-50/40'
                                : 'border-slate-200 bg-white'
                            }`}
                          />
                          {item.is_extra && !isLockedSubmitted && (
                            <button
                              type="button"
                              onClick={() => handleRemoveExtraItem(item.ingredient_id)}
                              title="Qo‘shimcha qatorni o‘chirish"
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-200 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Chef Notes & Submit Action */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4">
          <div className="flex-1">
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">
              Oshpaz umumiy izohi (Menejer ko‘radi)
            </label>
            <input
              type="text"
              disabled={isLockedSubmitted}
              value={chefNotes}
              onChange={(e) => setChefNotes(e.target.value)}
              placeholder="Masalan: Bugungi barcha porsiyalar tex-karta asosida tayyorlandi..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg text-slate-900 disabled:bg-slate-100"
            />
          </div>

          <button
            type="button"
            disabled={isSubmitting || usageItems.length === 0 || isLockedSubmitted || currentRole === 'manager'}
            onClick={handleSubmitToManager}
            className="w-full sm:w-auto px-5 py-3 sm:py-2.5 min-h-[44px] sm:min-h-0 text-xs font-bold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-2 shrink-0 shadow-xs transition-colors"
          >
            <Send className="w-4 h-4" />
            <span>
              {todayReport?.status === 'approved'
                ? 'Tasdiqlangan'
                : todayReport?.status === 'pending_approval'
                ? 'Yuborilgan (Kutilmoqda)'
                : isSubmitting
                ? 'Yuborilmoqda...'
                : todayReport?.status === 'returned'
                ? 'Qayta yuborish'
                : 'Menejerga yuborish'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
