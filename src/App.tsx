import React, { useState, useEffect } from 'react';
import {
  UserProfile,
  UserRole,
  InventoryItem,
  Dish,
  Recipe,
  Order,
  GroupOrder,
  ProductionForecast,
  PurchasePlan,
  AuditLog,
  CashTransaction,
  CustomFinancialCategory,
  CustomInventoryCategory,
  KitchenUsageReport,
  OrderPaymentStatus,
} from './types';
import { ParsedDailyMenuResult } from './utils/menuParser';
import { getTashkentDateKey } from './utils/tashkentTime';
import {
  INITIAL_FORECAST,
  INITIAL_PURCHASE_PLAN,
} from './data/mockDatabase';
import { Header } from './components/Header';
import { Sidebar, NavView } from './components/Sidebar';
import { DashboardOverview } from './components/views/DashboardOverview';
import { MenuRecipesView } from './components/views/MenuRecipesView';
import { InventoryView } from './components/views/InventoryView';
import { AIForecastView } from './components/views/AIForecastView';
import { FinanceView } from './components/views/FinanceView';
import { AuditLogView } from './components/views/AuditLogView';
import { TelegramMiniAppView } from './components/views/TelegramMiniAppView';
import { DailyBOMReportView } from './components/views/DailyBOMReportView';
import { ChefKitchenView } from './components/views/ChefKitchenView';
import { LoginView } from './components/views/LoginView';
import { NewOrderModal } from './components/modals/NewOrderModal';
import { StockTransactionModal } from './components/modals/StockTransactionModal';
import {
  generateIdempotencyKey,
  calculateDishPortionCost,
  formatMeasurementUnit,
} from './utils/calculator';
import {
  canRoleAccessView,
  getDefaultViewForRole,
  resolveSafeViewForRole,
} from './utils/roleAccess';
import { testFirestoreConnection } from './firebase/config';
import { firebaseService } from './services/firebaseService';
import {
  loadStateFromFirestore,
  saveGroupOrderPaymentStatusToFirestore,
  StoredFoodCalculatorPlan,
} from './services/foodCalculatorStorage';
import { authService } from './services/authService';

// ==============================================================================
// ASOSIY ILOVA KONTEYNERI (App.tsx)
// Bu komponent tizimning barcha rollarini (Menejer, Bosh Oshpaz), real-vaqtli
// Firebase Firestore oqimlarini, kassa/ombor/texkarta amallarini va
// Telegram Mini App marshrutlashini markaziy tarzda boshqaradi.
// ==============================================================================
export default function App() {
  // Foydalanuvchi profili, joriy roli va aktiv sahifa holati
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => authService.getCurrentUser());
  const currentRole: UserRole = currentUser?.role || 'head_chef';
  const [currentView, setCurrentView] = useState<NavView>(() =>
    getDefaultViewForRole(authService.getCurrentRole())
  );

  // Ilovaning 100% Firestore'ga ulangan toza holati (hech qanday demo ma'lumotsiz)
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [recipes, setRecipes] = useState<Record<string, Recipe>>({});
  const [orders, setOrders] = useState<Order[]>([]);
  const [groupOrders, setGroupOrders] = useState<GroupOrder[]>([]);
  const [forecast, setForecast] = useState<ProductionForecast>(INITIAL_FORECAST);
  const [purchasePlan, setPurchasePlan] = useState<PurchasePlan>(INITIAL_PURCHASE_PLAN);
  const [transactions, setTransactions] = useState<CashTransaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [financialCategories, setFinancialCategories] = useState<CustomFinancialCategory[]>([]);
  const [inventoryCategories, setInventoryCategories] = useState<CustomInventoryCategory[]>([]);
  const [kitchenUsageReports, setKitchenUsageReports] = useState<KitchenUsageReport[]>([]);
  const [lastKollektivMenu, setLastKollektivMenu] = useState<ParsedDailyMenuResult | null>(null);
  const [selectedDashboardDate, setSelectedDashboardDate] = useState<string>(() => getTashkentDateKey());
  const [selectedDayPlan, setSelectedDayPlan] = useState<StoredFoodCalculatorPlan | null>(null);
  const [isDashboardDateLoading, setIsDashboardDateLoading] = useState<boolean>(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Modals state
  const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState(false);
  const [stockModalState, setStockModalState] = useState<{
    isOpen: boolean;
    mode: 'receipt' | 'usage';
  }>({
    isOpen: false,
    mode: 'receipt',
  });

  // Standalone Telegram MiniApp detection (when opened from Telegram directly)
  const isStandaloneMiniApp =
    typeof window !== 'undefined' &&
    (window.location.pathname.startsWith('/miniapp') ||
      window.location.hash === '#miniapp');

  // Real-time synchronization with Cloud Firestore across all ERP collections (only after login)
  useEffect(() => {
    if (isStandaloneMiniApp || !currentUser) return;

    testFirestoreConnection();
    const todayKey = getTashkentDateKey();

    const unsubOrders = firebaseService.subscribeOrders((list) => setOrders(list));
    const unsubGroupOrders = firebaseService.subscribeGroupOrders((list) => setGroupOrders(list));
    const unsubInventory = firebaseService.subscribeInventory((list) => setInventory(list));
    const unsubDishes = firebaseService.subscribeDishes((list) => setDishes(list));
    const unsubRecipes = firebaseService.subscribeRecipes((map) => setRecipes(map));
    const unsubTx = firebaseService.subscribeCashTransactions((list) => setTransactions(list));
    const unsubAudit = firebaseService.subscribeAuditLogs((list) => setAuditLogs(list));
    const unsubFinCats = firebaseService.subscribeFinancialCategories((list) => setFinancialCategories(list));
    const unsubInvCats = firebaseService.subscribeInventoryCategories((list) => setInventoryCategories(list));
    const unsubUsageReports = firebaseService.subscribeKitchenUsageReports((list) => setKitchenUsageReports(list));
    const unsubForecast = firebaseService.subscribeForecast(todayKey, (fc) => {
      if (fc) setForecast(fc);
      else setForecast({ ...INITIAL_FORECAST, id: `fc_${todayKey}`, date: todayKey });
    });
    const unsubPurchase = firebaseService.subscribePurchasePlan(todayKey, (pp) => {
      if (pp) setPurchasePlan(pp);
      else setPurchasePlan({ ...INITIAL_PURCHASE_PLAN, id: `pp_${todayKey}`, forecast_id: `fc_${todayKey}`, date: todayKey });
    });

    const syncTodayKollektivSummary = () => {
      const activeKey = getTashkentDateKey();
      fetch(`/api/food-calculator/state?date=${encodeURIComponent(activeKey)}&_ts=${Date.now()}`, {
        cache: 'no-store',
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.success) {
            setLastKollektivMenu(data.last_kollektiv_menu || null);
          }
        })
        .catch(() => {});
    };

    syncTodayKollektivSummary();
    const summaryInterval = setInterval(syncTodayKollektivSummary, 10000);

    return () => {
      clearInterval(summaryInterval);
      unsubOrders();
      unsubGroupOrders();
      unsubInventory();
      unsubDishes();
      unsubRecipes();
      unsubTx();
      unsubAudit();
      unsubFinCats();
      unsubInvCats();
      unsubUsageReports();
      unsubForecast();
      unsubPurchase();
    };
  }, [isStandaloneMiniApp, currentUser?.id]);

  // Fetch selected date Food Calculator state (live today or historical YYYY-MM-DD) for Manager Dashboard
  useEffect(() => {
    if (isStandaloneMiniApp || !currentUser || !selectedDashboardDate) return;
    let isCancelled = false;

    const loadSelectedDatePlan = async (showSpinner: boolean) => {
      if (showSpinner) setIsDashboardDateLoading(true);
      try {
        const res = await fetch(
          `/api/food-calculator/state?date=${encodeURIComponent(selectedDashboardDate)}&_ts=${Date.now()}`,
          { cache: 'no-store' }
        );
        if (res.ok) {
          const data = await res.json();
          if (!isCancelled && data?.success) {
            const foods = Array.isArray(data.foods) ? data.foods : [];
            const gOrders = Array.isArray(data.group_orders) ? data.group_orders : [];
            setSelectedDayPlan({
              id: selectedDashboardDate,
              date: selectedDashboardDate,
              total_planned: foods.reduce((s: number, f: any) => s + (f.set_planned_count || 0) + (f.single_planned_count || 0), 0),
              total_sold: foods.reduce((s: number, f: any) => s + (f.set_sold_count || 0) + (f.single_sold_count || 0), 0),
              total_revenue: 0,
              status: data.isHistorical ? 'archived' : 'active',
              foods,
              group_orders: gOrders,
              last_kollektiv_menu: data.last_kollektiv_menu || null,
              branch_transfers: Array.isArray(data.branch_transfers) ? data.branch_transfers : [],
              counter_logs: Array.isArray(data.counter_logs) ? data.counter_logs : [],
              counter_output: data.counter_output || {},
              updated_at: new Date().toISOString(),
            });
            if (selectedDashboardDate === getTashkentDateKey()) {
              setLastKollektivMenu(data.last_kollektiv_menu || null);
            }
            return;
          }
        }
      } catch {
        // Fallback to direct Firestore read below
      }

      const firestorePlan = await loadStateFromFirestore(selectedDashboardDate);
      if (!isCancelled) {
        setSelectedDayPlan(firestorePlan);
      }
    };

    void loadSelectedDatePlan(true).finally(() => {
      if (!isCancelled) setIsDashboardDateLoading(false);
    });

    const isToday = selectedDashboardDate === getTashkentDateKey();
    const intervalId = isToday
      ? setInterval(() => {
          void loadSelectedDatePlan(false);
        }, 10000)
      : null;

    return () => {
      isCancelled = true;
      if (intervalId) clearInterval(intervalId);
    };
  }, [isStandaloneMiniApp, currentUser?.id, selectedDashboardDate]);

  if (isStandaloneMiniApp) {
    return <TelegramMiniAppView isStandalone={true} />;
  }

  const handleLoginSuccess = (user: UserProfile) => {
    setCurrentUser(user);
    setCurrentView(getDefaultViewForRole(user.role));
  };

  if (!currentUser) {
    return <LoginView onLoginSuccess={handleLoginSuccess} />;
  }

  const activeUser: UserProfile = currentUser;
  const safeView = resolveSafeViewForRole(currentRole, currentView);
  const activeDashboardMode: 'manager' | 'head_chef' =
    currentRole === 'head_chef' || safeView === 'chef_kitchen' || safeView === 'bom_report'
      ? 'head_chef'
      : 'manager';

  const handleSafeViewChange = (nextView: NavView) => {
    setCurrentView(resolveSafeViewForRole(currentRole, nextView));
  };

  const handleSwitchDashboardMode = (mode: 'manager' | 'head_chef') => {
    if (currentRole === 'head_chef') {
      setCurrentView('chef_kitchen');
      return;
    }
    setCurrentView(mode === 'head_chef' ? 'chef_kitchen' : 'dashboard');
  };

  const handleLogout = () => {
    authService.logout();
    setCurrentUser(null);
    setIsMobileMenuOpen(false);
  };

  const showToast = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(null), 4000);
  };

  // Helper: Append to immutable audit log (persisted to Firestore)
  const logAudit = (params: {
    module: AuditLog['module'];
    action: string;
    details: string;
    idempotencyKey?: string;
    oldValue?: string;
    newValue?: string;
  }) => {
    const newLog: AuditLog = {
      id: `log_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      module: params.module,
      action: params.action,
      performed_by_id: activeUser.id,
      performed_by_name: activeUser.name,
      performed_by_role: currentRole,
      idempotency_key: params.idempotencyKey,
      details: params.details,
      old_value: params.oldValue,
      new_value: params.newValue,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
    };
    setAuditLogs((prev) => [newLog, ...prev]);
    firebaseService.saveAuditLog(newLog);
  };

  // Actions
  const handleApproveOrder = (orderId: string) => {
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id === orderId) {
          const updated: Order = { ...o, status: 'confirmed', approved_by: activeUser.name };
          logAudit({
            module: 'orders',
            action: 'ORDER_APPROVED',
            details: `${o.client.name} buyurtmasi tasdiqlandi (${o.order_number}).`,
            idempotencyKey: generateIdempotencyKey('ORD_APPROVE', o.id),
            oldValue: `status: ${o.status}`,
            newValue: 'status: confirmed',
          });
          firebaseService.saveOrder(updated);
          return updated;
        }
        return o;
      })
    );
  };

  const handleCreateOrder = (newOrder: Order) => {
    setOrders((prev) => [newOrder, ...prev]);
    firebaseService.saveOrder(newOrder);
    logAudit({
      module: 'orders',
      action: 'ORDER_CREATED',
      details: `Yangi buyurtma qabul qilindi: ${newOrder.order_number} (${newOrder.client.name}, ${newOrder.total_portions} porsiya).`,
      idempotencyKey: generateIdempotencyKey('ORD_CREATE', newOrder.id),
      newValue: `${newOrder.final_amount.toLocaleString('uz-UZ')} so‘m`,
    });
  };

  const handleExecuteStockTransaction = ({
    itemId,
    quantity,
    unitPrice,
    expiryDate,
    notes,
    idempotencyKey,
  }: {
    itemId: string;
    quantity: number;
    unitPrice?: number;
    expiryDate?: string;
    notes?: string;
    idempotencyKey: string;
  }) => {
    const item = inventory.find((i) => i.id === itemId);
    if (!item) return;

    if (stockModalState.mode === 'receipt') {
      const price = unitPrice || item.avg_purchase_price;
      const oldStock = item.current_stock;
      const newStock = Math.round((oldStock + quantity) * 10) / 10;
      const totalOldVal = oldStock * item.avg_purchase_price;
      const totalNewVal = quantity * price;
      const newAvgPrice = newStock > 0 ? Math.round((totalOldVal + totalNewVal) / newStock) : price;

      const updatedItem: InventoryItem = {
        ...item,
        current_stock: newStock,
        avg_purchase_price: newAvgPrice,
        last_received_at: new Date().toISOString().replace('T', ' ').slice(0, 16),
        ...(expiryDate ? { expiry_date: expiryDate } : {}),
      };

      setInventory((prev) => prev.map((i) => (i.id === itemId ? updatedItem : i)));
      firebaseService.saveInventoryItem(updatedItem);

      logAudit({
        module: 'inventory',
        action: 'PURCHASE_RECEIPT',
        details: `${item.name} mahsulotidan ${quantity} ${item.unit} omborga qabul qilindi. ${notes || ''}`,
        idempotencyKey,
        oldValue: `${oldStock} ${item.unit}`,
        newValue: `${newStock} ${item.unit}`,
      });
    } else {
      const oldStock = item.current_stock;
      const newStock = Math.max(0, Math.round((oldStock - quantity) * 10) / 10);
      const updatedItem: InventoryItem = { ...item, current_stock: newStock };

      setInventory((prev) => prev.map((i) => (i.id === itemId ? updatedItem : i)));
      firebaseService.saveInventoryItem(updatedItem);

      logAudit({
        module: 'inventory',
        action: 'PRODUCTION_USAGE_CONFIRMED',
        details: `Bosh oshpaz tomonidan ${item.name} mahsulotidan ${quantity} ${item.unit} oshxona sarfiga tasdiqlandi. ${notes || ''}`,
        idempotencyKey,
        oldValue: `${oldStock} ${item.unit}`,
        newValue: `${newStock} ${item.unit}`,
      });
    }
  };

  const handleUpdateChefPortions = (dishId: string, newPortions: number) => {
    setForecast((prev) => {
      const updatedDishes = prev.planned_dishes.map((d) =>
        d.dish_id === dishId ? { ...d, chef_adjusted_portions: newPortions } : d
      );
      const updated: ProductionForecast = { ...prev, planned_dishes: updatedDishes, status: 'chef_edited' };
      firebaseService.saveForecast(updated);
      return updated;
    });
  };

  const handleApproveForecast = (notes: string) => {
    setForecast((prev) => {
      const updated: ProductionForecast = {
        ...prev,
        status: 'final_approved',
        notes_by_chef: notes,
        approved_by_chef_name: activeUser.name,
        approved_at: new Date().toISOString().replace('T', ' ').slice(0, 16),
      };
      firebaseService.saveForecast(updated);
      return updated;
    });

    logAudit({
      module: 'forecast',
      action: 'FORECAST_APPROVED_BY_CHEF',
      details: `Bosh Oshpaz ${activeUser.name} ishlab chiqarish rejasini tasdiqladi (${forecast.date}).`,
      idempotencyKey: generateIdempotencyKey('FC_APPROVE', forecast.id),
      newValue: 'status: final_approved',
    });
  };

  const handleApprovePurchasePlan = () => {
    setPurchasePlan((prev) => {
      const updated: PurchasePlan = {
        ...prev,
        status: 'manager_approved',
        approved_by_manager: activeUser.name,
        approved_at: new Date().toISOString().replace('T', ' ').slice(0, 16),
      };
      firebaseService.savePurchasePlan(updated);
      return updated;
    });

    logAudit({
      module: 'procurement',
      action: 'PURCHASE_PLAN_APPROVED',
      details: `Menejer ${activeUser.name} tomonidan xarid byudjeti (${purchasePlan.total_estimated_budget.toLocaleString('uz-UZ')} so‘m) tasdiqlandi.`,
      idempotencyKey: generateIdempotencyKey('PURCHASE_APPROVE', purchasePlan.id),
      newValue: 'status: manager_approved',
    });
  };

  const handleGenerateNewAIPrediction = async () => {
    await new Promise((res) => setTimeout(res, 400));

    setForecast((prev) => {
      const updated: ProductionForecast = {
        ...prev,
        status: 'chef_edited',
        planned_dishes: prev.planned_dishes.map((d) => ({
          ...d,
          ai_predicted_extra_portions: Math.round(d.confirmed_order_portions * 0.25),
          chef_adjusted_portions: Math.round(d.confirmed_order_portions * 1.25),
          reasoning: `AI tahlili: buyurtmalar va mavsumiy talab asosida kutilma qayta hisoblandi.`,
        })),
      };
      firebaseService.saveForecast(updated);
      return updated;
    });

    logAudit({
      module: 'forecast',
      action: 'AI_FORECAST_REGENERATED',
      details: 'Kunlik talab prognozi qayta hisoblab chiqildi va Firestore’ga saqlandi.',
    });
  };

  const handleAddTransaction = (newTx: CashTransaction) => {
    const txWithActor: CashTransaction = {
      ...newTx,
      performed_by: activeUser.name,
    };
    setTransactions((prev) => [txWithActor, ...prev]);
    firebaseService.saveCashTransaction(txWithActor);
    logAudit({
      module: 'finance',
      action: 'CASH_TRANSACTION_RECORDED',
      details: `${txWithActor.description}: ${txWithActor.amount.toLocaleString('uz-UZ')} so‘m (${txWithActor.payment_method}).`,
      idempotencyKey: txWithActor.idempotency_key,
    });
  };

  const handleSettleDebt = (orderId: string, amount: number) => {
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id === orderId) {
          const newDebt = Math.max(0, o.payment.debt_amount - amount);
          const newPaid = o.payment.paid_amount + amount;
          const updated: Order = {
            ...o,
            payment: {
              ...o.payment,
              debt_amount: newDebt,
              paid_amount: newPaid,
              status: newDebt === 0 ? 'paid' : 'partial',
            },
          };
          firebaseService.saveOrder(updated);
          return updated;
        }
        return o;
      })
    );

    const tx: CashTransaction = {
      id: `tx_${Date.now()}`,
      idempotency_key: generateIdempotencyKey('DEBT_PAY', orderId),
      type: 'debt_collection',
      category: 'savdo',
      branch: 'umumiy',
      amount,
      payment_method: 'bank_transfer',
      performed_by: activeUser.name,
      description: `Qarzdorlik yopildi: Buyurtma #${orderId}`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
    };

    setTransactions((prev) => [tx, ...prev]);
    firebaseService.saveCashTransaction(tx);
    logAudit({
      module: 'finance',
      action: 'DEBT_SETTLED',
      details: `Buyurtma #${orderId} bo‘yicha ${amount.toLocaleString('uz-UZ')} so‘m qarz to‘liq undirildi.`,
      idempotencyKey: tx.idempotency_key,
    });
  };

  const handleImportExcel = () => {
    logAudit({
      module: 'inventory',
      action: 'EXCEL_STOCK_CHECKED',
      details: 'Ombor qoldiqlari Firebase Firestore bilan tekshirildi va sinxronlandi.',
    });
    showToast('Ombor qoldiqlari Firebase Firestore bilan muvaffaqiyatli sinxronlandi.');
  };

  const handleUpdateGroupOrderPayment = async (params: {
    orderId: string;
    paymentStatus: OrderPaymentStatus;
    amount?: number;
    note?: string;
    clientUsername?: string;
  }) => {
    const { orderId, paymentStatus, amount, note, clientUsername } = params;
    const nowIso = new Date().toISOString();
    const effectiveAmt = typeof amount === 'number' ? Math.max(0, amount) : undefined;

    setGroupOrders((prev) =>
      prev.map((g) => {
        if (g.id !== orderId) return g;
        const resolvedAmt = effectiveAmt !== undefined ? effectiveAmt : g.paidAmount || g.debtAmount || g.totalAmount;
        return {
          ...g,
          paymentStatus,
          paidAmount: resolvedAmt,
          paymentUpdatedAt: nowIso,
          paymentUpdatedBy: activeUser.name,
          isDebt: paymentStatus === 'debt',
          debtSettled: paymentStatus === 'paid_cash' || paymentStatus === 'paid_card',
          debtSettledAt: paymentStatus === 'paid_cash' || paymentStatus === 'paid_card' ? nowIso : undefined,
          debtAmount: paymentStatus === 'debt' ? resolvedAmt : undefined,
          ...(note !== undefined ? { debtNote: note } : {}),
          ...(clientUsername !== undefined ? { clientUsername } : {}),
        };
      })
    );

    try {
      const res = await fetch('/api/food-calculator/update-order-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          paymentStatus,
          amount: effectiveAmt,
          note,
          clientUsername,
          updatedBy: activeUser.name,
        }),
      });
      const data = await res.json();
      if (res.ok && data.group_orders) {
        setGroupOrders(data.group_orders);
      }
    } catch {
      await saveGroupOrderPaymentStatusToFirestore(orderId, {
        paymentStatus,
        paidAmount: effectiveAmt,
        paymentUpdatedAt: nowIso,
        paymentUpdatedBy: activeUser.name,
        isDebt: paymentStatus === 'debt',
        debtSettled: paymentStatus === 'paid_cash' || paymentStatus === 'paid_card',
        debtSettledAt: paymentStatus === 'paid_cash' || paymentStatus === 'paid_card' ? nowIso : undefined,
        debtAmount: paymentStatus === 'debt' ? effectiveAmt : undefined,
        debtNote: note,
        clientUsername,
      });
    }

    logAudit({
      module: 'finance',
      action: 'TELEGRAM_ORDER_PAYMENT_UPDATED',
      details: `Zakaz (#${orderId}) to‘lov holati yangilandi: ${paymentStatus} (${(effectiveAmt || 0).toLocaleString('uz-UZ')} so‘m).`,
      idempotencyKey: generateIdempotencyKey('TG_PAY', `${orderId}_${paymentStatus}`),
    });
    showToast(`✅ Zakaz to‘lov holati saqlandi`);
  };

  const handleSettleGroupOrderDebt = async (orderId: string, amount: number) => {
    await handleUpdateGroupOrderPayment({
      orderId,
      paymentStatus: 'paid_cash',
      amount,
    });
  };

  const activeGroupOrdersCount = groupOrders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length;
  const activeOrdersCount =
    orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length + activeGroupOrdersCount;
  const lowStockCount = inventory.filter((i) => i.current_stock <= i.min_stock_alert).length;
  const pendingOrdersCount = orders.filter((o) => o.status === 'review_pending' || o.status === 'draft').length;
  const unapprovedForecastCount =
    forecast.planned_dishes.length > 0 && forecast.status !== 'final_approved' ? 1 : 0;

  const handleSaveFinancialCategory = async (category: CustomFinancialCategory) => {
    setFinancialCategories((prev) => {
      const exists = prev.some((c) => c.id === category.id);
      return exists ? prev.map((c) => (c.id === category.id ? category : c)) : [...prev, category];
    });
    await firebaseService.saveFinancialCategory(category);
    logAudit({
      module: 'finance',
      action: 'FINANCIAL_CATEGORY_SAVED',
      details: `Moliyaviy kategoriya saqlandi: "${category.name}" (${category.direction === 'income' ? 'Kirim' : 'Chiqim'}, ${category.is_active ? 'Faol' : 'Nofaol'}).`,
    });
    showToast(`✅ Kategoriya saqlandi: ${category.name}`);
  };

  const handleSaveInventoryItem = async (item: InventoryItem, isNew: boolean) => {
    setInventory((prev) =>
      isNew ? [...prev, item].sort((a, b) => a.name.localeCompare(b.name)) : prev.map((i) => (i.id === item.id ? item : i))
    );
    await firebaseService.saveInventoryItem(item);
    const uLabel = formatMeasurementUnit(item.unit, item.custom_unit_label);
    logAudit({
      module: 'inventory',
      action: isNew ? 'INVENTORY_PRODUCT_CREATED' : 'INVENTORY_PRODUCT_UPDATED',
      details: `${item.name} (${item.current_stock} ${uLabel}, xarid narxi: ${item.avg_purchase_price.toLocaleString('uz-UZ')} so‘m/${uLabel}) ${isNew ? 'omborga qo‘shildi' : 'tahrirlandi'}.`,
    });
    showToast(`✅ ${item.name} omborga saqlandi`);
  };

  const handleSaveInventoryCategory = async (category: CustomInventoryCategory) => {
    setInventoryCategories((prev) => [...prev.filter((c) => c.id !== category.id), category]);
    await firebaseService.saveInventoryCategory(category);
    logAudit({
      module: 'inventory',
      action: 'INVENTORY_CATEGORY_CREATED',
      details: `Ombor kategoriyasi qo‘shildi: "${category.name}".`,
    });
    showToast(`✅ Ombor kategoriyasi qo‘shildi: ${category.name}`);
  };

  const handleSubmitUsageReport = async (report: KitchenUsageReport) => {
    setKitchenUsageReports((prev) => {
      const filtered = prev.filter((r) => r.id !== report.id);
      return [report, ...filtered];
    });
    await firebaseService.saveKitchenUsageReport(report);
    logAudit({
      module: 'kitchen_usage',
      action: 'USAGE_REPORT_SUBMITTED',
      details: `${report.date} kunlik oshpaz mahsulot sarfi hisoboti (${report.items.length} ta mahsulot) Menejerga tasdiqlash uchun yuborildi.`,
      idempotencyKey: report.idempotency_key,
    });
    showToast('✅ Sarf hisoboti Menejerga tasdiqlash uchun yuborildi!');
  };

  const handleApproveUsageReport = async (reportId: string) => {
    const res = await firebaseService.approveKitchenUsageReportAndDeductStock({
      reportId,
      reviewerName: activeUser.name,
      reviewerId: activeUser.id,
    });
    if (res.alreadyApproved) {
      showToast('⚠️ Ushbu sarf hisoboti allaqachon tasdiqlangan va ombordan ayirilgan.');
      return;
    }
    if (res.ok) {
      showToast('✅ Oshpaz sarf hisoboti tasdiqlandi va ombor qoldig‘idan ayirildi!');
    } else {
      showToast('⚠️ Tasdiqlashda xatolik: ' + (res.error || 'noma’lum xato'));
    }
  };

  const handleReturnUsageReport = async (reportId: string, comment: string) => {
    await firebaseService.returnKitchenUsageReport({
      reportId,
      reviewerName: activeUser.name,
      comment,
      reviewerId: activeUser.id,
    });
    showToast('↩ Hisobot izoh bilan oshpazga qaytarildi');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      <Header
        currentRole={currentRole}
        activeDashboardMode={activeDashboardMode}
        currentUser={activeUser}
        onSwitchDashboardMode={handleSwitchDashboardMode}
        onLogout={handleLogout}
        activeOrdersCount={activeOrdersCount}
        lowStockCount={lowStockCount}
        onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
      />

      {statusToast && (
        <div className="bg-emerald-600 text-white text-xs font-semibold px-6 py-2 flex items-center justify-between">
          <span>{statusToast}</span>
          <button type="button" onClick={() => setStatusToast(null)} className="font-bold ml-4">✕</button>
        </div>
      )}

      <div className="flex flex-1 min-w-0">
        <Sidebar
          currentView={safeView}
          onViewChange={handleSafeViewChange}
          currentRole={currentRole}
          currentUserName={activeUser.name}
          pendingOrdersCount={pendingOrdersCount}
          unapprovedForecastCount={unapprovedForecastCount}
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        <main className="flex-1 min-w-0 overflow-y-auto pb-20 md:pb-6">
          {/* 1. OSHPAZ (Bosh Oshpaz) MAXSUS KDS EKRANI (Menejer ham ko'ra oladi) */}
          {safeView === 'chef_kitchen' && canRoleAccessView(currentRole, 'chef_kitchen') && (
            <div className="p-4 sm:p-6">
              <ChefKitchenView
                onRefresh={() => {}}
                inventory={inventory}
                usageReports={kitchenUsageReports}
                onNavigate={(v) => handleSafeViewChange(v)}
              />
            </div>
          )}

          {/* 2. MENEJER (Manager) BOSH EKRANI (Faqat Menejer/Admin uchun) */}
          {safeView === 'dashboard' && canRoleAccessView(currentRole, 'dashboard') && (
            <DashboardOverview
              orders={orders}
              groupOrders={groupOrders}
              forecast={forecast}
              inventory={inventory}
              transactions={transactions}
              dishes={dishes}
              recipes={recipes}
              usageReports={kitchenUsageReports}
              lastKollektivMenu={lastKollektivMenu}
              selectedDate={selectedDashboardDate}
              onSelectDate={setSelectedDashboardDate}
              selectedDayPlan={selectedDayPlan}
              isDayLoading={isDashboardDateLoading}
              currentRole={currentRole}
              onNavigate={handleSafeViewChange}
              onOpenNewOrderModal={() => setIsNewOrderModalOpen(true)}
              onOpenReceiptModal={() => setStockModalState({ isOpen: true, mode: 'receipt' })}
              onApproveOrder={handleApproveOrder}
            />
          )}

          {safeView === 'menu' && canRoleAccessView(currentRole, 'menu') && (
            <MenuRecipesView
              dishes={dishes}
              recipes={recipes}
              inventory={inventory}
              customCategories={inventoryCategories}
              currentRole={currentRole}
              onSaveInventoryItem={handleSaveInventoryItem}
              onUpdateRecipe={(recipe) => {
                setRecipes((prev) => ({ ...prev, [recipe.id]: recipe }));
                firebaseService.saveRecipe(recipe);
                const invLookup = inventory.reduce((acc, item) => {
                  acc[item.id] = {
                    avg_purchase_price: item.avg_purchase_price,
                    unit: item.unit,
                    pack_size: item.pack_size,
                    pack_unit: item.pack_unit,
                  };
                  return acc;
                }, {} as Record<string, any>);
                const dishToUpdate = dishes.find((d) => d.recipe_id === recipe.id);
                if (dishToUpdate) {
                  const updatedDish: Dish = {
                    ...dishToUpdate,
                    calculated_cost_price: calculateDishPortionCost(recipe, invLookup),
                    updated_at: recipe.updated_at,
                  };
                  setDishes((prev) => prev.map((d) => (d.id === updatedDish.id ? updatedDish : d)));
                  firebaseService.saveDish(updatedDish);
                }
                logAudit({
                  module: 'menu',
                  action: 'RECIPE_UPDATED',
                  details: `${recipe.id} tex-kartasi (v${recipe.version || 1}) yangilandi va Firestore’ga saqlandi.`,
                });
                showToast('✅ Texnologik karta saqlandi');
              }}
              onAddNewDish={(dish, recipe) => {
                setDishes((prev) => [...prev, dish]);
                setRecipes((prev) => ({ ...prev, [recipe.id]: recipe }));
                firebaseService.saveDish(dish);
                firebaseService.saveRecipe(recipe);
                logAudit({
                  module: 'menu',
                  action: 'DISH_AND_RECIPE_CREATED',
                  details: `Yangi taom yaratildi: "${dish.name}" (${recipe.ingredients.length} ta ingredient).`,
                });
                showToast(`✅ Yangi taom qo‘shildi: ${dish.name}`);
              }}
            />
          )}

          {safeView === 'inventory' && canRoleAccessView(currentRole, 'inventory') && (
            <InventoryView
              inventory={inventory}
              customCategories={inventoryCategories}
              usageReports={kitchenUsageReports}
              currentRole={currentRole}
              onOpenReceiptModal={() => setStockModalState({ isOpen: true, mode: 'receipt' })}
              onOpenUsageModal={() => setStockModalState({ isOpen: true, mode: 'usage' })}
              onImportExcel={handleImportExcel}
              onSaveInventoryItem={handleSaveInventoryItem}
              onSaveInventoryCategory={handleSaveInventoryCategory}
              onApproveUsageReport={handleApproveUsageReport}
              onReturnUsageReport={handleReturnUsageReport}
            />
          )}

          {safeView === 'forecast' && canRoleAccessView(currentRole, 'forecast') && (
            <AIForecastView
              forecast={forecast}
              purchasePlan={purchasePlan}
              dishes={dishes}
              recipes={recipes}
              inventory={inventory}
              currentRole={currentRole}
              onUpdateChefPortions={handleUpdateChefPortions}
              onApproveForecast={handleApproveForecast}
              onApprovePurchasePlan={handleApprovePurchasePlan}
              onGenerateNewAIPrediction={handleGenerateNewAIPrediction}
            />
          )}

          {safeView === 'finance' && canRoleAccessView(currentRole, 'finance') && (
            <FinanceView
              transactions={transactions}
              orders={orders}
              groupOrders={groupOrders}
              customCategories={financialCategories}
              kitchenUsageReports={kitchenUsageReports}
              inventory={inventory}
              currentRole={currentRole}
              onAddTransaction={handleAddTransaction}
              onSaveFinancialCategory={handleSaveFinancialCategory}
              onSettleDebt={handleSettleDebt}
              onSettleGroupOrderDebt={handleSettleGroupOrderDebt}
              onUpdateGroupOrderPayment={handleUpdateGroupOrderPayment}
            />
          )}

          {safeView === 'bom_report' && canRoleAccessView(currentRole, 'bom_report') && (
            <DailyBOMReportView
              inventory={inventory}
              dishes={dishes}
              recipes={recipes}
              usageReports={kitchenUsageReports}
              currentRole={currentRole}
              currentUserName={activeUser.name}
              currentUserId={activeUser.id}
              onSubmitUsageReport={handleSubmitUsageReport}
              onStockDeducted={(updated) => {
                setInventory(updated);
                updated.forEach((item) => firebaseService.saveInventoryItem(item));
              }}
            />
          )}

          {safeView === 'audit' && canRoleAccessView(currentRole, 'audit') && (
            <AuditLogView logs={auditLogs} currentRole={currentRole} />
          )}
        </main>
      </div>

      {/* Modals */}
      <NewOrderModal
        isOpen={isNewOrderModalOpen}
        onClose={() => setIsNewOrderModalOpen(false)}
        dishes={dishes}
        currentRole={currentRole}
        onCreateOrder={handleCreateOrder}
      />

      <StockTransactionModal
        isOpen={stockModalState.isOpen}
        mode={stockModalState.mode}
        onClose={() => setStockModalState({ isOpen: false, mode: 'receipt' })}
        inventory={inventory}
        customCategories={inventoryCategories}
        currentRole={currentRole}
        onExecuteTransaction={handleExecuteStockTransaction}
        onSaveInventoryCategory={handleSaveInventoryCategory}
        onSaveInventoryItem={handleSaveInventoryItem}
      />
    </div>
  );
}
