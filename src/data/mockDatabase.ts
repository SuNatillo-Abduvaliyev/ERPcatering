import {
  UserProfile,
  InventoryItem,
  Dish,
  Recipe,
  Order,
  ProductionForecast,
  PurchasePlan,
  AuditLog,
  CashTransaction,
  DailyProductionPlan,
  FoodCalculatorItem,
  CounterLog,
  LavkaGroupOrder,
  GroupOrder,
} from '../types';
import { getTashkentDateKey, getTashkentDateTimeDisplay } from '../utils/tashkentTime';

export const INITIAL_USERS: UserProfile[] = [];

export const INITIAL_INVENTORY: InventoryItem[] = [];

export const INITIAL_RECIPES: Record<string, Recipe> = {};

export const INITIAL_DISHES: Dish[] = [];

export const INITIAL_ORDERS: Order[] = [];

export const INITIAL_FORECAST: ProductionForecast = {
  id: `fc_${getTashkentDateKey()}`,
  date: getTashkentDateKey(),
  day_of_week: new Date().toLocaleDateString('uz-UZ', { weekday: 'long', timeZone: 'Asia/Tashkent' }),
  status: 'ai_generated',
  planned_dishes: [],
  notes_by_chef: '',
  created_at: getTashkentDateTimeDisplay(),
};

export const INITIAL_PURCHASE_PLAN: PurchasePlan = {
  id: `pp_${getTashkentDateKey()}`,
  forecast_id: `fc_${getTashkentDateKey()}`,
  date: getTashkentDateKey(),
  status: 'draft',
  items: [],
  total_estimated_budget: 0,
  created_at: getTashkentDateTimeDisplay(),
};

export const INITIAL_AUDIT_LOGS: AuditLog[] = [];

export const INITIAL_CASH_TRANSACTIONS: CashTransaction[] = [];

export const INITIAL_PRODUCTION_PLAN: DailyProductionPlan = {
  id: getTashkentDateKey(),
  date: getTashkentDateKey(),
  title: 'Kunlik Ishlab Chiqarish va Sotuv Rejasi',
  status: 'draft',
  items: [],
  total_planned: 0,
  total_sold: 0,
  total_remaining: 0,
  total_revenue: 0,
  total_cost: 0,
  packaging_summary: {
    bittali_planned: 0,
    bittali_sold: 0,
    bittali_remaining: 0,
    setli_planned: 0,
    setli_sold: 0,
    setli_remaining: 0,
    suyuq_planned: 0,
    suyuq_sold: 0,
    suyuq_remaining: 0,
    total_boxes_planned: 0,
    total_boxes_used: 0,
    total_boxes_remaining: 0,
  },
  created_at: getTashkentDateTimeDisplay(),
  updated_at: getTashkentDateTimeDisplay(),
  notes: '',
};

// Bill of Materials (BOM) standard norms per portion (reference calculation formulas)
export const DISH_BOM_MAP: Record<
  string,
  {
    ingredients: { id: string; name: string; gross_qty: number; unit: 'kg' | 'l' | 'g' }[];
    packagingId: string;
    packagingName: string;
  }
> = {
  'Лангет': {
    packagingId: 'inv_pack_single',
    packagingName: 'Bittali eko-boks / Setli boks',
    ingredients: [
      { id: 'inv_meat_beef', name: 'Mol go‘shti (lahm)', gross_qty: 0.18, unit: 'kg' },
      { id: 'inv_potato', name: 'Kartoshka (saralangan)', gross_qty: 0.15, unit: 'kg' },
      { id: 'inv_oil_cotton', name: 'Paxta yog‘i (tozalangan)', gross_qty: 0.02, unit: 'l' },
      { id: 'inv_onion', name: 'Piyoz (tozalangan)', gross_qty: 0.04, unit: 'kg' },
    ],
  },
  'Ток': {
    packagingId: 'inv_pack_single',
    packagingName: 'Bittali eko-boks / Setli boks',
    ingredients: [
      { id: 'inv_meat_minced', name: 'Mol go‘shti qiymasi', gross_qty: 0.15, unit: 'kg' },
      { id: 'inv_grape_leaves', name: 'Uzum bargi (sarxil)', gross_qty: 0.06, unit: 'kg' },
      { id: 'inv_rice_lazar', name: 'Guruch (Lazar)', gross_qty: 0.035, unit: 'kg' },
      { id: 'inv_onion', name: 'Piyoz (tozalangan)', gross_qty: 0.04, unit: 'kg' },
    ],
  },
  'Халим': {
    packagingId: 'inv_pack_single',
    packagingName: 'Bittali eko-boks / Setli boks',
    ingredients: [
      { id: 'inv_wheat_halim', name: 'Bug‘doy yormasi', gross_qty: 0.12, unit: 'kg' },
      { id: 'inv_meat_beef', name: 'Mol go‘shti (lahm)', gross_qty: 0.14, unit: 'kg' },
      { id: 'inv_oil_cotton', name: 'Paxta yog‘i', gross_qty: 0.02, unit: 'l' },
    ],
  },
  'Ош': {
    packagingId: 'inv_pack_single',
    packagingName: 'Bittali eko-boks / Setli boks',
    ingredients: [
      { id: 'inv_rice_lazar', name: 'Guruch (Lazar)', gross_qty: 0.15, unit: 'kg' },
      { id: 'inv_meat_beef', name: 'Mol go‘shti (lahm)', gross_qty: 0.15, unit: 'kg' },
      { id: 'inv_carrot_yellow', name: 'Sabzi (sariq)', gross_qty: 0.16, unit: 'kg' },
      { id: 'inv_onion', name: 'Piyoz (tozalangan)', gross_qty: 0.04, unit: 'kg' },
      { id: 'inv_oil_cotton', name: 'Paxta yog‘i', gross_qty: 0.035, unit: 'l' },
      { id: 'inv_chickpeas', name: 'No‘xat (ivigan)', gross_qty: 0.025, unit: 'kg' },
    ],
  },
  'Спагетти': {
    packagingId: 'inv_pack_single',
    packagingName: 'Bittali eko-boks / Setli boks',
    ingredients: [
      { id: 'inv_pasta_spaghetti', name: 'Spagetti makaroni', gross_qty: 0.11, unit: 'kg' },
      { id: 'inv_meat_minced', name: 'Mol go‘shti qiymasi', gross_qty: 0.12, unit: 'kg' },
      { id: 'inv_onion', name: 'Piyoz (tozalangan)', gross_qty: 0.03, unit: 'kg' },
      { id: 'inv_oil_cotton', name: 'Paxta yog‘i', gross_qty: 0.015, unit: 'l' },
    ],
  },
  'Кфс (KFC)': {
    packagingId: 'inv_pack_single',
    packagingName: 'Bittali eko-boks / Setli boks',
    ingredients: [
      { id: 'inv_chicken_fillet', name: 'Tovuq filesi (KFC)', gross_qty: 0.16, unit: 'kg' },
      { id: 'inv_oil_cotton', name: 'Paxta yog‘i (tozalangan)', gross_qty: 0.03, unit: 'l' },
      { id: 'inv_flour_breading', name: 'Panir un / ziravorlar', gross_qty: 0.04, unit: 'kg' },
      { id: 'inv_potato', name: 'Kartoshka (garner)', gross_qty: 0.12, unit: 'kg' },
    ],
  },
  'Tovuq Shashlik': {
    packagingId: 'inv_pack_single',
    packagingName: 'Bittali eko-boks / Setli boks',
    ingredients: [
      { id: 'inv_chicken_leg', name: 'Tovuq soni / lahm', gross_qty: 0.21, unit: 'kg' },
      { id: 'inv_onion', name: 'Piyoz (tozalangan)', gross_qty: 0.05, unit: 'kg' },
      { id: 'inv_rice_lazar', name: 'Guruch (Lazar)', gross_qty: 0.10, unit: 'kg' },
      { id: 'inv_spices', name: 'Shashlik ziravorlari', gross_qty: 0.015, unit: 'kg' },
    ],
  },
  'Kuritsa Balero': {
    packagingId: 'inv_pack_single',
    packagingName: 'Bittali eko-boks / Setli boks',
    ingredients: [
      { id: 'inv_chicken_fillet', name: 'Tovuq filesi', gross_qty: 0.18, unit: 'kg' },
      { id: 'inv_potato', name: 'Kartoshka (saralangan)', gross_qty: 0.14, unit: 'kg' },
      { id: 'inv_butter', name: 'Sariyog‘ / qaymoqli sous', gross_qty: 0.025, unit: 'kg' },
      { id: 'inv_spices', name: 'Ziravorlar', gross_qty: 0.01, unit: 'kg' },
    ],
  },
  'Suyuq Sho‘rva': {
    packagingId: 'inv_pack_soup',
    packagingName: 'Suyuq termo sho‘rva kosasi',
    ingredients: [
      { id: 'inv_chicken_fillet', name: 'Tovuq / go‘sht', gross_qty: 0.14, unit: 'kg' },
      { id: 'inv_potato', name: 'Kartoshka (saralangan)', gross_qty: 0.10, unit: 'kg' },
      { id: 'inv_carrot_yellow', name: 'Sabzi (sariq)', gross_qty: 0.06, unit: 'kg' },
      { id: 'inv_onion', name: 'Piyoz (tozalangan)', gross_qty: 0.03, unit: 'kg' },
    ],
  },
};

export const INITIAL_FOOD_CALCULATOR_ITEMS: FoodCalculatorItem[] = [];

export const INITIAL_GROUP_ORDERS: GroupOrder[] = [];

export const INITIAL_LAVKA_GROUPS: LavkaGroupOrder[] = [];

export const INITIAL_COUNTER_LOGS: CounterLog[] = [];
