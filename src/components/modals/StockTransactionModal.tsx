import React, { useState, useMemo, useEffect } from 'react';
import {
  InventoryItem,
  UserRole,
  CustomInventoryCategory,
  MeasurementUnit,
} from '../../types';
import { X, ArrowDownRight, ArrowUpRight, ShieldCheck, Tag, Plus } from 'lucide-react';
import { generateIdempotencyKey, formatMeasurementUnit } from '../../utils/calculator';

const DEFAULT_CATEGORIES = [
  { id: 'meat', label: 'Go‘sht' },
  { id: 'grains', label: 'Don & Guruch' },
  { id: 'vegetables', label: 'Sabzavot' },
  { id: 'oil', label: 'Yog‘lar' },
  { id: 'spices', label: 'Ziravor' },
  { id: 'dairy', label: 'Sut mahsulotlari' },
  { id: 'packaging', label: 'Qadoqlash' },
];

interface StockTransactionModalProps {
  isOpen: boolean;
  mode: 'receipt' | 'usage'; // receipt = kirim, usage = sarf chiqimi
  onClose: () => void;
  inventory: InventoryItem[];
  customCategories?: CustomInventoryCategory[];
  currentRole: UserRole;
  onExecuteTransaction: (params: {
    itemId: string;
    quantity: number;
    unitPrice?: number;
    expiryDate?: string;
    notes?: string;
    idempotencyKey: string;
  }) => void;
  onSaveInventoryCategory?: (category: CustomInventoryCategory) => Promise<void> | void;
  onSaveInventoryItem?: (item: InventoryItem, isNew: boolean) => Promise<void> | void;
}

export const StockTransactionModal: React.FC<StockTransactionModalProps> = ({
  isOpen,
  mode,
  onClose,
  inventory,
  customCategories = [],
  currentRole,
  onExecuteTransaction,
  onSaveInventoryCategory,
  onSaveInventoryItem,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedItemId, setSelectedItemId] = useState(inventory[0]?.id || '');
  const [quantity, setQuantity] = useState<number>(10);
  const [unitPrice, setUnitPrice] = useState<number>(
    inventory[0]?.avg_purchase_price || 0
  );
  const [notes, setNotes] = useState('');

  // Inline category creation state (Manager/Admin)
  const [showNewCategoryBox, setShowNewCategoryBox] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Inline quick product creation state (when category is new or product isn't listed yet)
  const [showQuickProductBox, setShowQuickProductBox] = useState(false);
  const [quickProdName, setQuickProdName] = useState('');
  const [quickProdUnit, setQuickProdUnit] = useState<MeasurementUnit>('kg');
  const [quickProdCustomUnit, setQuickProdCustomUnit] = useState('');
  const [quickProdMinAlert, setQuickProdMinAlert] = useState<number>(10);
  const [quickProdExpiryDate, setQuickProdExpiryDate] = useState<string>('');
  const [receiptExpiryDate, setReceiptExpiryDate] = useState<string>('');

  const canManageWarehouse =
    currentRole === 'manager' || currentRole === 'admin' || currentRole === 'head_chef';

  const allCategoryOptions = useMemo(() => {
    const customOpts = customCategories
      .filter((c) => c.is_active)
      .map((c) => ({ id: c.name.toLowerCase().replace(/\s+/g, '_'), label: c.name }));
    const merged = [...DEFAULT_CATEGORIES];
    for (const opt of customOpts) {
      if (!merged.some((m) => m.id === opt.id || m.label.toLowerCase() === opt.label.toLowerCase())) {
        merged.push(opt);
      }
    }
    return merged;
  }, [customCategories]);

  const filteredInventory = useMemo(() => {
    if (selectedCategory === 'all') return inventory;
    return inventory.filter((item) => item.category === selectedCategory);
  }, [inventory, selectedCategory]);

  // Keep selectedItemId synced when modal opens, inventory loads, or category filter changes
  useEffect(() => {
    if (!isOpen) return;
    if (filteredInventory.length === 0) {
      setSelectedItemId('');
      return;
    }
    const currentStillValid = filteredInventory.some((i) => i.id === selectedItemId);
    if (!currentStillValid) {
      const first = filteredInventory[0];
      setSelectedItemId(first.id);
      setUnitPrice(first.avg_purchase_price);
    }
  }, [isOpen, filteredInventory, selectedItemId]);

  if (!isOpen) return null;

  const selectedItem =
    filteredInventory.find((i) => i.id === selectedItemId) || filteredInventory[0];
  const activeUnitLabel = selectedItem
    ? formatMeasurementUnit(selectedItem.unit, selectedItem.custom_unit_label)
    : 'birlik';
  const selectedCategoryLabel =
    allCategoryOptions.find((c) => c.id === selectedCategory)?.label || selectedCategory;

  const handleCategoryChange = (catId: string) => {
    setSelectedCategory(catId);
    const matching = catId === 'all' ? inventory : inventory.filter((i) => i.category === catId);
    if (matching.length > 0) {
      setSelectedItemId(matching[0].id);
      setUnitPrice(matching[0].avg_purchase_price);
    } else {
      setSelectedItemId('');
    }
  };

  const handleItemChange = (id: string) => {
    setSelectedItemId(id);
    const item = inventory.find((i) => i.id === id);
    if (item) {
      setUnitPrice(item.avg_purchase_price);
    }
  };

  const handleCreateCategory = async () => {
    const trimmed = newCatName.trim();
    if (!trimmed || !onSaveInventoryCategory) return;

    const newCat: CustomInventoryCategory = {
      id: `icat_${Date.now()}`,
      name: trimmed,
      description: newCatDesc.trim() || undefined,
      is_active: true,
      created_at: new Date().toISOString().replace('T', ' ').slice(0, 16),
    };

    await onSaveInventoryCategory(newCat);
    const createdSlug = trimmed.toLowerCase().replace(/\s+/g, '_');
    setSelectedCategory(createdSlug);
    setNewCatName('');
    setNewCatDesc('');
    setShowNewCategoryBox(false);
  };

  const handleCreateQuickProduct = async () => {
    const trimmedName = quickProdName.trim();
    if (!trimmedName || !onSaveInventoryItem) return;

    const targetCategory =
      selectedCategory !== 'all'
        ? selectedCategory
        : allCategoryOptions[0]?.id || 'meat';

    const newItem: InventoryItem = {
      id: `inv_${Date.now()}`,
      name: trimmedName,
      category: targetCategory,
      current_stock: 0,
      unit: quickProdUnit,
      custom_unit_label:
        quickProdUnit === 'other' ? quickProdCustomUnit.trim() || 'birlik' : undefined,
      min_stock_alert: Math.max(0, quickProdMinAlert),
      avg_purchase_price: Math.max(0, unitPrice || 0),
      last_received_at: new Date().toISOString().replace('T', ' ').slice(0, 16),
      expiry_date: quickProdExpiryDate.trim() || undefined,
    };

    await onSaveInventoryItem(newItem, true);
    setSelectedItemId(newItem.id);
    setUnitPrice(newItem.avg_purchase_price);
    setQuickProdName('');
    setQuickProdCustomUnit('');
    setQuickProdExpiryDate('');
    setShowQuickProductBox(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemId || quantity <= 0) return;

    const prefix = mode === 'receipt' ? 'PURCHASE_RECEIPT' : 'PRODUCTION_USAGE';
    const idempotencyKey = generateIdempotencyKey(prefix, `${selectedItemId}_${Date.now()}`);

    onExecuteTransaction({
      itemId: selectedItemId,
      quantity,
      unitPrice: mode === 'receipt' ? unitPrice : undefined,
      expiryDate: mode === 'receipt' ? receiptExpiryDate.trim() || undefined : undefined,
      notes,
      idempotencyKey,
    });

    setReceiptExpiryDate('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto border border-slate-200 shadow-xl">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
          <div className="flex items-center gap-2 min-w-0">
            {mode === 'receipt' ? (
              <ArrowDownRight className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <ArrowUpRight className="w-5 h-5 text-amber-600 shrink-0" />
            )}
            <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {mode === 'receipt' ? 'Omborga Kirim Qilish' : 'Oshxona Sarfini Tasdiqlash'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Oynani yopish"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 text-xs">
          {/* Kategoriya tanlash va Manager/Oshpaz tomonidan yangi kategoriya yaratish */}
          {mode === 'receipt' && canManageWarehouse && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="stock-modal-category" className="font-medium text-slate-700">
                  Kategoriya
                </label>
                {onSaveInventoryCategory && (
                  <button
                    type="button"
                    onClick={() => setShowNewCategoryBox((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 transition-colors"
                  >
                    <Tag className="w-3 h-3" />
                    <span>{showNewCategoryBox ? 'Yopish' : '+ Yangi kategoriya'}</span>
                  </button>
                )}
              </div>

              <select
                id="stock-modal-category"
                value={selectedCategory}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-900 text-xs"
              >
                <option value="all">Barcha kategoriyalar ({inventory.length})</option>
                {allCategoryOptions.map((cat) => {
                  const count = inventory.filter((i) => i.category === cat.id).length;
                  return (
                    <option key={cat.id} value={cat.id}>
                      {cat.label} ({count})
                    </option>
                  );
                })}
              </select>

              {showNewCategoryBox && onSaveInventoryCategory && (
                <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2">
                  <div className="text-[11px] font-semibold text-indigo-900">
                    Yangi ombor kategoriyasi yaratish
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      aria-label="Yangi kategoriya nomi"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateCategory();
                        }
                      }}
                      placeholder="Masalan: Ichimliklar, Konservalar..."
                      className="w-full px-2.5 py-1.5 border border-indigo-200 rounded-lg bg-white text-slate-900 text-xs"
                    />
                    <input
                      type="text"
                      aria-label="Kategoriya izohi"
                      value={newCatDesc}
                      onChange={(e) => setNewCatDesc(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateCategory();
                        }
                      }}
                      placeholder="Izoh (ixtiyoriy)..."
                      className="w-full px-2.5 py-1.5 border border-indigo-200 rounded-lg bg-white text-slate-900 text-xs"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewCategoryBox(false)}
                      className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                    >
                      Bekor
                    </button>
                    <button
                      type="button"
                      disabled={!newCatName.trim()}
                      onClick={handleCreateCategory}
                      className="px-3 py-1 text-[11px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg"
                    >
                      Kategoriyani saqlash
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Xomashyoni tanlash */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="stock-modal-item" className="font-medium text-slate-700">
                Xomashyoni tanlang *
              </label>
              {mode === 'receipt' && canManageWarehouse && onSaveInventoryItem && (
                <button
                  type="button"
                  onClick={() => setShowQuickProductBox((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>{showQuickProductBox ? 'Yopish' : 'Yangi xomashyo'}</span>
                </button>
              )}
            </div>

            {filteredInventory.length > 0 ? (
              <select
                id="stock-modal-item"
                value={selectedItemId}
                onChange={(e) => handleItemChange(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-900 text-xs"
              >
                {filteredInventory.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} (Hozirgi qoldiq: {i.current_stock}{' '}
                    {formatMeasurementUnit(i.unit, i.custom_unit_label)})
                  </option>
                ))}
              </select>
            ) : (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 flex items-center justify-between gap-2">
                <span>“{selectedCategoryLabel}” kategoriyasida hali mahsulot yo‘q.</span>
                {mode === 'receipt' && canManageWarehouse && onSaveInventoryItem && (
                  <button
                    type="button"
                    onClick={() => setShowQuickProductBox(true)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md shrink-0"
                  >
                    + Mahsulot qo‘shish
                  </button>
                )}
              </div>
            )}

            {showQuickProductBox && mode === 'receipt' && canManageWarehouse && onSaveInventoryItem && (
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2">
                <div className="text-[11px] font-semibold text-emerald-900">
                  “{selectedCategory === 'all' ? allCategoryOptions[0]?.label || 'Go‘sht' : selectedCategoryLabel}” kategoriyasiga yangi mahsulot
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    aria-label="Yangi xomashyo nomi"
                    value={quickProdName}
                    onChange={(e) => setQuickProdName(e.target.value)}
                    placeholder="Nomi (masalan: Cola 1.5L)"
                    className="sm:col-span-2 px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-900 text-xs"
                  />
                  <select
                    aria-label="O‘lchov birligi"
                    value={quickProdUnit}
                    onChange={(e) => setQuickProdUnit(e.target.value as MeasurementUnit)}
                    className="px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-900 text-xs"
                  >
                    <option value="kg">kg</option>
                    <option value="g">gramm (g)</option>
                    <option value="l">litr (l)</option>
                    <option value="ml">ml</option>
                    <option value="pcs">dona</option>
                    <option value="quti">quti</option>
                    <option value="pachka">pachka</option>
                    <option value="other">boshqa</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {quickProdUnit === 'other' && (
                    <input
                      type="text"
                      aria-label="Maxsus birlik nomi"
                      value={quickProdCustomUnit}
                      onChange={(e) => setQuickProdCustomUnit(e.target.value)}
                      placeholder="Birlik (masalan: banka)"
                      className="px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-900 text-xs"
                    />
                  )}
                  <input
                    type="number"
                    min="0"
                    step="any"
                    aria-label="Minimal chegara"
                    value={quickProdMinAlert}
                    onChange={(e) => setQuickProdMinAlert(parseFloat(e.target.value) || 0)}
                    placeholder="Min. chegara"
                    className="px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-900 font-mono text-xs"
                  />
                  <input
                    type="date"
                    aria-label="Yangi mahsulot yaroqlilik muddati"
                    value={quickProdExpiryDate}
                    onChange={(e) => setQuickProdExpiryDate(e.target.value)}
                    className="px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-900 font-mono text-xs"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowQuickProductBox(false)}
                    className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    Bekor
                  </button>
                  <button
                    type="button"
                    disabled={!quickProdName.trim()}
                    onClick={handleCreateQuickProduct}
                    className="px-3 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg"
                  >
                    Mahsulotni qo‘shish
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-medium text-slate-700 block mb-1">
                {mode === 'receipt' ? 'Qabul miqdori' : 'Chiqim miqdori'} ({activeUnitLabel}) *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={quantity || ''}
                onChange={(e) => setQuantity(parseFloat(e.target.value) || 0)}
                className="w-full px-3 min-h-[40px] border border-slate-200 rounded-lg text-slate-900 font-mono"
              />
            </div>

            {mode === 'receipt' ? (
              <div>
                <label className="font-medium text-slate-700 block mb-1">
                  Partiya xarid narxi (so‘m/{activeUnitLabel})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={unitPrice || ''}
                  onChange={(e) => setUnitPrice(parseInt(e.target.value) || 0)}
                  className="w-full px-3 min-h-[40px] border border-slate-200 rounded-lg text-slate-900 font-mono"
                />
              </div>
            ) : (
              <div>
                <label className="font-medium text-slate-700 block mb-1">Tasdiqlovchi</label>
                <div className="px-3 min-h-[40px] flex items-center bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium">
                  {currentRole === 'head_chef' ? 'Bosh Oshpaz' : 'Menejer'}
                </div>
              </div>
            )}
          </div>

          <div className={mode === 'receipt' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : ''}>
            {mode === 'receipt' && (
              <div>
                <label className="font-medium text-slate-700 block mb-1">Yaroqlilik muddati (ixtiyoriy)</label>
                <input
                  type="date"
                  aria-label="Partiya yaroqlilik muddati"
                  value={receiptExpiryDate}
                  onChange={(e) => setReceiptExpiryDate(e.target.value)}
                  className="w-full px-3 min-h-[40px] border border-slate-200 rounded-lg text-slate-900 font-mono"
                />
              </div>
            )}
            <div>
              <label className="font-medium text-slate-700 block mb-1">Izoh / Hujjat raqami</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={mode === 'receipt' ? "Masalan: Yangi partiya" : "Kunlik sarf izohi"}
                className="w-full px-3 min-h-[40px] border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              disabled={!selectedItemId || quantity <= 0}
              className={`px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors shadow-xs disabled:opacity-50 ${
                mode === 'receipt'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              {mode === 'receipt' ? 'Omborga kirim qilish' : 'Sarfni tasdiqlash'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
