import React, { useState } from 'react';
import {
  CashTransaction,
  GroupOrder,
  Order,
  UserRole,
  AccountingCategory,
  CustomFinancialCategory,
  InventoryItem,
  KitchenUsageReport,
  OrderPaymentStatus,
} from '../../types';
import {
  TrendingUp,
  TrendingDown,
  Receipt,
  Plus,
  ShoppingBag,
  Building2,
  CreditCard,
  Banknote,
  Landmark,
  Percent,
  Tag,
  CheckCircle2,
  XCircle,
  Clock,
} from 'lucide-react';
import {
  generateIdempotencyKey,
  computeFinanceKpiSummary,
  resolveGroupOrderPaymentStatus,
  resolveGroupOrderEffectiveAmount,
} from '../../utils/calculator';

interface FinanceViewProps {
  transactions: CashTransaction[];
  orders: Order[];
  groupOrders?: GroupOrder[];
  customCategories?: CustomFinancialCategory[];
  kitchenUsageReports?: KitchenUsageReport[];
  inventory?: InventoryItem[];
  currentRole: UserRole;
  onAddTransaction: (tx: CashTransaction) => void;
  onSaveFinancialCategory?: (category: CustomFinancialCategory) => void;
  onSettleDebt: (orderId: string, amount: number) => void;
  onSettleGroupOrderDebt?: (orderId: string, amount: number) => void;
  onUpdateGroupOrderPayment?: (params: {
    orderId: string;
    paymentStatus: OrderPaymentStatus;
    amount?: number;
    note?: string;
    clientUsername?: string;
  }) => Promise<void> | void;
}

export const FinanceView: React.FC<FinanceViewProps> = ({
  transactions,
  orders,
  groupOrders = [],
  customCategories = [],
  kitchenUsageReports = [],
  inventory = [],
  currentRole,
  onAddTransaction,
  onSaveFinancialCategory,
  onSettleDebt,
  onSettleGroupOrderDebt,
  onUpdateGroupOrderPayment,
}) => {
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [selectedCategoryValue, setSelectedCategoryValue] = useState<string>('savdo');
  const [branch, setBranch] = useState<'osiyo' | 'ishonch' | 'umumiy'>('osiyo');
  const [method, setMethod] = useState<CashTransaction['payment_method']>('cash');
  const [filterCategory, setFilterCategory] = useState<'all' | 'savdo' | 'zakup' | 'harajat'>('all');
  const [filterBranch, setFilterBranch] = useState<'all' | 'osiyo' | 'ishonch' | 'umumiy'>('all');

  // Yangi moliyaviy kategoriya yaratish formasi state
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDirection, setNewCatDirection] = useState<'income' | 'expense'>('expense');
  const [newCatNotes, setNewCatNotes] = useState('');
  const [newCatActive, setNewCatActive] = useState(true);
  const [orderAmountDrafts, setOrderAmountDrafts] = useState<Record<string, number>>({});
  const [orderPaymentFilter, setOrderPaymentFilter] = useState<'all' | OrderPaymentStatus>('all');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const activeCustomIncomeCategories = customCategories.filter((c) => c.is_active && c.direction === 'income');
  const activeCustomExpenseCategories = customCategories.filter((c) => c.is_active && c.direction === 'expense');

  // --- HAQIQIY BUXGALTERIYA HISOBI (P&L METRIKALARI) ---
  const isIncomeTransaction = (t: CashTransaction) =>
    t.type === 'order_income' ||
    t.type === 'debt_collection' ||
    t.category === 'savdo' ||
    t.category === 'custom_income';

  // 1. SAVDO & DAROMAD (Valovaya tushum)
  const savdoOsiyo = transactions
    .filter((t) => (t.type === 'order_income' || t.category === 'savdo' || t.category === 'custom_income') && t.branch === 'osiyo')
    .reduce((sum, t) => sum + t.amount, 0);

  const savdoIshonch = transactions
    .filter((t) => (t.type === 'order_income' || t.category === 'savdo' || t.category === 'custom_income') && t.branch === 'ishonch')
    .reduce((sum, t) => sum + t.amount, 0);

  const savdoUmumiy = transactions
    .filter((t) => (t.type === 'order_income' || t.category === 'savdo' || t.category === 'custom_income') && (!t.branch || t.branch === 'umumiy'))
    .reduce((sum, t) => sum + t.amount, 0);

  // 2. ZAKUP (COGS / Abarotdagi pul / Xomashyo va idishlar xaridi)
  const zakupTransactions = transactions.filter(
    (t) => t.category === 'zakup' || t.type === 'purchase_expense'
  );
  const jamiZakup = zakupTransactions.reduce((sum, t) => sum + t.amount, 0);

  // 3. OPERATSION HARAJATLAR (OpEx: Ish haqi, ijara, transport, kommunal, maxsus chiqim)
  const harajatTransactions = transactions.filter(
    (t) =>
      t.type === 'operational_expense' ||
      t.category === 'custom_expense' ||
      (t.category && t.category.startsWith('harajat_'))
  );
  const jamiHarajat = harajatTransactions.reduce((sum, t) => sum + t.amount, 0);

  // Harajatlar taqsimoti
  const harajatIshHaqi = transactions
    .filter((t) => t.category === 'harajat_ish_haqi')
    .reduce((sum, t) => sum + t.amount, 0);
  const harajatTransport = transactions
    .filter((t) => t.category === 'harajat_transport')
    .reduce((sum, t) => sum + t.amount, 0);

  // 4. SOF FOYDA & KUTILAYOTGAN DAROMADLAR (Calculator engine)
  const kpi = computeFinanceKpiSummary({
    transactions,
    groupOrders,
    orders,
    kitchenUsageReports,
    inventory,
  });
  const jamiSavdo = kpi.collectedTotal;
  const sofFoyda = kpi.netCollectedProfit;
  const rentabellik = jamiSavdo > 0 ? Math.round((sofFoyda / jamiSavdo) * 100) : 0;

  // 5. KASSA VA BANK BALANSI (Qayerda qancha pul bor)
  const syncedOrderIds = new Set(
    transactions
      .map((t) => t.reference_id || (t.id?.startsWith('tx_tg_') ? t.id.replace(/^tx_tg_/, '') : ''))
      .filter(Boolean)
  );
  const unsyncedCashFromOrders = groupOrders
    .filter((g) => g.status !== 'cancelled' && !syncedOrderIds.has(g.id) && resolveGroupOrderPaymentStatus(g) === 'paid_cash')
    .reduce((s, g) => s + resolveGroupOrderEffectiveAmount(g), 0);
  const unsyncedCardFromOrders = groupOrders
    .filter((g) => g.status !== 'cancelled' && !syncedOrderIds.has(g.id) && resolveGroupOrderPaymentStatus(g) === 'paid_card')
    .reduce((s, g) => s + resolveGroupOrderEffectiveAmount(g), 0);

  const naqdKassa =
    transactions.reduce((sum, t) => {
      if (t.payment_method !== 'cash') return sum;
      return isIncomeTransaction(t) ? sum + t.amount : sum - t.amount;
    }, 0) + unsyncedCashFromOrders;

  const kartaTerminal =
    transactions.reduce((sum, t) => {
      if (t.payment_method !== 'card') return sum;
      return isIncomeTransaction(t) ? sum + t.amount : sum - t.amount;
    }, 0) + unsyncedCardFromOrders;

  const bankHisobRaqam = transactions.reduce((sum, t) => {
    if (t.payment_method !== 'bank_transfer') return sum;
    return isIncomeTransaction(t) ? sum + t.amount : sum - t.amount;
  }, 0);

  const jamiKassaQoldiq = naqdKassa + kartaTerminal + bankHisobRaqam;

  // 6. KORPORATIV VA TELEGRAM QARZLAR (Debitorlik)
  const debtOrders = orders.filter((o) => o.payment && o.payment.debt_amount > 0);
  const debtGroupOrders = groupOrders.filter(
    (g) => g.status !== 'cancelled' && resolveGroupOrderPaymentStatus(g) === 'debt'
  );
  const jamiQarzlar =
    debtOrders.reduce((sum, o) => sum + (o.payment.debt_amount || 0), 0) +
    debtGroupOrders.reduce((sum, g) => sum + resolveGroupOrderEffectiveAmount(g), 0);

  const activeGroupOrdersList = groupOrders.filter((g) => g.status !== 'cancelled');
  const filteredGroupOrdersForOverride = activeGroupOrdersList.filter(
    (g) => orderPaymentFilter === 'all' || resolveGroupOrderPaymentStatus(g) === orderPaymentFilter
  );

  const handleManagerOrderStatusChange = async (gOrd: GroupOrder, status: OrderPaymentStatus) => {
    if (!onUpdateGroupOrderPayment || updatingOrderId) return;
    setUpdatingOrderId(gOrd.id);
    try {
      const nextAmt =
        orderAmountDrafts[gOrd.id] !== undefined
          ? orderAmountDrafts[gOrd.id]
          : resolveGroupOrderEffectiveAmount(gOrd);
      await onUpdateGroupOrderPayment({
        orderId: gOrd.id,
        paymentStatus: status,
        amount: nextAmt,
        note: gOrd.debtNote,
        clientUsername: gOrd.clientUsername,
      });
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleCreateCustomCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim() || !onSaveFinancialCategory) return;

    const newCat: CustomFinancialCategory = {
      id: `fcat_${Date.now()}`,
      name: newCatName.trim(),
      direction: newCatDirection,
      notes: newCatNotes.trim() || undefined,
      is_active: newCatActive,
      created_at: new Date().toISOString().replace('T', ' ').slice(0, 16),
    };
    onSaveFinancialCategory(newCat);
    if (newCat.is_active) {
      setSelectedCategoryValue(`custom:${newCat.id}`);
    }
    setNewCatName('');
    setNewCatNotes('');
    setNewCatActive(true);
  };

  const handleToggleCategoryActive = (cat: CustomFinancialCategory) => {
    if (!onSaveFinancialCategory) return;
    onSaveFinancialCategory({ ...cat, is_active: !cat.is_active });
  };

  const handleCreateTx = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0 || !desc.trim()) return;

    let txType: CashTransaction['type'] = 'operational_expense';
    let categoryField: AccountingCategory = 'harajat_boshqa';
    let customCategoryId: string | undefined;
    let customCategoryName: string | undefined;

    if (selectedCategoryValue.startsWith('custom:')) {
      const catId = selectedCategoryValue.replace('custom:', '');
      const customCat = customCategories.find((c) => c.id === catId);
      if (customCat) {
        customCategoryId = customCat.id;
        customCategoryName = customCat.name;
        if (customCat.direction === 'income') {
          txType = 'order_income';
          categoryField = 'custom_income';
        } else {
          txType = 'operational_expense';
          categoryField = 'custom_expense';
        }
      }
    } else {
      categoryField = selectedCategoryValue as AccountingCategory;
      if (categoryField === 'savdo' || categoryField === 'debt_collection') {
        txType = categoryField === 'savdo' ? 'order_income' : 'debt_collection';
      } else if (categoryField === 'zakup') {
        txType = 'purchase_expense';
      } else {
        txType = 'operational_expense';
      }
    }

    const newTx: CashTransaction = {
      id: `tx_${Date.now()}`,
      idempotency_key: generateIdempotencyKey('TX', Date.now().toString()),
      type: txType,
      category: categoryField,
      custom_category_id: customCategoryId,
      custom_category_name: customCategoryName,
      branch,
      amount,
      payment_method: method,
      performed_by: currentRole === 'admin' ? 'Admin' : 'Menejer',
      description: desc,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
    };

    onAddTransaction(newTx);
    setAmount(0);
    setDesc('');
  };

  // Tranzaksiyalar filtrlash
  const filteredTransactions = transactions.filter((t) => {
    if (filterBranch !== 'all' && t.branch && t.branch !== filterBranch) return false;
    if (filterCategory === 'savdo') {
      return t.type === 'order_income' || t.category === 'savdo' || t.category === 'custom_income';
    }
    if (filterCategory === 'zakup') {
      return t.type === 'purchase_expense' || t.category === 'zakup';
    }
    if (filterCategory === 'harajat') {
      return (
        t.type === 'operational_expense' ||
        t.category === 'custom_expense' ||
        (t.category && t.category.startsWith('harajat_'))
      );
    }
    return true;
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Kassa, Savdo va Harajatlar
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Osiyo Catering va Ishonchli Taom P&L hamda kassa hisoboti
          </p>
        </div>

        <div className="flex items-center justify-between sm:justify-end bg-white sm:bg-transparent p-3 sm:p-0 rounded-xl border sm:border-0 border-slate-200">
          <div className="sm:text-right">
            <div className="text-xs text-slate-400 font-medium">Jami Balans (Kassa + Bank)</div>
            <div className="text-lg font-bold text-slate-900 font-mono tabular-nums">
              {jamiKassaQoldiq.toLocaleString('uz-UZ')} so‘m
            </div>
          </div>
        </div>
      </div>

      {/* 4 ASOSIY ERP BUXGALTERIYA BLOKI (QABUL QILINGAN VS KUTILAYOTGAN & SOF FOYDA) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. QABUL QILINGAN TUSHUM (Naqt + Karta + Bank) */}
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 mb-1">
            <span>QABUL QILINGAN TUSHUM</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {jamiSavdo.toLocaleString('uz-UZ')} <span className="text-xs font-normal text-slate-500">so‘m</span>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Osiyo: <strong>{(savdoOsiyo / 1000000).toFixed(1)}M</strong></span>
            <span>Ishonch: <strong>{(savdoIshonch / 1000000).toFixed(1)}M</strong></span>
          </div>
        </div>

        {/* 2. KUTILAYOTGAN TUSHUM & QARZLAR */}
        <div className="p-5 bg-white border border-amber-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-700 mb-1">
            <span>KUTILAYOTGAN TUSHUM & QARZ</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {(kpi.expectedPendingIncome + kpi.activeDebtTotal).toLocaleString('uz-UZ')}{' '}
            <span className="text-xs font-normal text-slate-500">so‘m</span>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex justify-between">
            <span>Kutish ({kpi.pendingOrdersCount}): <strong>{kpi.expectedPendingIncome.toLocaleString('uz-UZ')}</strong></span>
            <span className="text-rose-700">Qarz ({kpi.debtOrdersCount}): <strong>{kpi.activeDebtTotal.toLocaleString('uz-UZ')}</strong></span>
          </div>
        </div>

        {/* 3. ZAKUP, HARAJATLAR & OSHPAZ SARFI (COGS) */}
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-700 mb-1">
            <span>CHIQIMLAR (ZAKUP + OPEX)</span>
            <TrendingDown className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {kpi.totalExpense.toLocaleString('uz-UZ')} <span className="text-xs font-normal text-slate-500">so‘m</span>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex flex-col gap-0.5">
            <div className="flex justify-between">
              <span>Zakup: <strong>{jamiZakup.toLocaleString('uz-UZ')}</strong></span>
              <span>OpEx: <strong>{jamiHarajat.toLocaleString('uz-UZ')}</strong></span>
            </div>
            <div className="text-[10px] text-indigo-700 font-medium">
              Oshpaz tasdiqlangan sarfi (COGS): <strong>{kpi.approvedUsageCogs.toLocaleString('uz-UZ')} so‘m</strong>
            </div>
          </div>
        </div>

        {/* 4. SOF FOYDA (REAL VA PROGNOZ) */}
        <div className="p-5 bg-slate-900 text-white rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-400 mb-1">
            <span>SOF FOYDA (QABUL / PROGNOZ)</span>
            <Percent className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-white">
            {sofFoyda.toLocaleString('uz-UZ')} <span className="text-xs font-normal text-slate-400">so‘m</span>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-800 text-[11px] text-slate-300 flex flex-col gap-0.5">
            <div className="flex justify-between">
              <span>Rentabellik: <strong className="text-emerald-400">{rentabellik}%</strong></span>
              <span>Real kassa foydasi</span>
            </div>
            <div className="text-[10px] text-amber-300">
              Kutilayotgan bilan: <strong>{kpi.projectedProfitWithReceivables.toLocaleString('uz-UZ')} so‘m</strong>
            </div>
          </div>
        </div>
      </div>

      {/* KASSA TURLARI VA FILIALLAR BO'YICHA BALANSLAR */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
        <div className="p-4 bg-white border border-slate-200 rounded-xl flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
            <Banknote className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs text-slate-500 font-medium">Naqd Pul Kassasi</div>
            <div className="text-base font-bold text-slate-900 font-mono tabular-nums truncate">
              {naqdKassa.toLocaleString('uz-UZ')} so‘m
            </div>
          </div>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-xl flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs text-slate-500 font-medium">Terminal & Karta</div>
            <div className="text-base font-bold text-slate-900 font-mono tabular-nums truncate">
              {kartaTerminal.toLocaleString('uz-UZ')} so‘m
            </div>
          </div>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-xl flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-700 shrink-0">
            <Landmark className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs text-slate-500 font-medium">Bank Hisob Raqam</div>
            <div className="text-base font-bold text-slate-900 font-mono tabular-nums truncate">
              {bankHisobRaqam.toLocaleString('uz-UZ')} so‘m
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* Chap qism: Yangi tranzaksiya kiritish va Tranzaksiyalar kitobi (8 ustun) */}
        <div className="lg:col-span-8 space-y-6">
          {/* MOLIYA KATEGORIYALARINI BOSHQARISH (1.2) */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Tag className="w-4 h-4 text-indigo-600" /> Moliyaviy Kategoriyalar
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Qo‘shimcha kirim va chiqim kategoriyalari
                </p>
              </div>
              {onSaveFinancialCategory && (
                <button
                  type="button"
                  onClick={() => setShowCategoryManager((prev) => !prev)}
                  className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 transition-colors shrink-0"
                >
                  {showCategoryManager ? 'Yopish' : '+ Yangi kategoriya'}
                </button>
              )}
            </div>

            {showCategoryManager && onSaveFinancialCategory && (
              <form onSubmit={handleCreateCustomCategory} className="mt-4 pt-4 border-t border-slate-100 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] text-slate-600 font-semibold block mb-1">
                      Kategoriya nomi *
                    </label>
                    <input
                      type="text"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="Masalan: Ta'mirlash, Kommunal to‘lov..."
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg text-slate-900"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-600 font-semibold block mb-1">
                      Turi (Kirim / Chiqim)
                    </label>
                    <select
                      value={newCatDirection}
                      onChange={(e) => setNewCatDirection(e.target.value as 'income' | 'expense')}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-900"
                    >
                      <option value="expense">Chiqim (Xarajat)</option>
                      <option value="income">Kirim (Tushum)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-600 font-semibold block mb-1">
                      Faollik holati
                    </label>
                    <select
                      value={newCatActive ? 'active' : 'inactive'}
                      onChange={(e) => setNewCatActive(e.target.value === 'active')}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-900"
                    >
                      <option value="active">Faol (Operatsiyalarda ko‘rinadi)</option>
                      <option value="inactive">Nofaol (Yashirilgan)</option>
                    </select>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                  <div className="flex-1">
                    <label className="text-[11px] text-slate-600 font-semibold block mb-1">
                      Izoh
                    </label>
                    <input
                      type="text"
                      value={newCatNotes}
                      onChange={(e) => setNewCatNotes(e.target.value)}
                      placeholder="Kategoriya maqsadi haqida qisqacha izoh..."
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shrink-0"
                  >
                    Kategoriyani Saqlash
                  </button>
                </div>
              </form>
            )}

            {customCategories.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                {customCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleToggleCategoryActive(cat)}
                    title={cat.notes || 'Faollik holatini o‘zgartirish uchun bosing'}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                      cat.is_active
                        ? cat.direction === 'income'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200 line-through'
                    }`}
                  >
                    {cat.is_active ? (
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                    ) : (
                      <XCircle className="w-3 h-3 shrink-0" />
                    )}
                    <span>{cat.name}</span>
                    <span className="text-[10px] opacity-75">
                      ({cat.direction === 'income' ? 'Kirim' : 'Chiqim'})
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* YANGI BUXGALTERIYA HUJJATI KIRITISH */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-indigo-600" /> Kirim / Chiqim Kiritish
              </h2>
            </div>

            <form onSubmit={handleCreateTx} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* 1. Kategoriya */}
                <div>
                  <label className="text-[11px] text-slate-600 font-semibold block mb-1">
                    Buxgalteriya moddasi
                  </label>
                  <select
                    value={selectedCategoryValue}
                    onChange={(e) => setSelectedCategoryValue(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-900 focus:ring-1 focus:ring-slate-900"
                  >
                    <optgroup label="📈 Daromad (Savdo)">
                      <option value="savdo">Savdo tushumi (Ovqat sotuvi)</option>
                      <option value="debt_collection">Mijoz qarzi undiruvi (Debitorlik)</option>
                    </optgroup>
                    {activeCustomIncomeCategories.length > 0 && (
                      <optgroup label="✨ Qo‘shimcha Kirim Kategoriyalari">
                        {activeCustomIncomeCategories.map((c) => (
                          <option key={c.id} value={`custom:${c.id}`}>
                            {c.name} (Kirim)
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="📦 Abarot & Zakup (COGS)">
                      <option value="zakup">Bozor / Xomashyo va Konteyner xaridi</option>
                    </optgroup>
                    <optgroup label="📉 Operatsion Harajatlar (OpEx)">
                      <option value="harajat_ish_haqi">Oshpaz va xodimlar ish haqi</option>
                      <option value="harajat_transport">Kuryer va yoqilg‘i (Transport)</option>
                      <option value="harajat_ijara">Oshxona binosi ijarasi</option>
                      <option value="harajat_kommunal">Kommunal (Gaz, svet, suv)</option>
                      <option value="harajat_boshqa">Boshqa xo‘jalik harajatlari</option>
                    </optgroup>
                    {activeCustomExpenseCategories.length > 0 && (
                      <optgroup label="✨ Qo‘shimcha Chiqim Kategoriyalari">
                        {activeCustomExpenseCategories.map((c) => (
                          <option key={c.id} value={`custom:${c.id}`}>
                            {c.name} (Chiqim)
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                {/* 2. Filial */}
                <div>
                  <label className="text-[11px] text-slate-600 font-semibold block mb-1">
                    Tegishli Filial
                  </label>
                  <select
                    value={branch}
                    onChange={(e) => setBranch(e.target.value as any)}
                    className="w-full px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-900 focus:ring-1 focus:ring-slate-900"
                  >
                    <option value="osiyo">Osiyo Catering (Bosh oshxona: Setli + Bittali + Sho‘rva)</option>
                    <option value="ishonch">Ishonchli Taom Catering (Filial: Faqat Bittali)</option>
                    <option value="umumiy">Umumiy Oshxona / Xarajat</option>
                  </select>
                </div>

                {/* 3. To'lov usuli */}
                <div>
                  <label className="text-[11px] text-slate-600 font-semibold block mb-1">
                    To‘lov shakli (Kassa)
                  </label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as any)}
                    className="w-full px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-900 focus:ring-1 focus:ring-slate-900"
                  >
                    <option value="cash">Naqd pul (Seyf)</option>
                    <option value="card">Bank kartasi / Terminal (Uzcard/Humo)</option>
                    <option value="bank_transfer">Hisob raqam (Perechislenie)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <label className="text-[11px] text-slate-600 font-semibold block mb-1">
                    Summa (so‘m)
                  </label>
                  <input
                    type="number"
                    min="1000"
                    step="1000"
                    value={amount || ''}
                    onChange={(e) => setAmount(parseInt(e.target.value) || 0)}
                    placeholder="Masalan: 3500000"
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums border border-slate-200 rounded-lg text-slate-900 focus:ring-1 focus:ring-slate-900"
                    required
                  />
                </div>

                <div className="sm:col-span-8">
                  <label className="text-[11px] text-slate-600 font-semibold block mb-1">
                    Hujjat tavsifi / Maqsadi
                  </label>
                  <input
                    type="text"
                    value={desc}
                    onChange={(e) => setDesc(e.target.value)}
                    placeholder="Masalan: 40 kg lahm mol go‘shti xaridi uchun to‘lov..."
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg text-slate-900 focus:ring-1 focus:ring-slate-900"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="text-[11px] text-slate-400">
                  Kirituvchi: <span className="font-medium text-slate-700">{currentRole === 'admin' ? 'Admin' : 'Menejer'}</span>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors shadow-xs"
                >
                  Buxgalteriya Kitobiga Yozish
                </button>
              </div>
            </form>
          </div>

          {/* TELEGRAM & FILIAL ZAKAZLARI HISOBI (MENEJER TAHRIRI / OVERRIDE) */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-indigo-600" />
                  <span>Telegram & Filial Zakazlari Hisobi</span>
                </h2>
              </div>
              <div className="flex items-center gap-1 flex-wrap text-[11px] font-semibold">
                {(
                  [
                    { id: 'all', label: `Jami (${activeGroupOrdersList.length})` },
                    { id: 'pending', label: `Kutish (${kpi.pendingOrdersCount})` },
                    { id: 'debt', label: `Qarz (${kpi.debtOrdersCount})` },
                    { id: 'paid_cash', label: 'Naqt' },
                    { id: 'paid_card', label: 'Karta' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setOrderPaymentFilter(f.id)}
                    className={`px-2.5 py-1 rounded-md border transition-colors ${
                      orderPaymentFilter === f.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredGroupOrdersForOverride.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                Tanlangan holat bo‘yicha Telegram zakazlari topilmadi.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredGroupOrdersForOverride.slice(0, 12).map((gOrd) => {
                  const st = resolveGroupOrderPaymentStatus(gOrd);
                  const draftAmt =
                    orderAmountDrafts[gOrd.id] !== undefined
                      ? orderAmountDrafts[gOrd.id]
                      : resolveGroupOrderEffectiveAmount(gOrd);
                  const isBusy = updatingOrderId === gOrd.id;
                  return (
                    <div
                      key={gOrd.id}
                      className="p-3.5 border border-slate-200 rounded-lg flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/40"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900 text-xs">{gOrd.orderNumber}</span>
                          {gOrd.groupTitle && (
                            <span className="text-[11px] text-slate-500">({gOrd.groupTitle})</span>
                          )}
                          {gOrd.clientUsername && (
                            <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                              @{gOrd.clientUsername.replace(/^@/, '')}
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                              st === 'paid_cash'
                                ? 'bg-emerald-100 text-emerald-800'
                                : st === 'paid_card'
                                ? 'bg-sky-100 text-sky-800'
                                : st === 'debt'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {st === 'paid_cash'
                              ? '💵 Naqt'
                              : st === 'paid_card'
                              ? '💳 Karta'
                              : st === 'debt'
                              ? '🔴 Qarz'
                              : '⏳ Kutilmoqda'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {gOrd.items.map((it) => `${it.foodName} ${it.quantity}`).join(', ')} ·{' '}
                          <span className="font-mono text-slate-400">{gOrd.targetTime}</span>
                        </div>
                      </div>

                      {onUpdateGroupOrderPayment && (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full lg:w-auto">
                          <input
                            type="number"
                            min="0"
                            step="1000"
                            aria-label={`${gOrd.orderNumber} menejer summasi`}
                            value={draftAmt || ''}
                            onChange={(e) =>
                              setOrderAmountDrafts((prev) => ({
                                ...prev,
                                [gOrd.id]: parseInt(e.target.value, 10) || 0,
                              }))
                            }
                            className="w-full sm:w-28 px-2.5 py-2 sm:py-1 text-xs font-mono font-bold border border-slate-300 rounded-lg bg-white text-slate-900 text-right min-h-[38px] sm:min-h-0"
                          />
                          <div className="grid grid-cols-4 sm:flex gap-1.5">
                            {(
                              [
                                { id: 'paid_cash', label: 'Naqt', active: 'bg-emerald-600 text-white border-emerald-600' },
                                { id: 'paid_card', label: 'Karta', active: 'bg-sky-600 text-white border-sky-600' },
                                { id: 'debt', label: 'Qarz', active: 'bg-rose-600 text-white border-rose-600' },
                                { id: 'pending', label: 'Kutish', active: 'bg-amber-500 text-slate-950 border-amber-500' },
                              ] as const
                            ).map((btn) => (
                              <button
                                key={btn.id}
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleManagerOrderStatusChange(gOrd, btn.id)}
                                className={`px-2 py-2 sm:py-1 text-[11px] font-semibold rounded-lg border transition-colors min-h-[38px] sm:min-h-0 ${
                                  st === btn.id
                                    ? btn.active
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {btn.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* TRANZAKSIYALAR KITOBI (KASSA REYESTRI) */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Buxgalteriya Harakatlari Kitobi
                </h2>
              </div>

              {/* Filtrlar */}
              <div className="flex items-center gap-2">
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value as any)}
                  className="px-2 py-1 text-[11px] border border-slate-200 rounded-md bg-slate-50 text-slate-700 font-medium"
                >
                  <option value="all">Barcha moddalar</option>
                  <option value="savdo">Faqat Savdo & Kirim</option>
                  <option value="zakup">Faqat Zakup (Abarot)</option>
                  <option value="harajat">Faqat Harajatlar (OpEx)</option>
                </select>

                <select
                  value={filterBranch}
                  onChange={(e) => setFilterBranch(e.target.value as any)}
                  className="px-2 py-1 text-[11px] border border-slate-200 rounded-md bg-slate-50 text-slate-700 font-medium"
                >
                  <option value="all">Barcha filiallar</option>
                  <option value="osiyo">Osiyo Catering</option>
                  <option value="ishonch">Ishonchli Taom</option>
                  <option value="umumiy">Umumiy</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-medium">
                    <th className="pb-3 font-medium">Tavsif va Modda</th>
                    <th className="pb-3 font-medium">Filial</th>
                    <th className="pb-3 font-medium">Kassa turi</th>
                    <th className="pb-3 font-medium">Mas’ul</th>
                    <th className="pb-3 font-medium">Sana</th>
                    <th className="pb-3 font-medium text-right">Summa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                        Hozircha buxgalteriya harakatlari mavjud emas.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tx) => {
                    const isIncome = isIncomeTransaction(tx);
                    const isZakup = tx.category === 'zakup' || tx.type === 'purchase_expense';
                    
                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3">
                          <div className="font-semibold text-slate-900">{tx.description}</div>
                          <div className="text-[10px] text-slate-500 uppercase tracking-wider font-mono">
                            {tx.custom_category_name ? (
                              <span>🏷️ {tx.custom_category_name}</span>
                            ) : (
                              <>
                                {tx.category === 'savdo' && '📈 Savdo tushumi'}
                                {tx.category === 'debt_collection' && '💰 Qarz undiruvi'}
                                {tx.category === 'zakup' && '📦 Zakup (Abarot)'}
                                {tx.category === 'harajat_ish_haqi' && '👥 Ish haqi'}
                                {tx.category === 'harajat_transport' && '🚚 Transport / Kuryer'}
                                {tx.category === 'harajat_ijara' && '🏢 Bino ijarasi'}
                                {tx.category === 'harajat_kommunal' && '⚡ Kommunal to‘lov'}
                                {(!tx.category || tx.category === 'harajat_boshqa') && '⚙️ Operatsion harajat'}
                              </>
                            )}
                          </div>
                        </td>
                        <td className="py-3">
                          <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                            tx.branch === 'ishonch' 
                              ? 'bg-purple-50 text-purple-700 border border-purple-200' 
                              : tx.branch === 'osiyo'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-slate-100 text-slate-700'
                          }`}>
                            {tx.branch === 'ishonch' ? 'Ishonchli Taom' : tx.branch === 'osiyo' ? 'Osiyo Catering' : 'Umumiy'}
                          </span>
                        </td>
                        <td className="py-3 text-slate-600 font-mono text-[11px]">
                          {tx.payment_method === 'cash' ? '💵 Naqd' : tx.payment_method === 'card' ? '💳 Karta' : '🏦 Hisob raqam'}
                        </td>
                        <td className="py-3 text-slate-600 text-[11px]">
                          {tx.performed_by}
                        </td>
                        <td className="py-3 text-slate-400 font-mono text-[11px]">
                          {tx.timestamp}
                        </td>
                        <td className={`py-3 text-right font-mono tabular-nums font-bold ${
                          isIncome 
                            ? 'text-emerald-600' 
                            : isZakup 
                            ? 'text-amber-700' 
                            : 'text-rose-600'
                        }`}>
                          {isIncome ? '+' : '-'}{tx.amount.toLocaleString('uz-UZ')} so‘m
                        </td>
                      </tr>
                    );
                  })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* O'ng qism: Filiallar tahlili va Debitorlik reyestri (4 ustun) */}
        <div className="lg:col-span-4 space-y-6">
          {/* FILIALLAR BO'YICHA TAQQOSLASH */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 mb-1">
              Filiallar Bo‘yicha Savdo Ulushi
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Har ikki filialning haqiqiy tushum ko‘rsatkichlari:
            </p>

            <div className="space-y-4">
              {/* Osiyo Catering */}
              <div className="p-3.5 bg-blue-50/60 border border-blue-200 rounded-lg">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-bold text-blue-900 text-xs">Osiyo Catering (Bosh oshxona)</span>
                  <span className="text-[10px] font-mono bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded whitespace-nowrap shrink-0">Setli + Bittali</span>
                </div>
                <div className="text-lg font-bold text-blue-950 font-mono tabular-nums">
                  {savdoOsiyo.toLocaleString('uz-UZ')} so‘m
                </div>
                <div className="text-[11px] text-blue-700 mt-1">
                  Suyuq sho‘rva va Peresipka hisobga olingan.
                </div>
              </div>

              {/* Ishonchli Taom */}
              <div className="p-3.5 bg-purple-50/60 border border-purple-200 rounded-lg">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-bold text-purple-900 text-xs">Ishonchli Taom Catering</span>
                  <span className="text-[10px] font-mono bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded whitespace-nowrap shrink-0">Faqat Bittali</span>
                </div>
                <div className="text-lg font-bold text-purple-950 font-mono tabular-nums">
                  {savdoIshonch.toLocaleString('uz-UZ')} so‘m
                </div>
                <div className="text-[11px] text-purple-700 mt-1">
                  Bosh oshxonadan ajratilgan porsiyalar bo‘yicha toza tushum.
                </div>
              </div>
            </div>
          </div>

          {/* DEBITORLIK (KORPORATIV + TELEGRAM MINI APP QARZDORLARI) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-rose-600" /> Qarzdorlar Ro‘yxati
              </h2>
              <span className="text-xs font-mono font-bold text-rose-700">
                {debtOrders.length + debtGroupOrders.length} ta qarz
              </span>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Jami kutilayotgan qarzdorlik:{' '}
              <strong className="font-mono text-rose-700">
                {jamiQarzlar.toLocaleString('uz-UZ')} so‘m
              </strong>
            </p>

            <div className="space-y-3">
              {debtOrders.length === 0 && debtGroupOrders.length === 0 ? (
                <div className="text-xs text-emerald-600 font-medium py-4 text-center">
                  Hech qanday qarzdorlik mavjud emas.
                </div>
              ) : (
                <>
                  {debtGroupOrders.map((gOrd) => {
                    const debtSum = resolveGroupOrderEffectiveAmount(gOrd);
                    const isIshonch = gOrd.branch === 'ishonch';
                    return (
                      <div key={gOrd.id} className="p-3.5 bg-rose-50/50 border border-rose-200 rounded-lg text-xs space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-slate-900">
                              {gOrd.debtNote || gOrd.groupTitle || gOrd.orderNumber}
                            </span>
                            {gOrd.clientUsername && (
                              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                @{gOrd.clientUsername.replace(/^@/, '')}
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 ${
                              isIshonch
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {isIshonch ? 'Ishonchli Taom' : 'Osiyo Catering'}
                          </span>
                        </div>

                        <div className="text-[11px] text-slate-600">
                          {gOrd.items.map((it) => `${it.foodName} ${it.quantity}`).join(', ')}
                          {gOrd.clientPhone && gOrd.clientPhone !== 'Kiritilmagan' ? ` · ${gOrd.clientPhone}` : ''}
                        </div>

                        <div className="flex items-center justify-between text-rose-700 font-semibold">
                          <span>Qarz summasi:</span>
                          <span className="font-mono tabular-nums font-bold">
                            {debtSum.toLocaleString('uz-UZ')} so‘m
                          </span>
                        </div>

                        <div className="text-[11px] text-slate-400">
                          Telegram zakaz: {gOrd.orderNumber} • {gOrd.targetTime}
                        </div>

                        {(currentRole === 'admin' || currentRole === 'manager') && onSettleGroupOrderDebt && (
                          <div className="pt-2 border-t border-rose-200/70 flex justify-end">
                            <button
                              type="button"
                              onClick={() => onSettleGroupOrderDebt(gOrd.id, debtSum)}
                              className="px-2.5 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 transition-colors"
                            >
                              Qarzni yopish (To‘landi)
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {debtOrders.map((ord) => (
                    <div key={ord.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">{ord.client.company_name || ord.client.name}</span>
                        <span className="text-[10px] text-slate-500 font-mono">{ord.order_number}</span>
                      </div>

                      <div className="flex items-center justify-between text-slate-600">
                        <span>Jami shartnoma:</span>
                        <span className="font-mono tabular-nums">{ord.final_amount.toLocaleString('uz-UZ')} so‘m</span>
                      </div>

                      <div className="flex items-center justify-between text-rose-700 font-semibold">
                        <span>Qoldiq qarz:</span>
                        <span className="font-mono tabular-nums font-bold">
                          {ord.payment.debt_amount.toLocaleString('uz-UZ')} so‘m
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-400">
                        Muddat: {ord.payment.due_date || 'Belgilanmagan'}
                      </div>

                      {(currentRole === 'admin' || currentRole === 'manager') && (
                        <div className="pt-2 border-t border-slate-200 flex justify-end">
                          <button
                            type="button"
                            onClick={() => onSettleDebt(ord.id, ord.payment.debt_amount)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 transition-colors"
                          >
                            Qarzni yopish (To‘landi)
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
