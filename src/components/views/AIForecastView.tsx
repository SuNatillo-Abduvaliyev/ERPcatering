import React, { useState } from 'react';
import {
  ProductionForecast,
  PurchasePlan,
  Dish,
  InventoryItem,
  UserRole,
  Recipe
} from '../../types';
import {
  Sparkles,
  TrendingUp,
  ShoppingCart,
  CheckCircle2,
  Edit3,
  Calendar,
  AlertCircle,
  Clock,
  ArrowRight
} from 'lucide-react';
import {
  calculateIngredientUsage,
  calculateProcurementDeficit,
  computeTomorrowInventoryReadiness,
  formatMeasurementUnit,
} from '../../utils/calculator';

interface AIForecastViewProps {
  forecast: ProductionForecast;
  purchasePlan: PurchasePlan;
  dishes: Dish[];
  recipes: Record<string, Recipe>;
  inventory: InventoryItem[];
  currentRole: UserRole;
  onUpdateChefPortions: (dishId: string, newPortions: number) => void;
  onApproveForecast: (notes: string) => void;
  onApprovePurchasePlan: () => void;
  onGenerateNewAIPrediction: () => Promise<void>;
}

export const AIForecastView: React.FC<AIForecastViewProps> = ({
  forecast,
  purchasePlan,
  dishes,
  recipes,
  inventory,
  currentRole,
  onUpdateChefPortions,
  onApproveForecast,
  onApprovePurchasePlan,
  onGenerateNewAIPrediction,
}) => {
  const [editingNotes, setEditingNotes] = useState(forecast.notes_by_chef || '');
  const [isGenerating, setIsGenerating] = useState(false);

  const handleRunAI = async () => {
    setIsGenerating(true);
    await onGenerateNewAIPrediction();
    setIsGenerating(false);
  };

  const isChef = currentRole === 'head_chef' || currentRole === 'admin';
  const isManager = currentRole === 'manager' || currentRole === 'admin';
  const tomorrowReadiness = computeTomorrowInventoryReadiness(forecast, recipes, inventory, dishes);
  const sufficientCount = tomorrowReadiness.filter((r) => r.status === 'sufficient').length;
  const lowOrCriticalCount = tomorrowReadiness.length - sufficientCount;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            AI Talab Prognozi & Xaridlar
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Sana: <strong className="text-slate-800 font-mono tabular-nums">{forecast.date}</strong>
          </p>
        </div>

        <button
          type="button"
          disabled={isGenerating}
          onClick={handleRunAI}
          className="flex items-center justify-center gap-2 px-4 min-h-[42px] text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-xs disabled:opacity-50 w-full sm:w-auto"
        >
          <Sparkles className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
          <span>{isGenerating ? 'Hisoblanmoqda...' : 'Qayta prognoz qilish'}</span>
        </button>
      </div>

      {/* Grid: 1. Oshxona Porsiya Prognozi */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-4">
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            1. Kunlik Ishlab Chiqarish Rejasi
          </h2>

          <span
            className={`text-xs px-2.5 py-1 rounded-md font-medium self-start sm:self-auto ${
              forecast.status === 'final_approved'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-700 border border-amber-200'
            }`}
          >
            {forecast.status === 'final_approved' ? 'Tasdiqlangan' : 'Tahrir kutilmoqda'}
          </span>
        </div>

        {forecast.planned_dishes.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
            Kunlik ishlab chiqarish rejasi hali kiritilmagan.
          </div>
        ) : (
        <>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500 font-medium">
                <th className="py-3 px-4 font-medium">Taom nomi</th>
                <th className="py-3 px-4 font-medium text-right">Aniq buyurtmalar</th>
                <th className="py-3 px-4 font-medium text-right">AI qo‘shimcha talab</th>
                <th className="py-3 px-4 font-medium text-right">Bosh oshpaz rejasi</th>
                <th className="py-3 px-4 font-medium">AI Mantiqiy Asosi (Reasoning)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {forecast.planned_dishes.map((dish) => (
                <tr key={dish.dish_id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-semibold text-slate-900">
                    {dish.dish_name}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                    {dish.confirmed_order_portions} pors
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-indigo-600 font-semibold">
                    +{dish.ai_predicted_extra_portions} pors
                  </td>
                  <td className="py-3 px-4 text-right">
                    {isChef ? (
                      <input
                        type="number"
                        min={dish.confirmed_order_portions}
                        value={dish.chef_adjusted_portions}
                        onChange={(e) =>
                          onUpdateChefPortions(
                            dish.dish_id,
                            Math.max(dish.confirmed_order_portions, parseInt(e.target.value) || dish.confirmed_order_portions)
                          )
                        }
                        className="w-20 px-2 py-1 text-xs font-mono font-bold text-center border border-slate-300 rounded-md focus:ring-1 focus:ring-slate-900 text-slate-900"
                        title="Kamida tasdiqlangan buyurtmalar soni bo‘lishi lozim"
                      />
                    ) : (
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {dish.chef_adjusted_portions} pors
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-slate-500 text-[11px] leading-relaxed max-w-md">
                    {dish.reasoning}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Chef notes & approval button */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex-1">
            <label className="text-xs font-medium text-slate-700 block mb-1">
              Oshpaz ko‘rsatmasi:
            </label>
            <input
              type="text"
              value={editingNotes}
              onChange={(e) => setEditingNotes(e.target.value)}
              disabled={!isChef}
              placeholder="Masalan: ertalab soat 07:00 da qozon o‘tini yoqish..."
              className="w-full px-3 min-h-[40px] text-xs border border-slate-200 rounded-lg text-slate-900 focus:ring-1 focus:ring-slate-900"
            />
          </div>

          {isChef && forecast.status !== 'final_approved' && (
            <button
              type="button"
              onClick={() => onApproveForecast(editingNotes)}
              className="px-4 min-h-[42px] text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors shadow-xs flex items-center justify-center gap-1.5 shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Porsiyalarni tasdiqlash</span>
            </button>
          )}
        </div>
        </>
        )}
      </div>

      {/* Grid: 2. AI Xaridlar Ro'yxati (Procurement Plan) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>2. Xaridlar Ro‘yxati</span>
          </h2>

          <div className="flex items-center justify-between sm:justify-end gap-3 flex-wrap">
            <div className="sm:text-right">
              <div className="text-[10px] text-slate-400 uppercase font-medium">Xarid byudjeti</div>
              <div className="text-base font-bold text-slate-900 font-mono tabular-nums">
                {purchasePlan.total_estimated_budget.toLocaleString('uz-UZ')} so‘m
              </div>
            </div>

            {isManager && purchasePlan.status === 'draft' && purchasePlan.items.length > 0 && (
              <button
                type="button"
                onClick={onApprovePurchasePlan}
                className="px-4 min-h-[42px] text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors shadow-xs flex items-center gap-1.5 shrink-0"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Xaridni tasdiqlash</span>
              </button>
            )}

            {purchasePlan.status === 'manager_approved' && (
              <span className="text-xs text-emerald-700 bg-emerald-50 px-3 py-1 rounded-md border border-emerald-200 font-medium">
                Tasdiqlangan
              </span>
            )}
          </div>
        </div>

        {purchasePlan.items.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
            Xarid ro‘yxati bo‘sh. Reja va ombor qoldiqlari asosida avtomatik shakllanadi.
          </div>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500 font-medium">
                <th className="py-3 px-4 font-medium">Ingredient nomi</th>
                <th className="py-3 px-4 font-medium text-right">Oshxona sarfi</th>
                <th className="py-3 px-4 font-medium text-right">Omborda bor</th>
                <th className="py-3 px-4 font-medium text-right font-bold text-slate-900">Xarid miqdori (Defitsit)</th>
                <th className="py-3 px-4 font-medium text-right">Narxi</th>
                <th className="py-3 px-4 font-medium text-right">Umumiy qiymati</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {purchasePlan.items.map((item) => {
                const isDeficit = item.deficit_to_buy > 0;
                return (
                  <tr key={item.ingredient_id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {item.name}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {item.needed_for_production} {item.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {item.current_in_stock} {item.unit}
                    </td>
                    <td className={`py-3 px-4 text-right font-mono tabular-nums font-bold ${
                      isDeficit ? 'text-amber-700' : 'text-slate-400'
                    }`}>
                      {item.deficit_to_buy} {item.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                      {item.estimated_price_per_unit.toLocaleString('uz-UZ')} so‘m/{item.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {item.estimated_total_cost.toLocaleString('uz-UZ')} so‘m
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* Grid: 3. Ertangi Kun Ombor Tayyorligi */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>3. Ertangi Kun Ombor Tayyorligi</span>
          </h2>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
              Yetarli: {sufficientCount}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200">
              Kam / Defitsit: {lowOrCriticalCount}
            </span>
          </div>
        </div>

        {tomorrowReadiness.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
            Ertangi reja va texkartalar bo‘yicha mahsulot sarfi hali hisoblanmadi.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500 font-medium">
                  <th className="py-3 px-4 font-medium">Mahsulot nomi</th>
                  <th className="py-3 px-4 font-medium text-right">Hozirgi qoldiq</th>
                  <th className="py-3 px-4 font-medium text-right">Ertangi sarf (Reja)</th>
                  <th className="py-3 px-4 font-medium text-right">Keyingi qoldiq</th>
                  <th className="py-3 px-4 font-medium text-right">Kamomad</th>
                  <th className="py-3 px-4 font-medium text-center">Holat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tomorrowReadiness.map((row) => {
                  const uLabel = formatMeasurementUnit(row.unit);
                  return (
                    <tr key={row.ingredient_id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-semibold text-slate-900">{row.name}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.current_stock} {uLabel}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-indigo-700 font-semibold">
                        {row.needed_quantity} {uLabel}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                          row.remaining_after < 0 ? 'text-rose-600' : 'text-slate-700'
                        }`}
                      >
                        {row.remaining_after} {uLabel}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-rose-600">
                        {row.deficit_quantity > 0 ? `${row.deficit_quantity} ${uLabel}` : '—'}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {row.status === 'critical' ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            Kam (Xarid kerak)
                          </span>
                        ) : row.status === 'low' ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            Kamayib bormoqda
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Yetarli
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
