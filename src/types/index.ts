export type UserRole = 'admin' | 'manager' | 'head_chef';

export type MeasurementUnit = 'kg' | 'g' | 'l' | 'ml' | 'pcs' | 'quti' | 'pachka' | 'other';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  avatar?: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  current_stock: number; // in base unit (kg, l, pcs, etc.)
  unit: MeasurementUnit;
  custom_unit_label?: string;
  pack_size?: number;
  pack_unit?: MeasurementUnit;
  min_stock_alert: number;
  avg_purchase_price: number; // so'm per base unit
  last_received_at?: string;
  shelf_life_days?: number;
  expiry_date?: string; // YYYY-MM-DD (yaroqlilik muddati)
  stock_status?: 'normal' | 'use_soon' | 'expired' | 'out_of_stock';
}

export interface CustomInventoryCategory {
  id: string;
  name: string;
  description?: string;
  is_active: boolean;
  created_at: string;
}

export interface RecipeIngredient {
  ingredient_id: string;
  ingredient_name: string;
  gross_quantity: number; // Brutto (masalan 1.2 kg tozalashdan oldin)
  net_quantity: number; // Netto (masalan 1.0 kg tozalangan)
  unit: MeasurementUnit;
  waste_percentage: number; // masalan 16.7%
}

export interface Recipe {
  id: string;
  dish_id: string;
  base_portions: number;
  ingredients: RecipeIngredient[];
  preparation_instructions: string;
  chef_notes?: string;
  version?: number;
  last_updated_by: string;
  updated_at: string;
}

export interface Dish {
  id: string;
  name: string;
  category: 'hot_dish' | 'soup' | 'salad' | 'dessert' | 'beverage';
  portion_size: number; // gramms or ml
  sale_price: number; // so'm
  calculated_cost_price: number; // so'm
  is_active: boolean;
  recipe_id: string;
  created_at: string;
  updated_at: string;
  remaining_portions?: number;
  is_sold_out?: boolean;
  description?: string;
}

export interface InventoryTransaction {
  id: string;
  idempotency_key: string;
  item_id: string;
  item_name: string;
  type: 'purchase_receipt' | 'production_usage' | 'spoilage_writeoff' | 'inventory_adjustment';
  quantity: number; // musbat kirim, manfiy chiqim
  unit: MeasurementUnit;
  unit_price: number;
  total_amount: number;
  reference_id?: string; // order_id or purchase_id
  performed_by_id: string;
  performed_by_name: string;
  performed_by_role: UserRole;
  verified_by?: string;
  timestamp: string;
  notes?: string;
}

export interface OrderItem {
  dish_id: string;
  dish_name: string;
  portions: number;
  unit_price: number;
  total_price: number;
}

export interface Order {
  id: string;
  order_number: string;
  source: 'telegram' | 'instagram' | 'phone' | 'corporate_portal';
  client: {
    id?: string;
    name: string;
    phone: string;
    company_name?: string;
    is_corporate: boolean;
  };
  event_date: string; // YYYY-MM-DD
  event_time: string; // HH:mm
  delivery_type: 'delivery' | 'pickup' | 'on_site_catering';
  delivery_address?: string;
  items: OrderItem[];
  total_portions: number;
  total_amount: number;
  discount_amount: number;
  final_amount: number;
  payment: {
    method: 'cash' | 'card' | 'bank_transfer' | 'debt';
    status: 'unpaid' | 'partial' | 'paid' | 'overdue';
    paid_amount: number;
    debt_amount: number;
    due_date?: string;
  };
  status: 'draft' | 'review_pending' | 'confirmed' | 'in_preparation' | 'ready' | 'delivered' | 'cancelled';
  ai_parsed_raw_message?: string;
  approved_by?: string;
  created_at: string;
  updated_at: string;
}

export interface PlannedDishForecast {
  dish_id: string;
  dish_name: string;
  confirmed_order_portions: number;
  ai_predicted_extra_portions: number;
  chef_adjusted_portions: number;
  reasoning?: string;
}

export interface ProductionForecast {
  id: string;
  date: string;
  day_of_week: string;
  status: 'ai_generated' | 'chef_edited' | 'final_approved';
  planned_dishes: PlannedDishForecast[];
  notes_by_chef?: string;
  approved_by_chef_name?: string;
  approved_at?: string;
  created_at: string;
}

export interface PurchaseItem {
  ingredient_id: string;
  name: string;
  unit: MeasurementUnit;
  needed_for_production: number;
  current_in_stock: number;
  deficit_to_buy: number;
  estimated_price_per_unit: number;
  estimated_total_cost: number;
  is_purchased?: boolean;
}

export interface PurchasePlan {
  id: string;
  forecast_id: string;
  date: string;
  status: 'draft' | 'manager_approved' | 'purchased_and_received';
  items: PurchaseItem[];
  total_estimated_budget: number;
  approved_by_manager?: string;
  approved_at?: string;
  created_at: string;
}

export type AccountingCategory = 
  | 'savdo' // Savdo tushumi (Valovaya tushum)
  | 'zakup' // Xomashyo, go'sht, sabzavot, idishlar xaridi (COGS / Abarot)
  | 'harajat_ish_haqi' // Ish haqi (Oshpaz, xodimlar)
  | 'harajat_ijara' // Bino ijarasi
  | 'harajat_kommunal' // Gaz, svet, suv
  | 'harajat_transport' // Kuryer va benzin xarajati
  | 'harajat_boshqa' // Boshqa operatsion harajatlar
  | 'debt_collection' // Qarz undirish
  | 'custom_income'
  | 'custom_expense';

export interface CustomFinancialCategory {
  id: string;
  name: string;
  direction: 'income' | 'expense';
  notes?: string;
  is_active: boolean;
  created_at: string;
}

export interface CashTransaction {
  id: string;
  idempotency_key: string;
  type: 'order_income' | 'purchase_expense' | 'operational_expense' | 'debt_collection';
  category?: AccountingCategory;
  custom_category_id?: string;
  custom_category_name?: string;
  branch?: 'osiyo' | 'ishonch' | 'umumiy';
  amount: number;
  payment_method: 'cash' | 'card' | 'bank_transfer';
  reference_id?: string;
  performed_by: string;
  description: string;
  timestamp: string;
}

export type UsageVarianceStatus = 'exact' | 'over' | 'under';

export interface KitchenUsageReportItem {
  ingredient_id: string;
  ingredient_name: string;
  planned_quantity: number;
  actual_quantity: number;
  unit: MeasurementUnit;
  custom_unit_label?: string;
  variance_quantity: number;
  variance_status: UsageVarianceStatus;
  reason?: string;
  current_stock_snapshot: number;
  is_extra?: boolean;
}

export interface KitchenUsageReportDishSummary {
  dish_id: string;
  dish_name: string;
  portions_produced: number;
  recipe_id: string;
  recipe_version: number;
}

export interface KitchenUsageReport {
  id: string;
  date: string;
  status: 'draft' | 'pending_approval' | 'approved' | 'returned';
  idempotency_key: string;
  is_stock_deducted: boolean;
  dishes_produced: KitchenUsageReportDishSummary[];
  items: KitchenUsageReportItem[];
  total_cogs_cost?: number;
  submitted_by_id: string;
  submitted_by_name: string;
  submitted_at?: string;
  chef_notes?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  manager_comment?: string;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  module: 'menu' | 'inventory' | 'orders' | 'forecast' | 'procurement' | 'finance' | 'security' | 'kitchen_usage';
  action: string;
  performed_by_id: string;
  performed_by_name: string;
  performed_by_role: UserRole;
  idempotency_key?: string;
  details: string;
  old_value?: string;
  new_value?: string;
  timestamp: string;
}

export type PackagingCategory = 'bittali' | 'setli' | 'suyuq';

export interface DailyPlannedDish {
  id: string;
  dish_name: string; // 'Лангет' | 'Ток' | 'Халим' | 'Ош' | 'Спагетти' | 'Suyuq Sho‘rva'
  package_type: PackagingCategory;
  planned_quantity: number;
  sold_quantity: number;
  remaining_quantity: number;
  unit_price: number;
  cost_price: number;
}

export interface PackagingSummary {
  bittali_planned: number;
  bittali_sold: number;
  bittali_remaining: number;
  setli_planned: number;
  setli_sold: number;
  setli_remaining: number;
  suyuq_planned: number;
  suyuq_sold: number;
  suyuq_remaining: number;
  total_boxes_planned: number;
  total_boxes_used: number;
  total_boxes_remaining: number;
}

export interface DailyProductionPlan {
  id: string;
  date: string;
  title: string;
  status: 'draft' | 'confirmed' | 'selling' | 'closed';
  items: DailyPlannedDish[];
  total_planned: number;
  total_sold: number;
  total_remaining: number;
  total_revenue: number;
  total_cost: number;
  packaging_summary: PackagingSummary;
  created_at: string;
  updated_at: string;
  notes?: string;
}

export interface BOMIngredientUsage {
  ingredient_id: string;
  ingredient_name: string;
  unit: MeasurementUnit;
  gross_per_portion: number;
  total_used: number;
  unit_cost: number;
  total_cost: number;
  stock_before: number;
  stock_after: number;
  status: 'safe' | 'low' | 'critical';
}

export interface BOMPackagingUsage {
  package_type: PackagingCategory;
  title: string;
  planned: number;
  used: number;
  remaining_boxes: number;
  unit_cost: number;
  total_cost: number;
  stock_before: number;
  stock_after: number;
}

export interface DailyBOMReport {
  id: string;
  date: string;
  plan_id: string;
  total_portions_sold: number;
  total_revenue: number;
  total_food_cost: number;
  total_packaging_cost: number;
  gross_profit: number;
  profit_margin_percent: number;
  ingredients: BOMIngredientUsage[];
  packagings: BOMPackagingUsage[];
  ai_manager_insights: string[];
  restock_recommendations: {
    item_name: string;
    suggested_qty: number;
    unit: string;
    urgency: 'high' | 'medium' | 'normal';
    reason: string;
  }[];
  is_written_off: boolean;
  written_off_at?: string;
}

// ==============================================================================
// FOOD CALCULATOR / OSHXONA ERP ENTERPRISE TYPES
// ==============================================================================

export type FoodCalculatorRole = 'admin' | 'counter' | 'manager' | 'chef' | 'branch';

export interface FoodCalculatorItem {
  id: string;
  food_name: string;
  set_planned_count: number;
  single_planned_count: number;
  set_excess_count: number;
  single_excess_count: number;
  set_sold_count: number;
  single_sold_count: number;
  ishonch_given_count: number;
  mahalla_given_count: number;
  lavka_given_count: number;
  replate_needed: number; // Peresipka (Set -> Bitali)
  replate_to_set?: number; // Peresipka (Bitali -> Set)
  unit_price_set: number;
  unit_price_single: number;
  is_bitali_only: boolean;
  logs?: Array<{
    id: string;
    foodName: string;
    quantity: number;
    comment: string;
    timestamp: string;
  }>;
}

export interface CounterLog {
  id: string;
  foodId: string;
  foodName: string;
  dishType: 'set' | 'single';
  count: number;
  time: string;
  note?: string;
}

export interface CounterOutputItem {
  foodId: string;
  foodName: string;
  set_counted: number;
  single_counted: number;
  total_counted: number;
}

export interface BranchDispatchRecord {
  id: string;
  branch: 'ishonch' | 'mahalla' | 'lavka';
  foodId: string;
  foodName: string;
  quantity: number; // positive = dispatch, negative = return
  time: string;
  note?: string;
}

export interface LavkaGroupOrder {
  groupId: string;
  groupName: string;
  items: Array<{
    foodId: string;
    foodName: string;
    quantity: number;
    fulfilledFrom: 'bitali' | 'peresipka';
  }>;
  status: 'pending' | 'dispatched';
  time: string;
}

export interface GroupOrderItem {
  foodId: string;
  foodName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  containerType: 'set' | 'single';
  peresipkaApplied?: number;
  peresipkaToSetApplied?: number;
}

export type OrderChannel = 'chaka_savdo' | 'lavka' | 'mahalla' | 'ishonch';

export interface OrderEditHistoryEntry {
  timestamp: string;
  timeLabel: string;
  addedItems: Array<{ foodName: string; quantity: number }>;
  totalAfter: number;
  isInitial?: boolean;
  isManualCorrection?: boolean;
  editedBy?: string;
}

export interface LavkaWeeklyDishRecord {
  groupTitle: string;
  dishes: Array<{
    foodName: string;
    totalQuantity: number;
    dates: string[];
    lastDate: string;
    orderCount: number;
  }>;
}

export type OrderPaymentStatus = 'paid_cash' | 'paid_card' | 'debt' | 'pending';

export interface GroupOrder {
  id: string;
  orderNumber: string;
  branch?: 'osiyo' | 'ishonch';
  channel?: OrderChannel;
  groupTitle?: string;
  telegramMessageKey?: string;
  editCount?: number;
  updatedAt?: string;
  isManuallyEdited?: boolean;
  editedBy?: string;
  editHistory?: OrderEditHistoryEntry[];
  clientUsername?: string;
  paymentStatus?: OrderPaymentStatus;
  paidAmount?: number;
  paymentUpdatedAt?: string;
  paymentUpdatedBy?: string;
  isDebt?: boolean;
  debtAmount?: number;
  debtNote?: string;
  debtMarkedAt?: string;
  debtSettled?: boolean;
  debtSettledAt?: string;
  clientPhone: string;
  clientName?: string;
  targetTime: string;
  notes?: string;
  items: GroupOrderItem[];
  totalQuantity: number;
  totalAmount: number;
  status: 'new' | 'preparing' | 'delivered' | 'cancelled';
  rawText: string;
  createdAt: string;
}

export interface AllowedTelegramUser {
  telegramId?: string;
  username?: string;
  displayName: string;
  role: 'admin' | 'manager' | 'staff';
  addedAt: string;
}

export interface TelegramAccessConfig {
  id: string;
  restrictAccess: boolean;
  ownerIds: string[];
  users: AllowedTelegramUser[];
  updated_at: string;
}

export interface FoodCalculatorState {
  dateKey: string;
  foods: FoodCalculatorItem[];
  counter_output: Record<string, CounterOutputItem>;
  counter_logs: CounterLog[];
  branch_transfers: BranchDispatchRecord[];
  lavka_groups: LavkaGroupOrder[];
  group_orders?: GroupOrder[];
  lavka_weekly_history?: LavkaWeeklyDishRecord[];
  activeRole: FoodCalculatorRole;
}

