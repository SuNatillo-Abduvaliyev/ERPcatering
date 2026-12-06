import React, { useState, useMemo } from 'react';
import {
  InventoryItem,
  UserRole,
  MeasurementUnit,
  CustomInventoryCategory,
  KitchenUsageReport,
} from '../../types';
import {
  Boxes,
  ArrowDownRight,
  ArrowUpRight,
  AlertTriangle,
  Search,
  CheckCircle2,
  FileSpreadsheet,
  BarChart3,
  TrendingDown,
  TrendingUp,
  SlidersHorizontal,
  Info,
  ChevronDown,
  ChevronUp,
  Plus,
  Pencil,
  Tag,
  ClipboardCheck,
  RotateCcw,
  X,
  Clock,
} from 'lucide-react';
import {
  formatMeasurementUnit,
  convertUnit,
  evaluateInventoryExpiryStatus,
  getExpiringInventoryAlerts,
} from '../../utils/calculator';
import { getTashkentDateKey } from '../../utils/tashkentTime';

interface InventoryViewProps {
  inventory: InventoryItem[];
  customCategories?: CustomInventoryCategory[];
  usageReports?: KitchenUsageReport[];
  currentRole: UserRole;
  onOpenReceiptModal: () => void;
  onOpenUsageModal: () => void;
  onImportExcel: () => void;
  onSaveInventoryItem?: (item: InventoryItem, isNew: boolean) => void;
  onSaveInventoryCategory?: (category: CustomInventoryCategory) => void;
  onApproveUsageReport?: (reportId: string) => Promise<void> | void;
  onReturnUsageReport?: (reportId: string, comment: string) => Promise<void> | void;
}

const DEFAULT_CATEGORIES = [
  { id: 'meat', label: 'Go‘sht' },
  { id: 'grains', label: 'Don & Guruch' },
  { id: 'vegetables', label: 'Sabzavot' },
  { id: 'oil', label: 'Yog‘lar' },
  { id: 'spices', label: 'Ziravor' },
  { id: 'dairy', label: 'Sut mahsulotlari' },
  { id: 'packaging', label: 'Qadoqlash' },
];

export const InventoryView: React.FC<InventoryViewProps> = ({
  inventory,
  customCategories = [],
  usageReports = [],
  currentRole,
  onOpenReceiptModal,
  onOpenUsageModal,
  onImportExcel,
  onSaveInventoryItem,
  onSaveInventoryCategory,
  onApproveUsageReport,
  onReturnUsageReport,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Chart configuration state
  const [chartViewMode, setChartViewMode] = useState<'vertical' | 'horizontal'>('vertical');
  const [chartFilter, setChartFilter] = useState<'all' | 'deficit' | 'safe'>('all');
  const [chartSort, setChartSort] = useState<'deficit_first' | 'ratio_asc' | 'name'>('deficit_first');
  const [isChartCollapsed, setIsChartCollapsed] = useState(false);
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);

  // Custom Category panel state (1.3)
  const [showNewCategoryForm, setShowNewCategoryForm] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Create / Edit Inventory Product Modal state (1.3)
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('meat');
  const [prodUnit, setProdUnit] = useState<MeasurementUnit>('kg');
  const [prodCustomUnitLabel, setProdCustomUnitLabel] = useState('');
  const [prodPackSize, setProdPackSize] = useState<number>(0);
  const [prodPackUnit, setProdPackUnit] = useState<MeasurementUnit>('g');
  const [prodPrice, setProdPrice] = useState<number>(0);
  const [prodStock, setProdStock] = useState<number>(0);
  const [prodMinAlert, setProdMinAlert] = useState<number>(10);
  const [prodExpiryDate, setProdExpiryDate] = useState<string>('');
  const [prodLastReceivedAt, setProdLastReceivedAt] = useState<string>(
    getTashkentDateKey()
  );
  const [prodStockStatus, setProdStockStatus] = useState<'normal' | 'use_soon' | 'expired' | 'out_of_stock'>('normal');

  // Chef Usage Report Review state (1.4)
  const [processingReportId, setProcessingReportId] = useState<string | null>(null);
  const [returnComments, setReturnComments] = useState<Record<string, string>>({});

  const isManagerOrAdmin = currentRole === 'admin' || currentRole === 'manager';
  const canEditInventory = isManagerOrAdmin || currentRole === 'head_chef';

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

  const openCreateProductModal = () => {
    setEditingItemId(null);
    setProdName('');
    setProdCategory(allCategoryOptions[0]?.id || 'meat');
    setProdUnit('kg');
    setProdCustomUnitLabel('');
    setProdPackSize(0);
    setProdPackUnit('g');
    setProdPrice(0);
    setProdStock(0);
    setProdMinAlert(10);
    setProdExpiryDate('');
    setProdLastReceivedAt(getTashkentDateKey());
    setProdStockStatus('normal');
    setProductModalOpen(true);
  };

  const openEditProductModal = (item: InventoryItem) => {
    setEditingItemId(item.id);
    setProdName(item.name);
    setProdCategory(item.category);
    setProdUnit(item.unit);
    setProdCustomUnitLabel(item.custom_unit_label || '');
    setProdPackSize(item.pack_size || 0);
    setProdPackUnit(item.pack_unit || 'g');
    setProdPrice(item.avg_purchase_price);
    setProdStock(item.current_stock);
    setProdMinAlert(item.min_stock_alert);
    setProdExpiryDate(item.expiry_date || '');
    setProdLastReceivedAt((item.last_received_at || new Date().toISOString()).slice(0, 10));
    setProdStockStatus(item.stock_status || 'normal');
    setProductModalOpen(true);
  };

  const handleSaveProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || !onSaveInventoryItem) return;
    const isNew = !editingItemId;
    const existing = editingItemId ? inventory.find((i) => i.id === editingItemId) : undefined;
    const isPack = prodUnit === 'quti' || prodUnit === 'pachka' || prodUnit === 'other';

    const itemPayload: InventoryItem = {
      id: editingItemId || `inv_${Date.now()}`,
      name: prodName.trim(),
      category: prodCategory,
      current_stock: Math.max(0, prodStock),
      unit: prodUnit,
      custom_unit_label: prodUnit === 'other' ? prodCustomUnitLabel.trim() || 'birlik' : undefined,
      pack_size: isPack && prodPackSize > 0 ? prodPackSize : undefined,
      pack_unit: isPack && prodPackSize > 0 ? prodPackUnit : undefined,
      min_stock_alert: Math.max(0, prodMinAlert),
      avg_purchase_price: Math.max(0, prodPrice),
      last_received_at: prodLastReceivedAt || existing?.last_received_at || new Date().toISOString().replace('T', ' ').slice(0, 16),
      expiry_date: prodExpiryDate.trim() || undefined,
      stock_status: prodStockStatus,
      shelf_life_days: existing?.shelf_life_days,
    };

    onSaveInventoryItem(itemPayload, isNew);
    setProductModalOpen(false);
  };

  const handleCreateInventoryCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim() || !onSaveInventoryCategory) return;
    const newCat: CustomInventoryCategory = {
      id: `icat_${Date.now()}`,
      name: newCatName.trim(),
      description: newCatDesc.trim() || undefined,
      is_active: true,
      created_at: new Date().toISOString().replace('T', ' ').slice(0, 16),
    };
    onSaveInventoryCategory(newCat);
    setNewCatName('');
    setNewCatDesc('');
    setShowNewCategoryForm(false);
  };

  const handleApproveReportClick = async (reportId: string) => {
    if (!onApproveUsageReport || processingReportId) return;
    setProcessingReportId(reportId);
    try {
      await onApproveUsageReport(reportId);
    } finally {
      setProcessingReportId(null);
    }
  };

  const handleReturnReportClick = async (reportId: string) => {
    const comment = (returnComments[reportId] || '').trim();
    if (!onReturnUsageReport || !comment || processingReportId) return;
    setProcessingReportId(reportId);
    try {
      await onReturnUsageReport(reportId, comment);
      setReturnComments((prev) => ({ ...prev, [reportId]: '' }));
    } finally {
      setProcessingReportId(null);
    }
  };

  // Filtered table items
  const filteredItems = inventory.filter((item) => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const totalWarehouseValue = inventory.reduce(
    (sum, item) => sum + item.current_stock * item.avg_purchase_price,
    0
  );
  const lowStockCount = inventory.filter((i) => i.current_stock <= i.min_stock_alert).length;
  const safeStockCount = inventory.length - lowStockCount;
  const expiringAlerts = useMemo(() => getExpiringInventoryAlerts(inventory), [inventory]);

  // Chart items with stock vs safety calculations
  const chartItems = useMemo(() => {
    let list = inventory.map((item) => {
      const diff = item.current_stock - item.min_stock_alert;
      const ratio = item.min_stock_alert > 0 ? (item.current_stock / item.min_stock_alert) * 100 : 100;
      const isDeficit = item.current_stock <= item.min_stock_alert;
      const deficitAmount = isDeficit ? Math.abs(diff) : 0;
      return {
        ...item,
        diff,
        ratio,
        isDeficit,
        deficitAmount,
      };
    });

    // Category filter
    if (selectedCategory !== 'all') {
      list = list.filter((i) => i.category === selectedCategory);
    }

    // Chart specific filter
    if (chartFilter === 'deficit') {
      list = list.filter((i) => i.isDeficit);
    } else if (chartFilter === 'safe') {
      list = list.filter((i) => !i.isDeficit);
    }

    // Sorting
    if (chartSort === 'deficit_first') {
      // Show most deficient first (most negative diff)
      list.sort((a, b) => a.diff - b.diff);
    } else if (chartSort === 'ratio_asc') {
      list.sort((a, b) => a.ratio - b.ratio);
    } else if (chartSort === 'name') {
      list.sort((a, b) => a.name.localeCompare(b.name, 'uz'));
    }

    return list;
  }, [inventory, selectedCategory, chartFilter, chartSort]);

  // Max value for scaling the bar chart
  const maxStockVal = useMemo(() => {
    if (chartItems.length === 0) return 50;
    const peak = Math.max(
      ...chartItems.map((i) => Math.max(i.current_stock, i.min_stock_alert))
    );
    // Round up to nice number
    const magnitude = Math.pow(10, Math.floor(Math.log10(peak || 1)));
    return Math.ceil(peak / magnitude) * magnitude * 1.15;
  }, [chartItems]);

  const hoveredItem = useMemo(
    () => chartItems.find((i) => i.id === hoveredItemId) || null,
    [chartItems, hoveredItemId]
  );

  // SVG Chart Geometry
  const groupWidth = 84;
  const paddingLeft = 55;
  const paddingRight = 35;
  const chartHeight = 190;
  const chartTop = 32;
  const chartBottom = chartTop + chartHeight;
  const svgTotalHeight = 310;
  const svgTotalWidth = Math.max(780, paddingLeft + chartItems.length * groupWidth + paddingRight);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Ombor va Xomashyo
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Qoldiqlar, xarid narxlari va yaroqlilik nazorati
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:flex-wrap">
          {canEditInventory && onSaveInventoryItem && (
            <button
              type="button"
              onClick={openCreateProductModal}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Yangi mahsulot</span>
            </button>
          )}

          {canEditInventory && onSaveInventoryCategory && (
            <button
              type="button"
              onClick={() => setShowNewCategoryForm((prev) => !prev)}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors shadow-xs"
            >
              <Tag className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Kategoriya</span>
            </button>
          )}

          <button
            type="button"
            onClick={onImportExcel}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors shadow-xs"
            title="Boshlang‘ich qoldiqlarni Excel orqali yuklash"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Excel import</span>
          </button>

          {canEditInventory && (
            <button
              type="button"
              onClick={onOpenReceiptModal}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors shadow-xs"
            >
              <ArrowDownRight className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Kirim qilish</span>
            </button>
          )}

          {(currentRole === 'admin' || currentRole === 'head_chef') && (
            <button
              type="button"
              onClick={onOpenUsageModal}
              className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-slate-700 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors shadow-xs"
              title="Faqat Bosh Oshpaz tasdig‘i bilan xomashyo hisobdan chiqariladi"
            >
              <ArrowUpRight className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Sarfni tasdiqlash</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Custom Category Creation Panel (1.3) */}
      {showNewCategoryForm && canEditInventory && onSaveInventoryCategory && (
        <form
          onSubmit={handleCreateInventoryCategory}
          className="bg-white border border-indigo-200 rounded-xl p-4 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
        >
          <div className="flex-1">
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">
              Yangi mahsulot kategoriyasi nomi *
            </label>
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Masalan: Konservalar, Ichimliklar, Non mahsulotlari..."
              className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg text-slate-900"
              required
            />
          </div>
          <div className="flex-1">
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">
              Izoh (ixtiyoriy)
            </label>
            <input
              type="text"
              value={newCatDesc}
              onChange={(e) => setNewCatDesc(e.target.value)}
              placeholder="Qisqacha izoh..."
              className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg text-slate-900"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
            >
              Saqlash
            </button>
            <button
              type="button"
              onClick={() => setShowNewCategoryForm(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
            >
              Bekor
            </button>
          </div>
        </form>
      )}

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="text-xs text-slate-500 font-medium">Jami mahsulot turlari</div>
          <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {inventory.length} <span className="text-xs font-normal text-slate-500">nomda</span>
          </div>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="text-xs text-slate-500 font-medium">Ombordagi xomashyo qiymati</div>
          <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {Math.round(totalWarehouseValue).toLocaleString('uz-UZ')}{' '}
            <span className="text-xs font-normal text-slate-500">so‘m</span>
          </div>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="text-xs text-slate-500 font-medium">Xavfli holatdagi xomashyolar (Defitsit)</div>
          <div className="text-xl font-bold text-rose-600 font-mono tabular-nums mt-1 flex items-center gap-2">
            <span>{lowStockCount} ta</span>
            {lowStockCount > 0 ? (
              <span className="text-xs font-normal text-rose-600 font-sans bg-rose-50 px-2 py-0.5 rounded-md">
                Xarid talab etiladi
              </span>
            ) : (
              <span className="text-xs font-normal text-emerald-600 font-sans bg-emerald-50 px-2 py-0.5 rounded-md">
                Barcha zaxiralar xavfsiz
              </span>
            )}
          </div>
        </div>
      </div>

      {/* BAR CHART SECTION: Stock Level vs Safety Stock Alert */}
      {inventory.length > 0 && (
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Chart Header & Controls */}
        <div className="p-4 sm:p-5 border-b border-slate-100 bg-linear-to-r from-slate-50/60 to-white">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-50 border border-indigo-100 rounded-xl text-indigo-600">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Qoldiqlar va Xavfsiz Zahira Tahlili
                </h2>
              </div>
            </div>

            {/* View Mode & Filter Controls */}
            <div className="flex items-center gap-2 flex-wrap">
              {/* Vertical / Horizontal view toggle */}
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setChartViewMode('vertical')}
                  className={`px-3 py-1.5 rounded-md transition-all ${
                    chartViewMode === 'vertical'
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Vertikal Ustunlar
                </button>
                <button
                  type="button"
                  onClick={() => setChartViewMode('horizontal')}
                  className={`px-3 py-1.5 rounded-md transition-all ${
                    chartViewMode === 'horizontal'
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Gorizontal Tahlil
                </button>
              </div>

              {/* Chart Filter */}
              <select
                value={chartFilter}
                onChange={(e) => setChartFilter(e.target.value as 'all' | 'deficit' | 'safe')}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
              >
                <option value="all">Barcha mahsulotlar ({inventory.length})</option>
                <option value="deficit">Faqat defitsit / kamomad ({lowStockCount})</option>
                <option value="safe">Faqat xavfsiz zahira ({safeStockCount})</option>
              </select>

              {/* Sort Order */}
              <select
                value={chartSort}
                onChange={(e) => setChartSort(e.target.value as 'deficit_first' | 'ratio_asc' | 'name')}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
              >
                <option value="deficit_first">Kamomad (Farq) bo‘yicha</option>
                <option value="ratio_asc">Zaxira foizi bo‘yicha</option>
                <option value="name">Nomi bo‘yicha (A-Z)</option>
              </select>

              {/* Collapse/Expand Toggle */}
              <button
                type="button"
                onClick={() => setIsChartCollapsed(!isChartCollapsed)}
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                title={isChartCollapsed ? "Grafikni ochish" : "Grafikni yig'ish"}
              >
                {isChartCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Interactive Legend and Summary Chips */}
          {!isChartCollapsed && (
            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-4 flex-wrap">
                <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                  Belgilar:
                </span>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-xs bg-emerald-500 shadow-2xs inline-block" />
                  <span className="text-slate-600">Joriy qoldiq (Xavfsiz / Yetarli)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-xs bg-rose-500 shadow-2xs inline-block" />
                  <span className="text-slate-600">Joriy qoldiq (Kritik defitsit)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-xs bg-slate-400 shadow-2xs inline-block" />
                  <span className="text-slate-600">Xavfsiz chegara (min_stock_alert)</span>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-100 px-2 py-0.5 rounded text-[11px] font-mono font-medium text-slate-700">
                  <span className="text-rose-600 font-bold">-Δ</span> / <span className="text-emerald-600 font-bold">+Δ</span> Farq ko‘rsatkichi
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-slate-500">Filtr natijasi:</span>
                <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-full">
                  {chartItems.length} ta xomashyo
                </span>
                {chartItems.some((i) => i.isDeficit) && (
                  <span className="font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    {chartItems.filter((i) => i.isDeficit).length} ta kamomad
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Chart Content Area */}
        {!isChartCollapsed && (
          <div className="p-5">
            {chartItems.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-xs">
                Ushbu filtr bo‘yicha xomashyo ma’lumotlari topilmadi.
              </div>
            ) : chartViewMode === 'vertical' ? (
              /* ========================================================= */
              /* VERTICAL SVG BAR CHART WITH DUAL BARS & DELTA BADGES      */
              /* ========================================================= */
              <div className="space-y-4">
                {/* Horizontal scrollable chart container */}
                <div className="relative border border-slate-100 rounded-xl bg-slate-50/40 p-3 overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${svgTotalWidth} ${svgTotalHeight}`}
                    className="w-full h-auto min-w-[760px] select-none"
                    style={{ maxHeight: '340px' }}
                  >
                    <defs>
                      {/* Gradient for safe stock */}
                      <linearGradient id="safeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" />
                        <stop offset="100%" stopColor="#059669" />
                      </linearGradient>
                      {/* Gradient for deficit stock */}
                      <linearGradient id="deficitGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#ef4444" />
                        <stop offset="100%" stopColor="#dc2626" />
                      </linearGradient>
                      {/* Gradient for min threshold bar */}
                      <linearGradient id="thresholdGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#94a3b8" />
                        <stop offset="100%" stopColor="#64748b" />
                      </linearGradient>
                    </defs>

                    {/* Y-Axis Grid Lines & Tick Labels */}
                    {[0, 0.25, 0.5, 0.75, 1].map((pct, idx) => {
                      const yPos = chartBottom - pct * chartHeight;
                      const val = Math.round(pct * maxStockVal);
                      return (
                        <g key={idx}>
                          <line
                            x1={paddingLeft}
                            y1={yPos}
                            x2={svgTotalWidth - paddingRight}
                            y2={yPos}
                            stroke="#e2e8f0"
                            strokeWidth="1"
                            strokeDasharray={pct === 0 ? undefined : '3,3'}
                          />
                          <text
                            x={paddingLeft - 8}
                            y={yPos + 3}
                            textAnchor="end"
                            fontSize="10"
                            fill="#64748b"
                            fontFamily="monospace"
                          >
                            {val}
                          </text>
                        </g>
                      );
                    })}

                    {/* Grouped Bars per Item */}
                    {chartItems.map((item, index) => {
                      const groupX = paddingLeft + index * groupWidth;
                      const barWidth = 18;
                      const barGap = 6;

                      // Heights
                      const currentHeight = Math.max(
                        3,
                        (item.current_stock / maxStockVal) * chartHeight
                      );
                      const minHeight = Math.max(
                        3,
                        (item.min_stock_alert / maxStockVal) * chartHeight
                      );

                      const currentY = chartBottom - currentHeight;
                      const minY = chartBottom - minHeight;

                      const isHovered = hoveredItemId === item.id;
                      const isDeficit = item.isDeficit;
                      const diff = item.diff;

                      // Peak Y of the two bars for delta tag positioning
                      const peakY = Math.min(currentY, minY);

                      return (
                        <g
                          key={item.id}
                          className="cursor-pointer transition-opacity"
                          opacity={hoveredItemId && !isHovered ? 0.45 : 1}
                          onMouseEnter={() => setHoveredItemId(item.id)}
                          onMouseLeave={() => setHoveredItemId(null)}
                        >
                          {/* Background hover highlight */}
                          {isHovered && (
                            <rect
                              x={groupX + 4}
                              y={chartTop}
                              width={groupWidth - 8}
                              height={chartHeight + 68}
                              fill="#f1f5f9"
                              rx="8"
                            />
                          )}

                          {/* Bar 1: Current Stock */}
                          <rect
                            x={groupX + 16}
                            y={currentY}
                            width={barWidth}
                            height={currentHeight}
                            rx="3"
                            fill={isDeficit ? 'url(#deficitGrad)' : 'url(#safeGrad)'}
                          />

                          {/* Bar 2: Min Stock Alert */}
                          <rect
                            x={groupX + 16 + barWidth + barGap}
                            y={minY}
                            width={barWidth}
                            height={minHeight}
                            rx="3"
                            fill="url(#thresholdGrad)"
                          />

                          {/* Value labels inside/above bars if height permits */}
                          <text
                            x={groupX + 16 + barWidth / 2}
                            y={currentY - 4}
                            textAnchor="middle"
                            fontSize="9"
                            fontFamily="monospace"
                            fontWeight="600"
                            fill={isDeficit ? '#dc2626' : '#059669'}
                          >
                            {item.current_stock}
                          </text>

                          <text
                            x={groupX + 16 + barWidth + barGap + barWidth / 2}
                            y={minY - 4}
                            textAnchor="middle"
                            fontSize="9"
                            fontFamily="monospace"
                            fontWeight="500"
                            fill="#64748b"
                          >
                            {item.min_stock_alert}
                          </text>

                          {/* Difference (Delta) Badge above the highest bar */}
                          <g transform={`translate(${groupX + 16 + barWidth}, ${peakY - 17})`}>
                            <rect
                              x={-24}
                              y={-9}
                              width={48}
                              height={15}
                              rx="3"
                              fill={isDeficit ? '#fef2f2' : '#f0fdf4'}
                              stroke={isDeficit ? '#fca5a5' : '#86efac'}
                              strokeWidth="1"
                            />
                            <text
                              x={0}
                              y={2}
                              textAnchor="middle"
                              fontSize="9"
                              fontFamily="monospace"
                              fontWeight="700"
                              fill={isDeficit ? '#b91c1c' : '#15803d'}
                            >
                              {diff > 0 ? `+${diff.toFixed(1)}` : diff.toFixed(1)}
                            </text>
                          </g>

                          {/* Item Name (Truncated) & Category below X axis */}
                          <text
                            x={groupX + 16 + barWidth}
                            y={chartBottom + 16}
                            textAnchor="middle"
                            fontSize="10"
                            fontWeight="600"
                            fill="#1e293b"
                          >
                            {item.name.length > 9 ? item.name.slice(0, 8) + '…' : item.name}
                          </text>

                          <text
                            x={groupX + 16 + barWidth}
                            y={chartBottom + 28}
                            textAnchor="middle"
                            fontSize="9"
                            fill="#94a3b8"
                            fontFamily="monospace"
                          >
                            ({item.unit})
                          </text>

                          {/* Status pill under label */}
                          <g transform={`translate(${groupX + 16 + barWidth}, ${chartBottom + 42})`}>
                            <rect
                              x={-26}
                              y={-7}
                              width={52}
                              height={14}
                              rx="4"
                              fill={isDeficit ? '#fee2e2' : '#dcfce7'}
                            />
                            <text
                              x={0}
                              y={3.5}
                              textAnchor="middle"
                              fontSize="8"
                              fontWeight="600"
                              fill={isDeficit ? '#991b1b' : '#166534'}
                            >
                              {isDeficit ? 'DEFITSIT' : 'YETARLI'}
                            </text>
                          </g>
                        </g>
                      );
                    })}

                    {/* Baseline */}
                    <line
                      x1={paddingLeft}
                      y1={chartBottom}
                      x2={svgTotalWidth - paddingRight}
                      y2={chartBottom}
                      stroke="#94a3b8"
                      strokeWidth="1.5"
                    />
                  </svg>
                </div>

                {/* Floating/Bottom Detail Inspection Card for Hovered or Selected Item */}
                {hoveredItem ? (
                  <div className="p-4 bg-slate-900 text-white rounded-xl shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-all">
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2 rounded-lg ${
                          hoveredItem.isDeficit ? 'bg-rose-500/20 text-rose-400' : 'bg-emerald-500/20 text-emerald-400'
                        }`}
                      >
                        {hoveredItem.isDeficit ? (
                          <AlertTriangle className="w-5 h-5" />
                        ) : (
                          <CheckCircle2 className="w-5 h-5" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-white">{hoveredItem.name}</span>
                          <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 capitalize">
                            {hoveredItem.category}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {hoveredItem.isDeficit ? (
                            <span className="text-rose-300 font-medium">
                              Diqqat: Xavfsiz chegaradan {Math.abs(hoveredItem.diff).toFixed(1)} {hoveredItem.unit} kamomad mavjud. Tezkor xarid tavsiya etiladi!
                            </span>
                          ) : (
                            <span className="text-emerald-300 font-medium">
                              Zaxira to‘liq xavfsiz holatda. Qo‘shimcha {hoveredItem.diff.toFixed(1)} {hoveredItem.unit} xavfsizlik buferi mavjud.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-6 text-xs font-mono self-end md:self-center">
                      <div>
                        <div className="text-[10px] text-slate-400 font-sans">Joriy qoldiq</div>
                        <div
                          className={`text-base font-bold tabular-nums ${
                            hoveredItem.isDeficit ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {hoveredItem.current_stock} {hoveredItem.unit}
                        </div>
                      </div>
                      <div className="border-l border-slate-700 pl-4">
                        <div className="text-[10px] text-slate-400 font-sans">Min. chegara</div>
                        <div className="text-base font-bold text-slate-200 tabular-nums">
                          {hoveredItem.min_stock_alert} {hoveredItem.unit}
                        </div>
                      </div>
                      <div className="border-l border-slate-700 pl-4">
                        <div className="text-[10px] text-slate-400 font-sans">Farq (Balans)</div>
                        <div
                          className={`text-base font-bold tabular-nums ${
                            hoveredItem.diff < 0 ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {hoveredItem.diff > 0 ? `+${hoveredItem.diff.toFixed(1)}` : hoveredItem.diff.toFixed(1)}{' '}
                          {hoveredItem.unit}
                        </div>
                      </div>
                      <div className="border-l border-slate-700 pl-4">
                        <div className="text-[10px] text-slate-400 font-sans">Ta'minlanganlik</div>
                        <div className="text-base font-bold text-white tabular-nums">
                          {Math.round(hoveredItem.ratio)}%
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Info className="w-4 h-4 text-slate-400" />
                      <span>
                        Grafikdagi har qanday ustun ustiga sichqonchani olib borib, mahsulotning batafsil zaxira va kamomad tahlilini ko‘rishingiz mumkin.
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      Yashil = Yetarli | Qizil = Defitsit | Kulrang = Min. chegara
                    </span>
                  </div>
                )}
              </div>
            ) : (
              /* ========================================================= */
              /* HORIZONTAL COMPARATIVE BARS VIEW (BATAFSIL TAHLIL)        */
              /* ========================================================= */
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {chartItems.map((item) => {
                    const isDeficit = item.isDeficit;
                    const diff = item.diff;
                    const maxScale = Math.max(item.current_stock, item.min_stock_alert) * 1.25 || 10;
                    const currentPct = Math.min(100, (item.current_stock / maxScale) * 100);
                    const minPct = Math.min(100, (item.min_stock_alert / maxScale) * 100);

                    return (
                      <div
                        key={item.id}
                        className={`p-4 rounded-xl border transition-all ${
                          isDeficit
                            ? 'bg-rose-50/40 border-rose-200 hover:border-rose-300'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {/* Item Title & Delta Badge */}
                        <div className="flex items-start justify-between gap-2 mb-2.5">
                          <div>
                            <div className="font-semibold text-xs text-slate-900 flex items-center gap-1.5">
                              <span>{item.name}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-normal capitalize">
                                {item.category}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              O‘rtacha narxi: {item.avg_purchase_price.toLocaleString('uz-UZ')} so‘m/{item.unit}
                            </div>
                          </div>

                          {/* Difference Callout */}
                          <div className="text-right">
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2 py-0.5 rounded-md ${
                                isDeficit
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {isDeficit ? (
                                <>
                                  <TrendingDown className="w-3 h-3" />
                                  <span>{diff.toFixed(1)} {item.unit}</span>
                                </>
                              ) : (
                                <>
                                  <TrendingUp className="w-3 h-3" />
                                  <span>+{diff.toFixed(1)} {item.unit}</span>
                                </>
                              )}
                            </span>
                            <div className="text-[10px] text-slate-400 font-medium mt-0.5">
                              {isDeficit ? 'Kamomad (Xarid zarur)' : 'Yetarli bufer'}
                            </div>
                          </div>
                        </div>

                        {/* Comparative Dual Progress Bars */}
                        <div className="space-y-1.5 mt-3">
                          {/* Row 1: Current Stock Bar */}
                          <div>
                            <div className="flex justify-between text-[11px] mb-1">
                              <span className="text-slate-600 font-medium flex items-center gap-1">
                                <span
                                  className={`w-2 h-2 rounded-xs ${
                                    isDeficit ? 'bg-rose-500' : 'bg-emerald-500'
                                  }`}
                                />
                                Joriy qoldiq:
                              </span>
                              <span
                                className={`font-mono font-bold tabular-nums ${
                                  isDeficit ? 'text-rose-700' : 'text-emerald-700'
                                }`}
                              >
                                {item.current_stock} {item.unit} ({Math.round(item.ratio)}%)
                              </span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  isDeficit ? 'bg-rose-500' : 'bg-emerald-500'
                                }`}
                                style={{ width: `${currentPct}%` }}
                              />
                            </div>
                          </div>

                          {/* Row 2: Min Stock Alert Bar */}
                          <div>
                            <div className="flex justify-between text-[11px] mb-1">
                              <span className="text-slate-500 font-medium flex items-center gap-1">
                                <span className="w-2 h-2 rounded-xs bg-slate-400" />
                                Xavfsiz chegara (min):
                              </span>
                              <span className="font-mono font-medium text-slate-600 tabular-nums">
                                {item.min_stock_alert} {item.unit} (100%)
                              </span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-slate-400 transition-all duration-500"
                                style={{ width: `${minPct}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Bottom recommendation hint */}
                        <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                          <span className="text-slate-500">
                            Zaxira qoplanishi: <span className="font-bold text-slate-800">{Math.round(item.ratio)}%</span>
                          </span>
                          {isDeficit && (currentRole === 'admin' || currentRole === 'manager') && (
                            <button
                              type="button"
                              onClick={onOpenReceiptModal}
                              className="text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1"
                            >
                              <span>Kirim buyurtmasi</span>
                              <ArrowDownRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* AI Yaroqlilik Muddati & FIFO Ogohlantirishlari */}
      {expiringAlerts.length > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-900">
              <Clock className="w-4 h-4 text-rose-600" />
              <span>AI FIFO Nazorati: Muddati yaqinlashgan yoki o‘tgan mahsulotlar ({expiringAlerts.length} ta)</span>
            </div>
            <span className="text-[11px] font-semibold text-rose-700">
              Birinchi navbatda taomga ishlating
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {expiringAlerts.slice(0, 6).map(({ item, evaluation }) => (
              <div
                key={item.id}
                className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 bg-white ${
                  evaluation.status === 'expired'
                    ? 'border-rose-300'
                    : evaluation.status === 'critical_soon'
                    ? 'border-amber-300'
                    : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="font-semibold text-slate-900">{item.name}</div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {item.current_stock} {formatMeasurementUnit(item.unit, item.custom_unit_label)} · {evaluation.expiryDate}
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                    evaluation.status === 'expired'
                      ? 'bg-rose-100 text-rose-800'
                      : evaluation.status === 'critical_soon'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-sky-100 text-sky-800'
                  }`}
                >
                  {evaluation.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 border border-slate-200 rounded-xl shadow-xs">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Xomashyo nomi bo‘yicha qidirish..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900 text-slate-900"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {[{ id: 'all', label: 'Barchasi' }, ...allCategoryOptions].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Inventory: Mobile Cards + Desktop Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        {filteredItems.length === 0 ? (
          <div className="py-12 px-4 text-center text-xs text-slate-400">
            Omborda mahsulotlar mavjud emas. «Yangi mahsulot» yoki «Kirim qilish» tugmasi orqali mahsulot qo‘shing.
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-slate-100">
              {filteredItems.map((item) => {
                const isLow = item.current_stock <= item.min_stock_alert;
                const unitLabel = formatMeasurementUnit(item.unit, item.custom_unit_label);
                const catLabel =
                  allCategoryOptions.find((c) => c.id === item.category)?.label || item.category;
                const expiryEval = evaluateInventoryExpiryStatus(item);
                const totalItemVal = item.current_stock * item.avg_purchase_price;

                return (
                  <div key={item.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900 truncate">{item.name}</div>
                        <div className="text-[11px] text-slate-500">{catLabel}</div>
                      </div>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded shrink-0 ${
                          isLow ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {isLow ? 'Yetishmovchilik' : 'Yetarli'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-lg p-2.5">
                      <div>
                        <div className="text-[10px] text-slate-400">Qoldiq / Min</div>
                        <div className={`font-mono font-bold ${isLow ? 'text-rose-600' : 'text-slate-900'}`}>
                          {item.current_stock} / {item.min_stock_alert} {unitLabel}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-slate-400">Qiymati</div>
                        <div className="font-mono font-semibold text-slate-900">
                          {Math.round(totalItemVal).toLocaleString('uz-UZ')} so‘m
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="text-[11px] text-slate-500">
                        {expiryEval.status !== 'none'
                          ? `Muddat: ${expiryEval.expiryDate} (${expiryEval.label})`
                          : `Narx: ${item.avg_purchase_price.toLocaleString('uz-UZ')} so‘m/${unitLabel}`}
                      </div>
                      {canEditInventory && onSaveInventoryItem && (
                        <button
                          type="button"
                          onClick={() => openEditProductModal(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Tahrir</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-slate-500 font-medium">
                <th className="py-3 px-4 font-medium">Xomashyo nomi</th>
                <th className="py-3 px-4 font-medium">Toifa</th>
                <th className="py-3 px-4 font-medium text-right">Mavjud qoldiq</th>
                <th className="py-3 px-4 font-medium text-right">Min. zaxira</th>
                <th className="py-3 px-4 font-medium text-right">Farq (Δ)</th>
                <th className="py-3 px-4 font-medium text-right">O‘rtacha narx</th>
                <th className="py-3 px-4 font-medium text-right">Umumiy qiymat</th>
                <th className="py-3 px-4 font-medium">Oxirgi kirim</th>
                <th className="py-3 px-4 font-medium">Yaroqlilik muddati</th>
                <th className="py-3 px-4 font-medium text-center">Holat</th>
                {canEditInventory && onSaveInventoryItem && (
                  <th className="py-3 px-4 font-medium text-right">Tahrirlash</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.map((item) => {
                const isLow = item.current_stock <= item.min_stock_alert;
                const diff = item.current_stock - item.min_stock_alert;
                const totalItemVal = item.current_stock * item.avg_purchase_price;
                const unitLabel = formatMeasurementUnit(item.unit, item.custom_unit_label);
                const catLabel =
                  allCategoryOptions.find((c) => c.id === item.category)?.label || item.category;
                const expiryEval = evaluateInventoryExpiryStatus(item);

                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      <div>{item.name}</div>
                      {item.pack_size && item.pack_unit && (
                        <div className="text-[10px] text-slate-400 font-normal">
                          1 {unitLabel} = {item.pack_size} {formatMeasurementUnit(item.pack_unit)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{catLabel}</td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums font-bold ${
                        isLow ? 'text-rose-600' : 'text-slate-900'
                      }`}
                    >
                      {item.current_stock} {unitLabel}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                      {item.min_stock_alert} {unitLabel}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[11px] ${
                          diff < 0
                            ? 'text-rose-700 bg-rose-50'
                            : 'text-emerald-700 bg-emerald-50'
                        }`}
                      >
                        {diff > 0 ? `+${diff.toFixed(1)}` : diff.toFixed(1)} {unitLabel}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {item.avg_purchase_price.toLocaleString('uz-UZ')} so‘m/{unitLabel}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {Math.round(totalItemVal).toLocaleString('uz-UZ')} so‘m
                    </td>
                    <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                      {item.last_received_at || '—'}
                    </td>
                    <td className="py-3 px-4">
                      {expiryEval.status === 'none' ? (
                        <span className="text-[11px] text-slate-400">—</span>
                      ) : (
                        <div className="space-y-0.5">
                          <div className="text-[11px] font-mono text-slate-600">{expiryEval.expiryDate}</div>
                          <span
                            className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              expiryEval.status === 'expired'
                                ? 'bg-rose-100 text-rose-800'
                                : expiryEval.status === 'critical_soon'
                                ? 'bg-amber-100 text-amber-800'
                                : expiryEval.status === 'warning_soon'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {expiryEval.label}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {isLow ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 bg-rose-50 px-2 py-0.5 rounded">
                          <AlertTriangle className="w-3 h-3 text-rose-600" />
                          <span>Yetishmovchilik</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Yetarli</span>
                        </span>
                      )}
                    </td>
                    {canEditInventory && onSaveInventoryItem && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEditProductModal(item)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                          title="Mahsulotni tahrirlash"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Tahrir</span>
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
          </>
        )}
      </div>

      {/* 1.4 OSHPAZDAN KELADIGAN MAHSULOT SARFI HISOBOTLARI (TASDIQLASH JARAYONI) */}
      {isManagerOrAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-indigo-600" />
                <span>Oshpazdan Kelgan Mahsulot Sarfi Hisobotlari</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tasdiqlangandan keyingina haqiqiy mahsulot sarfi markaziy ombor qoldig‘idan bir marta ayriladi.
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
              {usageReports.filter((r) => r.status === 'pending_approval').length} ta kutilmoqda
            </span>
          </div>

          {usageReports.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
              Oshpaz tomonidan yuborilgan mahsulot sarfi hisobotlari hozircha mavjud emas.
            </div>
          ) : (
            <div className="space-y-4">
              {usageReports.map((report) => {
                const isApproved = report.status === 'approved' || report.is_stock_deducted;
                const isReturned = report.status === 'returned';
                const isPending = report.status === 'pending_approval';
                const isBusy = processingReportId === report.id;

                return (
                  <div
                    key={report.id}
                    className={`border rounded-xl p-5 space-y-4 ${
                      isPending
                        ? 'border-amber-200 bg-amber-50/30'
                        : isApproved
                        ? 'border-emerald-200 bg-emerald-50/20'
                        : 'border-rose-200 bg-rose-50/20'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-slate-900">
                            {report.date} kunlik sarf hisoboti
                          </span>
                          {isApproved && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                              ✓ Tasdiqlandi (Ombordan ayrilgan)
                            </span>
                          )}
                          {isPending && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                              ⏳ Tasdiqlash kutilmoqda
                            </span>
                          )}
                          {isReturned && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
                              ↩ Izoh bilan qaytarildi
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                          Yubordi: <strong className="text-slate-700">{report.submitted_by_name}</strong> ·{' '}
                          {report.submitted_at || report.updated_at}
                          {report.reviewed_by_name && (
                            <> · Ko‘rib chiqdi: <strong>{report.reviewed_by_name}</strong></>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {report.dishes_produced.map((d) => (
                          <span
                            key={`${report.id}_${d.dish_id}`}
                            className="text-[11px] bg-white border border-slate-200 px-2.5 py-1 rounded-lg font-medium text-slate-700"
                          >
                            {d.dish_name}: <strong className="font-mono">{d.portions_produced}</strong> porsiya
                          </span>
                        ))}
                      </div>
                    </div>

                    {report.chef_notes && (
                      <div className="text-xs bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700">
                        <strong>Oshpaz izohi:</strong> {report.chef_notes}
                      </div>
                    )}

                    {report.manager_comment && isReturned && (
                      <div className="text-xs bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 text-rose-800">
                        <strong>Menejer qaytarish izohi:</strong> {report.manager_comment}
                      </div>
                    )}

                    <div className="overflow-x-auto bg-white border border-slate-200 rounded-lg">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-100 bg-slate-50 text-slate-500">
                            <th className="py-2 px-3 font-medium">Mahsulot</th>
                            <th className="py-2 px-3 font-medium text-right">Me’yor (Texkarta)</th>
                            <th className="py-2 px-3 font-medium text-right">Haqiqiy sarf</th>
                            <th className="py-2 px-3 font-medium text-right">Farq</th>
                            <th className="py-2 px-3 font-medium">Sabab / Izoh</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {report.items.map((line) => {
                            const uLabel = formatMeasurementUnit(line.unit, line.custom_unit_label);
                            return (
                              <tr key={line.ingredient_id}>
                                <td className="py-2 px-3 font-medium text-slate-900">{line.ingredient_name}</td>
                                <td className="py-2 px-3 text-right font-mono text-slate-600">
                                  {line.planned_quantity} {uLabel}
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                                  {line.actual_quantity} {uLabel}
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-semibold">
                                  {line.variance_status === 'exact' ? (
                                    <span className="text-emerald-600">Me’yorida (0)</span>
                                  ) : line.variance_status === 'over' ? (
                                    <span className="text-rose-600">
                                      +{line.variance_quantity} {uLabel} (Ortiqcha)
                                    </span>
                                  ) : (
                                    <span className="text-sky-600">
                                      {line.variance_quantity} {uLabel} (Kam)
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-3 text-slate-500">{line.reason || '—'}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {isPending && (onApproveUsageReport || onReturnUsageReport) && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                        {onReturnUsageReport && (
                          <div className="flex items-center gap-2 flex-1">
                            <input
                              type="text"
                              value={returnComments[report.id] || ''}
                              onChange={(e) =>
                                setReturnComments((prev) => ({ ...prev, [report.id]: e.target.value }))
                              }
                              placeholder="Qaytarish sababi (masalan: Tovuq filesi miqdorini qayta tekshiring)..."
                              className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-900"
                            />
                            <button
                              type="button"
                              disabled={!returnComments[report.id]?.trim() || isBusy}
                              onClick={() => handleReturnReportClick(report.id)}
                              className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 disabled:opacity-40 flex items-center gap-1 shrink-0"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Qaytarish</span>
                            </button>
                          </div>
                        )}

                        {onApproveUsageReport && (
                          <button
                            type="button"
                            disabled={isApproved || isBusy}
                            onClick={() => handleApproveReportClick(report.id)}
                            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center gap-1.5 shrink-0 shadow-xs"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{isBusy ? 'Tasdiqlanmoqda...' : 'Tasdiqlash va Ombordan Ayirish'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 1.3 YANGI MAHSULOT YARATISH / TAHRIRLASH MODALI */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h2 className="text-base font-bold text-slate-900">
                {editingItemId ? 'Mahsulotni Tahrirlash' : 'Omborga Yangi Mahsulot Qo‘shish'}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProductSubmit} className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Mahsulot nomi *</label>
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Masalan: Sut 3.2%, Tuz, Murch..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Kategoriya</label>
                  <select
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-900"
                  >
                    {allCategoryOptions.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Xarid o‘lchov birligi *</label>
                  <select
                    value={prodUnit}
                    onChange={(e) => setProdUnit(e.target.value as MeasurementUnit)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-900"
                  >
                    <option value="kg">kg (kilogramm)</option>
                    <option value="g">gramm (g)</option>
                    <option value="l">litr (l)</option>
                    <option value="ml">ml (millilitr)</option>
                    <option value="pcs">dona (pcs)</option>
                    <option value="quti">quti</option>
                    <option value="pachka">pachka</option>
                    <option value="other">boshqa birlik</option>
                  </select>
                </div>
              </div>

              {prodUnit === 'other' && (
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Maxsus birlik nomi *</label>
                  <input
                    type="text"
                    required
                    value={prodCustomUnitLabel}
                    onChange={(e) => setProdCustomUnitLabel(e.target.value)}
                    placeholder="Masalan: bog‘lam, banka, kosa..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
              )}

              {(prodUnit === 'quti' || prodUnit === 'pachka' || prodUnit === 'other') && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <div className="text-[11px] font-semibold text-slate-700">
                    Texkarta konvertatsiyasi (ixtiyoriy): 1 {formatMeasurementUnit(prodUnit, prodCustomUnitLabel)} ichida nechta birlik bor?
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={prodPackSize || ''}
                      onChange={(e) => setProdPackSize(parseFloat(e.target.value) || 0)}
                      placeholder="Masalan: 500"
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-900 font-mono"
                    />
                    <select
                      value={prodPackUnit}
                      onChange={(e) => setProdPackUnit(e.target.value as MeasurementUnit)}
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-900"
                    >
                      <option value="g">gramm (g)</option>
                      <option value="kg">kg</option>
                      <option value="ml">ml</option>
                      <option value="l">litr (l)</option>
                      <option value="pcs">dona</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Xarid narxi (so‘m/{formatMeasurementUnit(prodUnit, prodCustomUnitLabel)})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={prodPrice || ''}
                    onChange={(e) => setProdPrice(parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Joriy qoldiq ({formatMeasurementUnit(prodUnit, prodCustomUnitLabel)})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={prodStock}
                    onChange={(e) => setProdStock(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Min. chegara ({formatMeasurementUnit(prodUnit, prodCustomUnitLabel)})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={prodMinAlert}
                    onChange={(e) => setProdMinAlert(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Kirim sanasi</label>
                  <input
                    type="date"
                    aria-label="Kirim sanasi"
                    value={prodLastReceivedAt}
                    onChange={(e) => setProdLastReceivedAt(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Yaroqlilik muddati (FIFO)</label>
                  <input
                    type="date"
                    aria-label="Yaroqlilik muddati"
                    value={prodExpiryDate}
                    onChange={(e) => setProdExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Holat (Status)</label>
                  <select
                    aria-label="Mahsulot holati"
                    value={prodStockStatus}
                    onChange={(e) =>
                      setProdStockStatus(e.target.value as 'normal' | 'use_soon' | 'expired' | 'out_of_stock')
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-900"
                  >
                    <option value="normal">Yetarli (Normal)</option>
                    <option value="use_soon">Tezroq ishlatish kerak</option>
                    <option value="expired">Muddati o‘tgan</option>
                    <option value="out_of_stock">Tugagan</option>
                  </select>
                </div>
              </div>

              {(prodUnit === 'kg' || prodUnit === 'l') && prodPrice > 0 && (
                <div className="p-2.5 bg-indigo-50 border border-indigo-100 rounded-lg text-[11px] text-indigo-800 font-mono">
                  Avto konvertatsiya: 1 {prodUnit} = 1000 {prodUnit === 'kg' ? 'g' : 'ml'} · 1{' '}
                  {prodUnit === 'kg' ? 'g' : 'ml'} tannarxi ≈{' '}
                  {(prodPrice / convertUnit(1, prodUnit, prodUnit === 'kg' ? 'g' : 'ml')).toFixed(2)} so‘m
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
                >
                  {editingItemId ? 'O‘zgarishlarni Saqlash' : 'Mahsulotni Yaratish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
