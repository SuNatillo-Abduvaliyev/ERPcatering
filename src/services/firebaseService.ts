import {
  collection,
  doc,
  setDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  runTransaction,
} from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import {
  Order,
  GroupOrder,
  Dish,
  InventoryItem,
  Recipe,
  AuditLog,
  CashTransaction,
  ProductionForecast,
  PurchasePlan,
  CustomFinancialCategory,
  CustomInventoryCategory,
  KitchenUsageReport,
} from '../types';
import { convertUnit } from '../utils/calculator';
import { getTashkentDateKey } from '../utils/tashkentTime';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
  };
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
    },
  };
  console.warn('Firestore Operation Notice:', JSON.stringify(errInfo));
}

/**
 * Firestore undefined qiymatlarni qabul qilmaydi, shuning uchun ularni tozalash kerak.
 */
function cleanFirestoreData(data: any): any {
  if (data === null || data === undefined) return null;
  if (Array.isArray(data)) {
    return data.map(cleanFirestoreData);
  }
  if (typeof data === 'object') {
    const cleaned: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) {
        cleaned[key] = cleanFirestoreData(value);
      }
    }
    return cleaned;
  }
  return data;
}

export const firebaseService = {
  // 1. ORDERS (Real-time)
  subscribeOrders(onUpdate: (orders: Order[]) => void) {
    const path = 'orders';
    return onSnapshot(
      collection(db, path),
      (snapshot) => {
        const orders: Order[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as any;
          // Faqat to'liq Order tuzilmasiga ega hujjatlarni olish
          if (data && data.client && data.payment) {
            orders.push(data as Order);
          }
        });
        orders.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
        onUpdate(orders);
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
  },

  async saveOrder(order: Order): Promise<void> {
    const path = `orders/${order.id}`;
    try {
      await setDoc(doc(db, 'orders', order.id), cleanFirestoreData(order), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  },

  // 2. TELEGRAM GROUP ORDERS (Real-time)
  subscribeGroupOrders(onUpdate: (orders: GroupOrder[]) => void) {
    const path = 'group_orders';
    return onSnapshot(
      collection(db, path),
      (snapshot) => {
        const list: GroupOrder[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as GroupOrder);
        });
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        onUpdate(list);
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
  },

  // 3. INVENTORY ITEMS (Real-time)
  subscribeInventory(onUpdate: (items: InventoryItem[]) => void) {
    const path = 'inventory_items';
    return onSnapshot(
      collection(db, path),
      (snapshot) => {
        const items: InventoryItem[] = [];
        snapshot.forEach((docSnap) => {
          items.push(docSnap.data() as InventoryItem);
        });
        items.sort((a, b) => a.name.localeCompare(b.name));
        onUpdate(items);
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
  },

  async saveInventoryItem(item: InventoryItem): Promise<void> {
    const path = `inventory_items/${item.id}`;
    try {
      await setDoc(doc(db, 'inventory_items', item.id), cleanFirestoreData(item), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  },

  // 4. DISHES & RECIPES (Real-time)
  subscribeDishes(onUpdate: (dishes: Dish[]) => void) {
    const path = 'dishes';
    return onSnapshot(
      collection(db, path),
      (snapshot) => {
        const dishes: Dish[] = [];
        snapshot.forEach((docSnap) => {
          dishes.push(docSnap.data() as Dish);
        });
        dishes.sort((a, b) => a.name.localeCompare(b.name));
        onUpdate(dishes);
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
  },

  async saveDish(dish: Dish): Promise<void> {
    const path = `dishes/${dish.id}`;
    try {
      await setDoc(doc(db, 'dishes', dish.id), cleanFirestoreData(dish), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  },

  subscribeRecipes(onUpdate: (recipes: Record<string, Recipe>) => void) {
    const path = 'recipes';
    return onSnapshot(
      collection(db, path),
      (snapshot) => {
        const map: Record<string, Recipe> = {};
        snapshot.forEach((docSnap) => {
          const rec = docSnap.data() as Recipe;
          map[rec.id] = rec;
        });
        onUpdate(map);
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
  },

  async saveRecipe(recipe: Recipe): Promise<void> {
    const path = `recipes/${recipe.id}`;
    try {
      await setDoc(doc(db, 'recipes', recipe.id), cleanFirestoreData(recipe), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  },

  // 5. CASH TRANSACTIONS / BUXGALTERIYA (Real-time)
  subscribeCashTransactions(onUpdate: (txs: CashTransaction[]) => void) {
    const path = 'cash_transactions';
    return onSnapshot(
      collection(db, path),
      (snapshot) => {
        const list: CashTransaction[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as CashTransaction);
        });
        list.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
        onUpdate(list);
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
  },

  async saveCashTransaction(tx: CashTransaction): Promise<void> {
    const path = `cash_transactions/${tx.id}`;
    try {
      await setDoc(doc(db, 'cash_transactions', tx.id), cleanFirestoreData(tx), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  },

  // 6. FORECAST & PURCHASE PLAN (Real-time)
  subscribeForecast(dateKey: string, onUpdate: (forecast: ProductionForecast | null) => void) {
    const docId = `fc_${dateKey}`;
    const path = `production_forecasts/${docId}`;
    return onSnapshot(
      doc(db, 'production_forecasts', docId),
      (snapshot) => {
        onUpdate(snapshot.exists() ? (snapshot.data() as ProductionForecast) : null);
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
  },

  async saveForecast(forecast: ProductionForecast): Promise<void> {
    const path = `production_forecasts/${forecast.id}`;
    try {
      await setDoc(doc(db, 'production_forecasts', forecast.id), cleanFirestoreData(forecast), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  },

  subscribePurchasePlan(dateKey: string, onUpdate: (plan: PurchasePlan | null) => void) {
    const docId = `pp_${dateKey}`;
    const path = `purchase_plans/${docId}`;
    return onSnapshot(
      doc(db, 'purchase_plans', docId),
      (snapshot) => {
        onUpdate(snapshot.exists() ? (snapshot.data() as PurchasePlan) : null);
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
  },

  async savePurchasePlan(plan: PurchasePlan): Promise<void> {
    const path = `purchase_plans/${plan.id}`;
    try {
      await setDoc(doc(db, 'purchase_plans', plan.id), cleanFirestoreData(plan), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  },

  // 7. AUDIT LOGS (Real-time append-only)
  subscribeAuditLogs(onUpdate: (logs: AuditLog[]) => void) {
    const path = 'audit_logs';
    const q = query(collection(db, path), orderBy('timestamp', 'desc'), limit(100));
    let clearedAtMs = 0;
    let clearedBefore = '';
    let latestRaw: Array<{ id: string; data: AuditLog }> = [];

    const emitFiltered = () => {
      const logs: AuditLog[] = [];
      for (const entry of latestRaw) {
        if (entry.id.startsWith('demo_')) continue;
        if (clearedAtMs > 0) {
          const idEpochMatch = /^log_(\d+)/.exec(entry.id);
          if (idEpochMatch) {
            if (Number(idEpochMatch[1]) <= clearedAtMs) continue;
          } else if (clearedBefore && (entry.data.timestamp || '') <= clearedBefore) {
            continue;
          }
        }
        logs.push(entry.data);
      }
      onUpdate(logs);
    };

    const unsubReset = onSnapshot(
      doc(db, 'bot_settings', 'audit_reset'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { cleared_at_ms?: number; cleared_before?: string };
          clearedAtMs = typeof data.cleared_at_ms === 'number' ? data.cleared_at_ms : 0;
          clearedBefore = typeof data.cleared_before === 'string' ? data.cleared_before : '';
        } else {
          clearedAtMs = 0;
          clearedBefore = '';
        }
        emitFiltered();
      },
      () => {
        // Ignore read issue on reset marker
      }
    );

    const unsubLogs = onSnapshot(
      q,
      (snapshot) => {
        latestRaw = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          data: docSnap.data() as AuditLog,
        }));
        emitFiltered();
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );

    return () => {
      unsubReset();
      unsubLogs();
    };
  },

  async saveAuditLog(log: AuditLog): Promise<void> {
    const path = `audit_logs/${log.id}`;
    try {
      await setDoc(doc(db, 'audit_logs', log.id), cleanFirestoreData(log));
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  },

  // 8. DAILY PRODUCTION PLAN & BOM
  async saveDailyProductionPlan(plan: any): Promise<void> {
    const planId = plan.id || getTashkentDateKey();
    const path = `daily_production_plans/${planId}`;
    try {
      await setDoc(doc(db, 'daily_production_plans', planId), cleanFirestoreData(plan), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  },

  subscribeDailyProductionPlan(dateKey: string, onUpdate: (plan: any) => void) {
    const path = `daily_production_plans/${dateKey}`;
    return onSnapshot(
      doc(db, 'daily_production_plans', dateKey),
      (snapshot) => {
        if (snapshot.exists()) {
          onUpdate(snapshot.data());
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
  },

  async saveDailyBOMReport(report: any): Promise<void> {
    const reportId = report.id || getTashkentDateKey();
    const path = `daily_bom_reports/${reportId}`;
    try {
      await setDoc(doc(db, 'daily_bom_reports', reportId), cleanFirestoreData(report), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  },

  // 9. CUSTOM FINANCIAL CATEGORIES (Real-time)
  subscribeFinancialCategories(onUpdate: (categories: CustomFinancialCategory[]) => void) {
    const path = 'financial_categories';
    return onSnapshot(
      collection(db, path),
      (snapshot) => {
        const list: CustomFinancialCategory[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as CustomFinancialCategory);
        });
        list.sort((a, b) => a.name.localeCompare(b.name));
        onUpdate(list);
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
  },

  async saveFinancialCategory(category: CustomFinancialCategory): Promise<void> {
    const path = `financial_categories/${category.id}`;
    try {
      await setDoc(doc(db, 'financial_categories', category.id), cleanFirestoreData(category), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  },

  // 10. CUSTOM INVENTORY CATEGORIES (Real-time)
  subscribeInventoryCategories(onUpdate: (categories: CustomInventoryCategory[]) => void) {
    const path = 'inventory_categories';
    return onSnapshot(
      collection(db, path),
      (snapshot) => {
        const list: CustomInventoryCategory[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as CustomInventoryCategory);
        });
        list.sort((a, b) => a.name.localeCompare(b.name));
        onUpdate(list);
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
  },

  async saveInventoryCategory(category: CustomInventoryCategory): Promise<void> {
    const path = `inventory_categories/${category.id}`;
    try {
      await setDoc(doc(db, 'inventory_categories', category.id), cleanFirestoreData(category), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  },

  // 11. KITCHEN USAGE REPORTS (Oshpaz -> Menejer tasdiqlash oqimi)
  subscribeKitchenUsageReports(onUpdate: (reports: KitchenUsageReport[]) => void) {
    const path = 'kitchen_usage_reports';
    return onSnapshot(
      collection(db, path),
      (snapshot) => {
        const list: KitchenUsageReport[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as KitchenUsageReport);
        });
        list.sort((a, b) => (b.updated_at || b.created_at || '').localeCompare(a.updated_at || a.created_at || ''));
        onUpdate(list);
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
  },

  async saveKitchenUsageReport(report: KitchenUsageReport): Promise<void> {
    const path = `kitchen_usage_reports/${report.id}`;
    try {
      await setDoc(doc(db, 'kitchen_usage_reports', report.id), cleanFirestoreData(report), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  },

  async approveKitchenUsageReportAndDeductStock(params: {
    reportId: string;
    reviewerName: string;
    reviewerId?: string;
  }): Promise<{ ok: boolean; alreadyApproved?: boolean; updatedReport?: KitchenUsageReport; error?: string }> {
    const { reportId, reviewerName, reviewerId = 'staff_manager_01' } = params;
    const reportRef = doc(db, 'kitchen_usage_reports', reportId);
    const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 16);

    try {
      const result = await runTransaction(db, async (tx) => {
        const reportSnap = await tx.get(reportRef);
        if (!reportSnap.exists()) {
          throw new Error('Hisobot topilmadi');
        }
        const report = reportSnap.data() as KitchenUsageReport;
        if (report.status === 'approved' || report.is_stock_deducted) {
          return { ok: false, alreadyApproved: true, updatedReport: report };
        }

        // Read all inventory docs BEFORE writes (Firestore transaction invariant)
        const invReads: Array<{
          ref: ReturnType<typeof doc>;
          snap: Awaited<ReturnType<typeof tx.get>>;
          deductAmount: number;
        }> = [];

        for (const line of report.items || []) {
          if (line.actual_quantity <= 0) continue;
          const invRef = doc(db, 'inventory_items', line.ingredient_id);
          const invSnap = await tx.get(invRef);
          if (invSnap.exists()) {
            const invData = invSnap.data() as InventoryItem;
            const deductAmount = convertUnit(line.actual_quantity, line.unit, invData.unit, {
              pack_size: invData.pack_size,
              pack_unit: invData.pack_unit,
            });
            invReads.push({ ref: invRef, snap: invSnap, deductAmount });
          }
        }

        let totalCogsCost = 0;
        for (const entry of invReads) {
          const invData = entry.snap.data() as InventoryItem;
          const nextStock = Math.max(0, Math.round((invData.current_stock - entry.deductAmount) * 1000) / 1000);
          totalCogsCost += entry.deductAmount * (invData.avg_purchase_price || 0);
          tx.set(entry.ref, cleanFirestoreData({ ...invData, current_stock: nextStock }), { merge: true });
        }

        const roundedCogs = Math.round(totalCogsCost);
        const updatedReport: KitchenUsageReport = {
          ...report,
          status: 'approved',
          is_stock_deducted: true,
          total_cogs_cost: roundedCogs,
          reviewed_by_name: reviewerName,
          reviewed_at: nowIso,
          updated_at: nowIso,
        };
        tx.set(reportRef, cleanFirestoreData(updatedReport), { merge: true });

        const auditId = `log_usage_approve_${reportId}_${Date.now()}`;
        const auditEntry: AuditLog = {
          id: auditId,
          module: 'kitchen_usage',
          action: 'USAGE_REPORT_APPROVED',
          performed_by_id: reviewerId,
          performed_by_name: reviewerName,
          performed_by_role: 'manager',
          idempotency_key: report.idempotency_key,
          details: `${report.date} kunlik oshpaz mahsulot sarfi hisoboti (${report.items.length} ta xomashyo, ${roundedCogs.toLocaleString('uz-UZ')} so‘m COGS) tasdiqlandi va ombor qoldig‘idan ayirildi.`,
          old_value: `status: ${report.status}`,
          new_value: 'status: approved, is_stock_deducted: true',
          timestamp: nowIso,
        };
        tx.set(doc(db, 'audit_logs', auditId), cleanFirestoreData(auditEntry));

        return { ok: true, updatedReport };
      });
      return result;
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `kitchen_usage_reports/${reportId}`);
      return { ok: false, error: err?.message || 'Transaction failed' };
    }
  },

  async returnKitchenUsageReport(params: {
    reportId: string;
    reviewerName: string;
    comment: string;
    reviewerId?: string;
  }): Promise<void> {
    const { reportId, reviewerName, comment, reviewerId = 'staff_manager_01' } = params;
    const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 16);
    const path = `kitchen_usage_reports/${reportId}`;
    try {
      await setDoc(
        doc(db, 'kitchen_usage_reports', reportId),
        cleanFirestoreData({
          status: 'returned',
          manager_comment: comment,
          reviewed_by_name: reviewerName,
          reviewed_at: nowIso,
          updated_at: nowIso,
        }),
        { merge: true }
      );
      const auditId = `log_usage_return_${reportId}_${Date.now()}`;
      await setDoc(
        doc(db, 'audit_logs', auditId),
        cleanFirestoreData({
          id: auditId,
          module: 'kitchen_usage',
          action: 'USAGE_REPORT_RETURNED',
          performed_by_id: reviewerId,
          performed_by_name: reviewerName,
          performed_by_role: 'manager',
          details: `Oshpaz mahsulot sarfi hisoboti izoh bilan qaytarildi: "${comment}"`,
          new_value: 'status: returned',
          timestamp: nowIso,
        } satisfies AuditLog)
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  },
};
