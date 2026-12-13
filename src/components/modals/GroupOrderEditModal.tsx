import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Edit3,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { FoodCalculatorItem, GroupOrder, OrderChannel } from '../../types';
import { normalizeOrderBranchAndChannel } from '../../utils/orderCorrection';

export interface EditedOrderDishRow {
  localKey: string;
  foodId: string;
  foodName: string;
  quantity: number;
  containerType: 'set' | 'single';
}

export interface GroupOrderEditSavePayload {
  orderId: string;
  items: Array<{
    foodId?: string;
    foodName: string;
    quantity: number;
    containerType: 'set' | 'single';
  }>;
  branch: 'osiyo' | 'ishonch';
  channel: OrderChannel;
  groupTitle?: string;
  clientPhone: string;
  clientUsername?: string;
  targetTime: string;
  notes?: string;
}

interface GroupOrderEditModalProps {
  order: GroupOrder;
  foods: FoodCalculatorItem[];
  isSaving: boolean;
  onClose: () => void;
  onSave: (payload: GroupOrderEditSavePayload) => Promise<void> | void;
  onDelete: (orderId: string) => Promise<void> | void;
}

const CHANNEL_OPTIONS: Array<{
  key: OrderChannel;
  branch: 'osiyo' | 'ishonch';
  label: string;
  hint: string;
}> = [
  { key: 'chaka_savdo', branch: 'osiyo', label: 'Osiyo (Chaka)', hint: 'Setli + Bittali' },
  { key: 'ishonch', branch: 'ishonch', label: 'Ishonchli Taom', hint: 'Faqat Bittali' },
  { key: 'lavka', branch: 'osiyo', label: 'Lavka Guruh', hint: 'Faqat Bittali' },
  { key: 'mahalla', branch: 'osiyo', label: 'Mahalla', hint: 'Faqat Bittali' },
];

export const GroupOrderEditModal: React.FC<GroupOrderEditModalProps> = ({
  order,
  foods,
  isSaving,
  onClose,
  onSave,
  onDelete,
}) => {
  const initialPair = normalizeOrderBranchAndChannel(order.branch, order.channel);

  const [branch, setBranch] = useState<'osiyo' | 'ishonch'>(initialPair.branch);
  const [channel, setChannel] = useState<OrderChannel>(initialPair.channel);
  const [groupTitle, setGroupTitle] = useState<string>(order.groupTitle || '');
  const [clientPhone, setClientPhone] = useState<string>(
    order.clientPhone && order.clientPhone !== 'Kiritilmagan' ? order.clientPhone : ''
  );
  const [clientUsername, setClientUsername] = useState<string>(order.clientUsername || '');
  const [targetTime, setTargetTime] = useState<string>(order.targetTime || '');
  const [notes, setNotes] = useState<string>(order.notes || '');

  const [rows, setRows] = useState<EditedOrderDishRow[]>(() =>
    (order.items || []).map((it, idx) => ({
      localKey: `row_${idx}_${it.foodId || it.foodName}`,
      foodId: it.foodId || '',
      foodName: it.foodName,
      quantity: Math.max(1, it.quantity || 1),
      containerType: it.containerType === 'set' ? 'set' : 'single',
    }))
  );

  const [confirmDeleteStep, setConfirmDeleteStep] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const foodById = useMemo(() => {
    const map = new Map<string, FoodCalculatorItem>();
    for (const f of foods) map.set(f.id, f);
    return map;
  }, [foods]);

  // Include today's foods + any legacy/custom dish already on the order
  const dishChoices = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ id: string; name: string; isBitaliOnly: boolean; unitSet: number; unitSingle: number }> = [];
    for (const f of foods) {
      seen.add(f.id);
      list.push({
        id: f.id,
        name: f.food_name,
        isBitaliOnly: Boolean(f.is_bitali_only),
        unitSet: f.unit_price_set || 55000,
        unitSingle: f.unit_price_single || 45000,
      });
    }
    for (const r of rows) {
      if (r.foodId && !seen.has(r.foodId)) {
        seen.add(r.foodId);
        list.push({
          id: r.foodId,
          name: r.foodName,
          isBitaliOnly: r.containerType !== 'set',
          unitSet: 55000,
          unitSingle: 45000,
        });
      }
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [foods, rows]);

  const allowsSetForOrder = branch === 'osiyo' && channel === 'chaka_savdo';

  const handleSelectChannel = (opt: (typeof CHANNEL_OPTIONS)[number]) => {
    setBranch(opt.branch);
    setChannel(opt.key);
    if (opt.branch !== 'osiyo' || opt.key !== 'chaka_savdo') {
      setRows((prev) => prev.map((r) => ({ ...r, containerType: 'single' })));
    }
  };

  const handleDishChange = (localKey: string, selectedId: string) => {
    const chosen = dishChoices.find((d) => d.id === selectedId);
    if (!chosen) return;
    setRows((prev) =>
      prev.map((r) => {
        if (r.localKey !== localKey) return r;
        const nextContainer: 'set' | 'single' =
          allowsSetForOrder && !chosen.isBitaliOnly ? r.containerType : 'single';
        return {
          ...r,
          foodId: chosen.id,
          foodName: chosen.name,
          containerType: nextContainer,
        };
      })
    );
  };

  const handleQuantityChange = (localKey: string, nextQty: number) => {
    const clamped = Math.max(1, Math.min(9999, Math.floor(Number(nextQty) || 1)));
    setRows((prev) =>
      prev.map((r) => (r.localKey === localKey ? { ...r, quantity: clamped } : r))
    );
  };

  const handleContainerChange = (localKey: string, nextContainer: 'set' | 'single') => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.localKey !== localKey) return r;
        const foodMeta = foodById.get(r.foodId);
        if (nextContainer === 'set' && (!allowsSetForOrder || foodMeta?.is_bitali_only)) {
          return { ...r, containerType: 'single' };
        }
        return { ...r, containerType: nextContainer };
      })
    );
  };

  const handleAddRow = () => {
    setValidationError(null);
    const firstFood = dishChoices[0];
    const defaultId = firstFood?.id || '';
    const defaultName = firstFood?.name || 'Ош (Плов)';
    const defaultContainer: 'set' | 'single' =
      allowsSetForOrder && firstFood && !firstFood.isBitaliOnly ? 'set' : 'single';

    setRows((prev) => [
      ...prev,
      {
        localKey: `row_new_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        foodId: defaultId,
        foodName: defaultName,
        quantity: 1,
        containerType: defaultContainer,
      },
    ]);
  };

  const handleRemoveRow = (localKey: string) => {
    setValidationError(null);
    setRows((prev) => prev.filter((r) => r.localKey !== localKey));
  };

  const previewTotals = useMemo(() => {
    let portions = 0;
    let amount = 0;
    for (const r of rows) {
      const f = foodById.get(r.foodId);
      const isSet =
        allowsSetForOrder && !f?.is_bitali_only && r.containerType === 'set';
      const unitPrice = isSet ? (f?.unit_price_set || 55000) : (f?.unit_price_single || 45000);
      portions += r.quantity;
      amount += r.quantity * unitPrice;
    }
    return { portions, amount };
  }, [rows, foodById, allowsSetForOrder]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rows.length === 0) {
      setValidationError('Kamida 1 ta taom qolishi kerak. Agar zakaz xato bo‘lsa, pastdan o‘chirib tashlang.');
      return;
    }
    const invalidRow = rows.find((r) => !r.foodName.trim() || !Number.isFinite(r.quantity) || r.quantity <= 0);
    if (invalidRow) {
      setValidationError('Har bir taom nomi va porsiyasi (1 dan katta) to‘g‘ri kiritilishi kerak.');
      return;
    }
    setValidationError(null);

    await onSave({
      orderId: order.id,
      items: rows.map((r) => ({
        foodId: r.foodId || undefined,
        foodName: r.foodName.trim(),
        quantity: r.quantity,
        containerType: allowsSetForOrder ? r.containerType : 'single',
      })),
      branch,
      channel,
      groupTitle: channel === 'lavka' ? groupTitle.trim() : undefined,
      clientPhone: clientPhone.trim() || 'Kiritilmagan',
      clientUsername: clientUsername.replace(/^@/, '').trim() || undefined,
      targetTime: targetTime.trim() || order.targetTime,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-order-edit-title"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-t-3xl sm:rounded-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Mobile drag affordance */}
        <div className="w-10 h-1.5 bg-slate-700 rounded-full mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Edit3 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="group-order-edit-title" className="font-bold text-sm text-white truncate">
                {order.orderNumber} — Qo‘lda Tuzatish
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Qoldiqlar va Peresipka avtomatik qayta hisoblanadi
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Oynani yopish"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3.5">
          {/* Original Telegram Raw Message Preview */}
          {order.rawText && (
            <details className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs">
              <summary className="cursor-pointer font-semibold text-slate-300 select-none flex items-center justify-between">
                <span>📩 Telegramdan kelgan asl xabar</span>
                <span className="text-[10px] text-amber-400">Ochish</span>
              </summary>
              <pre className="mt-2 pt-2 border-t border-slate-800 text-[11px] text-slate-300 font-mono whitespace-pre-wrap break-words leading-relaxed">
                {order.rawText}
              </pre>
            </details>
          )}

          {/* Branch & Channel Selector */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Filial va Yo‘nalish
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {CHANNEL_OPTIONS.map((opt) => {
                const active = channel === opt.key && branch === opt.branch;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleSelectChannel(opt)}
                    className={`min-h-[44px] px-2.5 py-1.5 rounded-xl border text-left transition-all ${
                      active
                        ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-bold leading-tight">{opt.label}</div>
                    <div className="text-[10px] opacity-75">{opt.hint}</div>
                  </button>
                );
              })}
            </div>

            {channel === 'lavka' && (
              <input
                type="text"
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="Lavka filial nomi (masalan: Farxadskiy)"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            )}
          </div>

          {/* Dishes & Quantities Editor */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Taomlar va Porsiyalar ({rows.length} ta)
              </label>
              <span className="text-[11px] font-bold text-emerald-400">
                Jami: {previewTotals.portions} ta
              </span>
            </div>

            <div className="space-y-2">
              {rows.map((row, idx) => {
                const foodMeta = foodById.get(row.foodId);
                const isSetLockedOff = !allowsSetForOrder || Boolean(foodMeta?.is_bitali_only);

                return (
                  <div
                    key={row.localKey}
                    className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-slate-500 w-4 shrink-0">
                        {idx + 1}.
                      </span>
                      <select
                        aria-label={`${idx + 1}-taom nomi`}
                        value={row.foodId}
                        onChange={(e) => handleDishChange(row.localKey, e.target.value)}
                        className="flex-1 min-h-[44px] bg-slate-900 border border-slate-800 rounded-xl px-2.5 text-xs font-semibold text-white focus:outline-none focus:border-amber-500"
                      >
                        {dishChoices.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}{d.isBitaliOnly ? ' (Faqat Bittali)' : ''}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => handleRemoveRow(row.localKey)}
                        disabled={rows.length <= 1 || isSaving}
                        aria-label={`${row.foodName} taomini olib tashlash`}
                        title={rows.length <= 1 ? 'Oxirgi taomni o‘chirish uchun zakazni o‘chiring' : 'Taomni olib tashlash'}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 border border-rose-500/30 disabled:opacity-30 transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pl-6">
                      {/* Container toggle */}
                      <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
                        <button
                          type="button"
                          disabled={isSetLockedOff}
                          onClick={() => handleContainerChange(row.localKey, 'set')}
                          className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold transition-all ${
                            !isSetLockedOff && row.containerType === 'set'
                              ? 'bg-purple-600 text-white'
                              : 'text-slate-400 disabled:opacity-30'
                          }`}
                        >
                          Setli
                        </button>
                        <button
                          type="button"
                          onClick={() => handleContainerChange(row.localKey, 'single')}
                          className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold transition-all ${
                            isSetLockedOff || row.containerType === 'single'
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-400'
                          }`}
                        >
                          Bittali
                        </button>
                      </div>

                      {/* Touch Stepper - [qty] + */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleQuantityChange(row.localKey, Math.max(1, row.quantity - 1))}
                          disabled={row.quantity <= 1 || isSaving}
                          aria-label={`${row.foodName} sonini kamaytirish`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 disabled:opacity-30"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          aria-label={`${row.foodName} porsiya soni`}
                          value={row.quantity}
                          onChange={(e) => handleQuantityChange(row.localKey, parseInt(e.target.value, 10))}
                          className="w-16 min-h-[44px] text-center bg-slate-900 border border-slate-700 rounded-xl text-sm font-black text-white focus:outline-none focus:border-amber-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleQuantityChange(row.localKey, row.quantity + 1)}
                          disabled={isSaving}
                          aria-label={`${row.foodName} sonini oshirish`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleAddRow}
              disabled={isSaving || dishChoices.length === 0}
              className="w-full min-h-[44px] rounded-xl border border-dashed border-amber-500/40 bg-amber-500/5 hover:bg-amber-500/15 text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
              <span>Taom qo‘shish</span>
            </button>
          </div>

          {/* Optional Metadata Inputs */}
          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800">
            <div>
              <label className="text-[10px] font-semibold text-slate-400">Telefon</label>
              <input
                type="text"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="90 123 45 67"
                className="w-full mt-1 min-h-[40px] bg-slate-950 border border-slate-800 rounded-xl px-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold text-slate-400">Vaqt</label>
              <input
                type="text"
                value={targetTime}
                onChange={(e) => setTargetTime(e.target.value)}
                placeholder="12:30"
                className="w-full mt-1 min-h-[40px] bg-slate-950 border border-slate-800 rounded-xl px-2.5 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="col-span-2">
              <label className="text-[10px] font-semibold text-slate-400">Izoh / Mijoz</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Qo‘shimcha izoh yoki manzil..."
                className="w-full mt-1 min-h-[40px] bg-slate-950 border border-slate-800 rounded-xl px-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {validationError && (
            <div className="bg-rose-950/70 border border-rose-500/50 rounded-xl p-2.5 text-xs text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}
        </div>

        {/* Pinned Thumb-Zone Footer */}
        <div className="px-4 py-3 bg-slate-950/95 border-t border-slate-800 space-y-2 shrink-0">
          {/* Live recalculation summary */}
          <div className="flex items-center justify-between text-xs px-1">
            <span className="text-slate-400">
              Yangi jami: <strong className="text-white">{previewTotals.portions} porsiya</strong>
            </span>
            <span className="font-mono font-bold text-amber-300">
              {previewTotals.amount.toLocaleString('uz-UZ')} so‘m
            </span>
          </div>

          {confirmDeleteStep ? (
            <div className="bg-rose-950/60 border border-rose-500/50 rounded-xl p-2.5 space-y-2">
              <p className="text-[11px] font-semibold text-rose-200 leading-snug">
                Ushbu xato zakaz butunlay o‘chirilsinmi? Ayirilgan barcha taomlar qoldiqqa qaytariladi.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteStep(false)}
                  disabled={isSaving}
                  className="min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
                >
                  Bekor qilish
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(order.id)}
                  disabled={isSaving}
                  className="min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Ha, o‘chirilsin</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteStep(true)}
                disabled={isSaving}
                aria-label="Xato zakazni o‘chirish"
                className="min-h-[48px] px-3 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 border border-rose-500/35 text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>O‘chirish</span>
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="flex-1 min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md shadow-amber-500/20 flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all disabled:opacity-40"
              >
                <Check className="w-4 h-4" />
                <span>{isSaving ? 'Saqlanmoqda...' : 'Saqlash va Hisobni Yangilash'}</span>
              </button>
            </div>
          )}
        </div>
      </form>
    </div>
  );
};
