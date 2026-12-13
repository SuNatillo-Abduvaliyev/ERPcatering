import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import {
  INITIAL_FOOD_CALCULATOR_ITEMS,
  INITIAL_LAVKA_GROUPS,
  INITIAL_COUNTER_LOGS,
  INITIAL_PRODUCTION_PLAN,
  DISH_BOM_MAP,
  INITIAL_INVENTORY,
  INITIAL_GROUP_ORDERS,
} from './src/data/mockDatabase';
import {
  DailyProductionPlan,
  FoodCalculatorItem,
  CounterLog,
  CounterOutputItem,
  BranchDispatchRecord,
  LavkaGroupOrder,
  GroupOrder,
  OrderEditHistoryEntry,
  CashTransaction,
  TelegramAccessConfig,
  InventoryItem,
  OrderPaymentStatus,
} from './src/types';
import {
  calculateTotalCooked,
  calculateDispatchedOrSold,
  calculateMainKitchenRemainingStock,
  calculateSetRemainingBalance,
  calculateBitaliRemainingBalance,
  executePeresipka,
  processBranchTransfer,
} from './src/utils/foodCalculatorMath';
import {
  processGroupOrderMessage,
  looksLikeGroupOrder,
  reverseGroupOrderFromFoods,
  computeAddedItemsDiff,
  reconcileOrdersOntoFoods,
  matchFoodItem,
  ORDER_TEMPLATES,
} from './src/utils/groupOrderParser';
import {
  applyManualOrderCorrection,
  removeOrCancelGroupOrder,
} from './src/utils/orderCorrection';
import {
  parseKollektivMenu,
  applyKollektivMenuToFoods,
  isKollektivMenuText,
  ParsedDailyMenuResult,
} from './src/utils/menuParser';
import {
  loadStateFromFirestore,
  saveStateToFirestore,
  subscribeDailyProductionPlan,
  saveGroupOrderToFirestore,
  deleteGroupOrderFromFirestore,
  saveGroupOrderPaymentStatusToFirestore,
  loadLavkaWeeklyHistoryFromFirestore,
  saveBotCashTransactionToFirestore,
  deleteBotCashTransactionFromFirestore,
  loadBranchChatMapFromFirestore,
  saveBranchChatMapToFirestore,
  loadTelegramPollingStateFromFirestore,
  saveTelegramPollingStateToFirestore,
  clearAllFirestoreCollections,
  loadAllowedTelegramConfigFromFirestore,
  saveAllowedTelegramConfigToFirestore,
  loadPublicAppUrlFromFirestore,
  savePublicAppUrlToFirestore,
  loadInventoryItemsFromFirestore,
  savePendingTomorrowMenuToFirestore,
  loadPendingTomorrowMenuFromFirestore,
  clearPendingTomorrowMenuFromFirestore,
  StoredFoodCalculatorPlan,
} from './src/services/foodCalculatorStorage';
import {
  isTelegramUserAuthorized,
  parseAllowTarget,
  addAllowedTelegramUser,
  removeAllowedTelegramUser,
  isPublicDeployedOrigin,
} from './src/utils/telegramAccess';
import {
  analyzeFoodPhotoWithGemini,
  createBrandedMenuPoster,
  createMarketingVideo,
} from './src/services/telegramMediaGenerator';
import {
  loadKitchenUsageReportsFromFirestore,
  loadReminderSentKeysFromFirestore,
  saveReminderSentKeysToFirestore,
} from './src/services/foodCalculatorStorage';
import {
  evaluateScheduledTelegramReminders,
  getTashkentClockParts,
} from './src/utils/erpReminders';
import {
  getTashkentDateKey,
  getTashkentDateTimeDisplay,
  getTashkentTimeHHMM,
} from './src/utils/tashkentTime';
import { parseClientMessageToDraft } from './src/utils/calculator';
import { testFirestoreConnection } from './src/firebase/config';

dotenv.config();

// ============================================================================
// SERVER VA 24/7 BARQARORLIK SOZLAMALARI (PORT, CRASH HIMOYASI, GEMINI AI)
// ============================================================================
// Render / Railway / Cloud Run kabi bulutli serverlarda port `process.env.PORT` orqali beriladi.
const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Kutilmagan xatoliklar 24/7 Telegram botni o'chirib qo'ymasligi uchun global himoya
process.on('unhandledRejection', (reason) => {
  console.error('⚠️ [24/7 Himoya] Unhandled Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('⚠️ [24/7 Himoya] Uncaught Exception:', err);
});

app.use(express.json({ limit: '5mb' }));

// Telegram Bot Token: faqat Environment Variables (`TELEGRAM_BOT_TOKEN`) orqali olinadi (kodga yozilmaydi)
const BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const HAS_BOT_TOKEN = Boolean(BOT_TOKEN && BOT_TOKEN !== 'MY_TELEGRAM_BOT_TOKEN');
const TELEGRAM_API_BASE = `https://api.telegram.org/bot${BOT_TOKEN}`;
// Google AI Studio dev muhitida bot polling to'xtatiladi, toki Render.com 24/7 serveri bilan 409 Conflict bo'lmasin
const IS_AI_STUDIO_SANDBOX =
  process.env.NODE_ENV !== 'production' ||
  String(process.env.APP_URL || '').includes('ais-dev-');
const SHOULD_RUN_TELEGRAM_POLLING =
  HAS_BOT_TOKEN &&
  process.env.DISABLE_TELEGRAM_POLLING !== 'true' &&
  (!IS_AI_STUDIO_SANDBOX || process.env.ENABLE_TELEGRAM_POLLING_IN_DEV === 'true');
const RAW_APP_URL =
  process.env.RENDER_EXTERNAL_URL ||
  process.env.SHARED_APP_URL ||
  process.env.PUBLIC_APP_URL ||
  process.env.APP_URL ||
  'https://ais-pre-gcxhovtmde6zhcgayybnot-73990380390.asia-southeast1.run.app';
// Mini App URL manzili doimo ochiq (public) HTTPS domen bo'lishini ta'minlaymiz
let dynamicPublicAppUrl = RAW_APP_URL.replace('https://ais-dev-', 'https://ais-pre-').replace(/\/+$/, '');
const APP_PUBLIC_URL = dynamicPublicAppUrl;

let telegramAccessConfig: TelegramAccessConfig = {
  id: 'allowed_users',
  restrictAccess: false,
  ownerIds: [],
  users: [],
  updated_at: new Date().toISOString(),
};

async function syncTelegramMenuButton(baseUrl: string) {
  if (!SHOULD_RUN_TELEGRAM_POLLING || !HAS_BOT_TOKEN) return;
  const cleanBase = baseUrl.replace(/\/+$/, '');
  if (!cleanBase.startsWith('https://') || cleanBase.includes('ais-dev-')) return;
  try {
    const miniAppUrl = `${cleanBase}/miniapp`;
    const res = await fetch(`${TELEGRAM_API_BASE}/setChatMenuButton`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        menu_button: {
          type: 'web_app',
          text: 'Food Calculator',
          web_app: { url: miniAppUrl },
        },
      }),
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json();
    if (data.ok) {
      console.log(`📱 [Telegram] Menu Button Mini App havolasi yangilandi: ${miniAppUrl}`);
    }
  } catch {
    // Non-fatal startup check
  }
}

// Serverga tashqi domendan murojaat kelganda avtomatik ravishda public Mini App URL ni yangilaymiz
app.use((req, _res, next) => {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (host && isPublicDeployedOrigin(host) && !host.startsWith('ais-pre-')) {
    const detected = `https://${host}`;
    if (dynamicPublicAppUrl !== detected) {
      dynamicPublicAppUrl = detected;
      savePublicAppUrlToFirestore(detected).catch(() => {});
      void syncTelegramMenuButton(detected);
      console.log(`🌐 [Server] Yangi public Mini App URL aniqlandi va saqlandi: ${detected}`);
    }
  }
  next();
});

// Gemini API kaliti bo'lmasa ham server qulamasligi uchun xavfsiz (nullable) initsializatsiya
const ai: GoogleGenAI | null = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// ============================================================================
// 1. LIVE FOOD CALCULATOR ENTERPRISE STATE (OSIYO CATERING & BRANCHES)
// ============================================================================
let foodItems: FoodCalculatorItem[] = JSON.parse(JSON.stringify(INITIAL_FOOD_CALCULATOR_ITEMS));
let counterLogs: CounterLog[] = JSON.parse(JSON.stringify(INITIAL_COUNTER_LOGS));
let branchTransfers: BranchDispatchRecord[] = [];
let lavkaGroups: LavkaGroupOrder[] = JSON.parse(JSON.stringify(INITIAL_LAVKA_GROUPS));
let groupOrders: GroupOrder[] = JSON.parse(JSON.stringify(INITIAL_GROUP_ORDERS));
let lastKollektivMenu: ParsedDailyMenuResult | null = null;
let counterOutput: Record<string, CounterOutputItem> = {};

function initCounterOutput() {
  counterOutput = {};
  for (const food of foodItems) {
    counterOutput[food.id] = {
      foodId: food.id,
      foodName: food.food_name,
      set_counted: 0,
      single_counted: 0,
      total_counted: 0,
    };
  }
  for (const log of counterLogs) {
    if (counterOutput[log.foodId]) {
      if (log.dishType === 'set') {
        counterOutput[log.foodId].set_counted += log.count;
      } else {
        counterOutput[log.foodId].single_counted += log.count;
      }
      counterOutput[log.foodId].total_counted += log.count;
    }
  }
}
initCounterOutput();

// ============================================================================
// 1.1 FIRESTORE PERSISTENCE & HYDRATION
// ============================================================================
let lastLocalMutationAtMs = 0;
let unsubscribeDailyPlan: (() => void) | null = null;

function applyRemotePlanSnapshot(stored: StoredFoodCalculatorPlan) {
  if (Array.isArray(stored.foods)) {
    foodItems = stored.foods;
  }
  if (Array.isArray(stored.group_orders)) {
    groupOrders = stored.group_orders;
  }
  if (stored.last_kollektiv_menu !== undefined) {
    lastKollektivMenu = stored.last_kollektiv_menu;
  }
  if (Array.isArray(stored.branch_transfers)) {
    branchTransfers = stored.branch_transfers;
  }
  if (Array.isArray(stored.counter_logs)) {
    counterLogs = stored.counter_logs;
  }
  initCounterOutput();
}

function attachDailyPlanSubscription(dateKey: string) {
  if (unsubscribeDailyPlan) {
    unsubscribeDailyPlan();
    unsubscribeDailyPlan = null;
  }
  unsubscribeDailyPlan = subscribeDailyProductionPlan(dateKey, (remotePlan) => {
    if (!remotePlan || remotePlan.date !== activeServerDateKey) return;
    const remoteMs = remotePlan.updated_at ? Date.parse(remotePlan.updated_at) : 0;
    const remoteHasMenu =
      Array.isArray(remotePlan.foods) && remotePlan.foods.some((f) => calculateTotalCooked(f) > 0);
    const localHasMenu = foodItems.some((f) => calculateTotalCooked(f) > 0);
    const isRemoteNewer = Number.isFinite(remoteMs) && remoteMs > lastLocalMutationAtMs + 50;

    if (isRemoteNewer || (!localHasMenu && remoteHasMenu && lastLocalMutationAtMs === 0)) {
      lastLocalMutationAtMs = Number.isFinite(remoteMs) ? remoteMs : Date.now();
      applyRemotePlanSnapshot(remotePlan);
      console.log(
        `🔄 [Firestore Sync] ${dateKey} uchun yangilangan menyu/zakazlar qabul qilindi (taomlar: ${foodItems.length}, zakazlar: ${groupOrders.length}).`
      );
    }
  });
}

async function syncTodayStateFromFirestoreIfEmpty(todayKey: string) {
  if (foodItems.length > 0 && lastLocalMutationAtMs > 0) return;
  const stored = await loadStateFromFirestore(todayKey);
  if (!stored) return;
  const remoteMs = stored.updated_at ? Date.parse(stored.updated_at) : 0;
  const remoteHasFoods = Array.isArray(stored.foods) && stored.foods.length > 0;
  if (
    (Number.isFinite(remoteMs) && remoteMs > lastLocalMutationAtMs + 50) ||
    (foodItems.length === 0 && remoteHasFoods)
  ) {
    lastLocalMutationAtMs = Number.isFinite(remoteMs) ? remoteMs : Date.now();
    applyRemotePlanSnapshot(stored);
  }
}

async function persistCurrentState() {
  try {
    const todayKey = getTashkentDateKey();
    const totalPlanned = foodItems.reduce((s, f) => s + (f.set_planned_count || 0) + (f.single_planned_count || 0), 0);
    const totalSold = foodItems.reduce((s, f) => s + (f.set_sold_count || 0) + (f.single_sold_count || 0), 0);
    const totalRev = foodItems.reduce((s, f) => {
      return s + (f.set_sold_count || 0) * (f.unit_price_set || 0) + (f.single_sold_count || 0) * (f.unit_price_single || 0);
    }, 0);

    lastLocalMutationAtMs = Date.now();
    await saveStateToFirestore({
      id: todayKey,
      date: todayKey,
      total_planned: totalPlanned,
      total_sold: totalSold,
      total_revenue: totalRev,
      status: 'active',
      foods: foodItems,
      group_orders: groupOrders,
      last_kollektiv_menu: lastKollektivMenu,
      branch_transfers: branchTransfers,
      counter_logs: counterLogs,
      counter_output: counterOutput,
      updated_at: new Date(lastLocalMutationAtMs).toISOString(),
    });
  } catch (err: any) {
    console.warn('[Firestore] persistCurrentState ogohlantirish:', err.message);
  }
}

// Firestore'dan yuklashdan oldin barcha holat o'zgaruvchilarini xavfsiz e'lon qilamiz
let currentPlan: DailyProductionPlan = JSON.parse(JSON.stringify(INITIAL_PRODUCTION_PLAN));
let currentInventoryItems: InventoryItem[] = JSON.parse(JSON.stringify(INITIAL_INVENTORY));
let isPlanWrittenOff = false;
let planWrittenOffAt: string | undefined = undefined;
let chatBranchMap: Record<string, 'osiyo' | 'ishonch'> = {};
let aiReminderSentKeys = new Set<string>();
let pollingLastUpdateId = 0;
const processedMessageKeys: string[] = [];
const processedMessageKeySet = new Set<string>();

let activeServerDateKey = getTashkentDateKey();

function getTomorrowTashkentDateKey(): string {
  return getTashkentDateKey(new Date(Date.now() + 24 * 60 * 60 * 1000));
}

async function persistTomorrowMenuIfEvening(menuResult: ParsedDailyMenuResult, rawText: string) {
  const clock = getTashkentClockParts();
  const isExplicitTomorrow = /\b(?:ertangi|ertaga|завтра)\b/i.test(rawText);
  if (clock.hour >= 16 || isExplicitTomorrow) {
    const targetDateKey = getTomorrowTashkentDateKey();
    await savePendingTomorrowMenuToFirestore({
      id: 'pending_tomorrow_menu',
      targetDateKey,
      sourceDateKey: clock.dateKey,
      menuResult: { ...menuResult, dateKey: targetDateKey },
      foodsSnapshot: applyKollektivMenuToFoods(menuResult, []),
      consumed: false,
      updated_at: new Date().toISOString(),
    });
  }
}

async function applyPendingTomorrowMenuIfApplicable(targetDateKey: string): Promise<boolean> {
  const pending = await loadPendingTomorrowMenuFromFirestore();
  if (!pending || pending.consumed || pending.targetDateKey !== targetDateKey) {
    return false;
  }
  const todaysActiveOrders = groupOrders.filter(
    (o) => o.status !== 'cancelled' && (!o.createdAt || getTashkentClockParts(new Date(o.createdAt)).dateKey === targetDateKey)
  );
  foodItems = reconcileOrdersOntoFoods(
    applyKollektivMenuToFoods(pending.menuResult, foodItems),
    todaysActiveOrders
  );
  lastKollektivMenu = { ...pending.menuResult, dateKey: targetDateKey };
  initCounterOutput();
  await savePendingTomorrowMenuToFirestore({
    ...pending,
    consumed: true,
    updated_at: new Date().toISOString(),
  });
  await persistCurrentState();
  console.log(`✅ [Kollektiv] Kechki kiritilgan menyu ${targetDateKey} ish kuniga avtomatik yuklandi.`);
  return true;
}

async function ensureCurrentTashkentDayLoaded() {
  const currentKey = getTashkentDateKey();
  if (currentKey === activeServerDateKey) {
    await syncTodayStateFromFirestoreIfEmpty(currentKey);
    return;
  }

  console.log(`🗓️ [Sana almashdi] ${activeServerDateKey} ➔ ${currentKey} (Asia/Tashkent)`);
  activeServerDateKey = currentKey;
  lastLocalMutationAtMs = 0;
  attachDailyPlanSubscription(currentKey);

  const storedToday = await loadStateFromFirestore(currentKey);
  if (storedToday && Array.isArray(storedToday.foods) && storedToday.foods.length > 0) {
    const remoteMs = storedToday.updated_at ? Date.parse(storedToday.updated_at) : Date.now();
    lastLocalMutationAtMs = Number.isFinite(remoteMs) ? remoteMs : Date.now();
    applyRemotePlanSnapshot(storedToday);
    return;
  }

  // New day starting cleanly
  groupOrders = [];
  branchTransfers = [];
  counterLogs = [];
  lavkaGroups = [];
  const loadedPending = await applyPendingTomorrowMenuIfApplicable(currentKey);
  if (!loadedPending) {
    foodItems = [];
    lastKollektivMenu = null;
    initCounterOutput();
    await persistCurrentState();
  }
}

async function hydrateStateFromFirestore() {
  try {
    await testFirestoreConnection();
    const todayKey = getTashkentDateKey();
    activeServerDateKey = todayKey;

    // Telegram guruh-filial xaritasini, polling kursorini, ruxsatlar ro'yxatini, ombor va eslatma kalitlarini yuklaymiz
    const [
      savedBranchMap,
      pollingState,
      savedAccessCfg,
      savedPublicUrl,
      savedInventory,
      savedReminderKeys,
    ] = await Promise.all([
      loadBranchChatMapFromFirestore(),
      loadTelegramPollingStateFromFirestore(),
      loadAllowedTelegramConfigFromFirestore(),
      loadPublicAppUrlFromFirestore(),
      loadInventoryItemsFromFirestore(),
      loadReminderSentKeysFromFirestore(),
    ]);
    telegramAccessConfig = savedAccessCfg;
    if (process.env.RENDER_EXTERNAL_URL) {
      dynamicPublicAppUrl = process.env.RENDER_EXTERNAL_URL.replace(/\/+$/, '');
      void savePublicAppUrlToFirestore(dynamicPublicAppUrl);
    } else if (
      savedPublicUrl &&
      isPublicDeployedOrigin(savedPublicUrl.replace(/^https?:\/\//, '')) &&
      !savedPublicUrl.includes('ais-pre-')
    ) {
      dynamicPublicAppUrl = savedPublicUrl.replace(/\/+$/, '');
    }
    if (Array.isArray(savedInventory)) {
      currentInventoryItems = savedInventory;
    }
    if (savedBranchMap && Object.keys(savedBranchMap).length > 0) {
      chatBranchMap = { ...savedBranchMap, ...chatBranchMap };
    }
    if (Array.isArray(savedReminderKeys)) {
      aiReminderSentKeys = new Set(savedReminderKeys);
    }
    if (pollingState.lastUpdateId > pollingLastUpdateId) {
      pollingLastUpdateId = pollingState.lastUpdateId;
    }
    if (pollingState.processedKeys.length > 0) {
      for (const k of pollingState.processedKeys) {
        if (!processedMessageKeySet.has(k)) {
          processedMessageKeySet.add(k);
          processedMessageKeys.push(k);
        }
      }
    }

    const stored = await loadStateFromFirestore(todayKey);
    const hasMenuFoods = Boolean(
      stored &&
        Array.isArray(stored.foods) &&
        stored.foods.some((f) => calculateTotalCooked(f) > 0)
    );
    if (stored) {
      const remoteMs = stored.updated_at ? Date.parse(stored.updated_at) : Date.now();
      lastLocalMutationAtMs = Number.isFinite(remoteMs) ? remoteMs : Date.now();
      applyRemotePlanSnapshot(stored);
      if (!hasMenuFoods) {
        await applyPendingTomorrowMenuIfApplicable(todayKey);
      }
      console.log(`✅ [Firestore] Barcha taomlar, buyurtmalar va polling holati (offset=${pollingLastUpdateId}) yuklandi.`);
    } else {
      const loadedPending = await applyPendingTomorrowMenuIfApplicable(todayKey);
      if (!loadedPending) {
        await persistCurrentState();
        console.log('ℹ️ [Firestore] Bugungi toza ish kuni (0 ta demo data) Firestore bazasiga yozildi.');
      }
    }

    attachDailyPlanSubscription(todayKey);
    void syncTelegramMenuButton(dynamicPublicAppUrl);
  } catch (err: any) {
    console.warn('[Firestore] hydrateState ogohlantirish:', err.message);
  }
}

// Server ishga tushganda Firestore holatini sinxronlashni boshlaymiz
const hydrationPromise = hydrateStateFromFirestore();

// Send Telegram Message (with resilient fallback for group markup / HTML errors)
async function sendTelegramMessage(
  chatId: number | string,
  text: string,
  replyMarkup?: any,
  replyToMessageId?: number,
  messageThreadId?: number
) {
  if (!HAS_BOT_TOKEN || !text || !text.trim()) return null;
  try {
    const payload: any = {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
    };
    if (replyMarkup) {
      payload.reply_markup = replyMarkup;
    }
    if (replyToMessageId) {
      payload.reply_to_message_id = replyToMessageId;
    }
    if (messageThreadId) {
      payload.message_thread_id = messageThreadId;
    }

    const res = await fetch(`${TELEGRAM_API_BASE}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data.ok) {
      console.warn('Telegram sendMessage warning:', data.description);
      const desc = String(data.description || '');
      const retryPayload = { ...payload };
      let shouldRetry = false;

      // Telegram forbids `web_app` inline buttons in groups (`BUTTON_TYPE_INVALID`)
      if (desc.includes('BUTTON') || desc.includes('reply_markup') || desc.includes('web_app')) {
        delete retryPayload.reply_markup;
        shouldRetry = true;
      }
      if (desc.includes("can't parse entities") || desc.includes('Bad Request')) {
        delete retryPayload.parse_mode;
        shouldRetry = true;
      }
      if (desc.includes('message to reply not found') || desc.includes('reply message not found')) {
        delete retryPayload.reply_to_message_id;
        shouldRetry = true;
      }

      if (shouldRetry) {
        const retryRes = await fetch(`${TELEGRAM_API_BASE}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(retryPayload),
        });
        const retryData = await retryRes.json();
        if (!retryData.ok && retryPayload.reply_markup) {
          delete retryPayload.reply_markup;
          const plainRes = await fetch(`${TELEGRAM_API_BASE}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(retryPayload),
          });
          return await plainRes.json();
        }
        return retryData;
      }
    }
    return data;
  } catch (err: any) {
    console.error('Telegram sendMessage error:', err.message);
    return null;
  }
}

// React to a Telegram message with an allowed emoji (Variant 2 silent group confirmation)
async function setTelegramMessageReaction(
  chatId: number | string,
  messageId: number,
  emoji: string = '👍'
) {
  if (!HAS_BOT_TOKEN) return null;
  try {
    const res = await fetch(`${TELEGRAM_API_BASE}/setMessageReaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        reaction: [{ type: 'emoji', emoji }],
        is_big: false,
      }),
    });
    const data = await res.json();
    if (!data.ok) {
      console.warn('Telegram setMessageReaction warning:', data.description);
    }
    return data;
  } catch (err: any) {
    console.error('Telegram setMessageReaction error:', err.message);
    return null;
  }
}

async function resetAllErpDataAndFirestore() {
  foodItems = [];
  counterLogs = [];
  branchTransfers = [];
  groupOrders = [];
  lavkaGroups = [];
  lastKollektivMenu = null;
  currentInventoryItems = [];
  currentPlan = JSON.parse(JSON.stringify(INITIAL_PRODUCTION_PLAN));
  isPlanWrittenOff = false;
  planWrittenOffAt = undefined;
  aiReminderSentKeys.clear();
  initCounterOutput();
  const [wipeResult] = await Promise.all([
    clearAllFirestoreCollections(),
    clearPendingTomorrowMenuFromFirestore(),
    saveReminderSentKeysToFirestore([]),
  ]);
  await persistCurrentState();
  return wipeResult;
}

async function downloadTelegramFile(fileId: string): Promise<Buffer> {
  const fileInfoRes = await fetch(`${TELEGRAM_API_BASE}/getFile?file_id=${encodeURIComponent(fileId)}`);
  const fileInfo = await fileInfoRes.json();
  if (!fileInfo.ok || !fileInfo.result?.file_path) {
    throw new Error(fileInfo.description || 'Telegram fayl yo‘li olinmadi');
  }
  const fileUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${fileInfo.result.file_path}`;
  const binRes = await fetch(fileUrl);
  if (!binRes.ok) {
    throw new Error(`Faylni yuklab olishda xatolik: ${binRes.status}`);
  }
  const arr = await binRes.arrayBuffer();
  return Buffer.from(arr);
}

async function sendTelegramPhotoBuffer(
  chatId: number | string,
  photoBuffer: Buffer,
  caption: string,
  replyToMessageId?: number,
  messageThreadId?: number
) {
  const form = new FormData();
  form.append('chat_id', String(chatId));
  form.append('photo', new Blob([new Uint8Array(photoBuffer)], { type: 'image/png' }), 'osiyo-menu.png');
  form.append('caption', caption);
  form.append('parse_mode', 'HTML');
  if (replyToMessageId) form.append('reply_to_message_id', String(replyToMessageId));
  if (messageThreadId) form.append('message_thread_id', String(messageThreadId));

  const res = await fetch(`${TELEGRAM_API_BASE}/sendPhoto`, {
    method: 'POST',
    body: form,
  });
  return res.json();
}

async function sendTelegramVideoBuffer(
  chatId: number | string,
  videoBuffer: Buffer,
  caption: string,
  replyToMessageId?: number,
  messageThreadId?: number
) {
  const form = new FormData();
  form.append('chat_id', String(chatId));
  form.append('video', new Blob([new Uint8Array(videoBuffer)], { type: 'video/mp4' }), 'osiyo-marketing-promo.mp4');
  form.append('caption', caption);
  form.append('parse_mode', 'HTML');
  form.append('supports_streaming', 'true');
  if (replyToMessageId) form.append('reply_to_message_id', String(replyToMessageId));
  if (messageThreadId) form.append('message_thread_id', String(messageThreadId));

  const res = await fetch(`${TELEGRAM_API_BASE}/sendVideo`, {
    method: 'POST',
    body: form,
  });
  return res.json();
}

async function handleAdminFoodPhoto(
  chatId: number | string,
  messageId: number | undefined,
  messageThreadId: number | undefined,
  fileId: string,
  caption: string | undefined,
  senderName: string,
  isGroup: boolean
) {
  try {
    await sendTelegramMessage(
      chatId,
      `🎨 <b>${senderName}</b>, rasm qabul qilindi! Ertangi savdo uchun <b>Brendli Menyu</b> va <b>Kreativ Marketing Video</b> tayyorlanmoqda (10-15 soniya)...`,
      undefined,
      isGroup ? messageId : undefined,
      messageThreadId
    );

    const photoBuffer = await downloadTelegramFile(fileId);
    const meta = await analyzeFoodPhotoWithGemini(ai, photoBuffer, 'image/jpeg', caption);

    const [menuPosterPng, promoVideoMp4] = await Promise.all([
      createBrandedMenuPoster(photoBuffer, meta),
      createMarketingVideo(photoBuffer, meta),
    ]);

    await sendTelegramPhotoBuffer(
      chatId,
      menuPosterPng,
      `🖼 <b>Mijozlar Uchun Tayyor Menyu Shablon:</b>\n${meta.telegramCaption}`,
      isGroup ? messageId : undefined,
      messageThreadId
    );

    await sendTelegramVideoBuffer(
      chatId,
      promoVideoMp4,
      `🎬 <b>Kreativ Marketing Video (${meta.dishName}):</b>\n✨ <i>${meta.tagline}</i>\n📢 Telegram kanal va Instagram Stories uchun tayyor!`,
      isGroup ? messageId : undefined,
      messageThreadId
    );
  } catch (err: any) {
    console.error('Telegram food photo AI generation error:', err);
    await sendTelegramMessage(
      chatId,
      `⚠️ Rasm asosida menyu/video tayyorlashda xatolik yuz berdi: ${err.message || 'Noma’lum xato'}`,
      undefined,
      isGroup ? messageId : undefined,
      messageThreadId
    );
  }
}

// Generate Food Calculator Keyboard Markup (Group chats cannot use `web_app`, must use `url`)
function getFoodCalculatorKeyboardMarkup(isGroup: boolean = false) {
  const miniAppUrl = `${dynamicPublicAppUrl}/miniapp`;
  const miniAppButton = isGroup
    ? {
        text: '🌐 Food Calculator (Mini App Ochish)',
        url: miniAppUrl,
      }
    : {
        text: '👑 Food Calculator (Mini App)',
        web_app: { url: miniAppUrl },
      };

  return {
    inline_keyboard: [
      [
        { text: '📱 Bot Ichida Kalkulyator (Emailsiz)', callback_data: 'fc_inchat_home' },
      ],
      [miniAppButton],
      [
        { text: '📊 Zero-Sum Balans', callback_data: 'fc_balance' },
        { text: '🔄 Peresipka holati', callback_data: 'fc_peresipka' },
      ],
      [
        { text: '🏢 Filiallar taqsimoti', callback_data: 'fc_branches' },
      ],
    ],
  };
}

async function editOrSendTelegramMessage(
  chatId: number | string,
  messageId: number | undefined,
  text: string,
  replyMarkup?: any
) {
  if (messageId) {
    try {
      const res = await fetch(`${TELEGRAM_API_BASE}/editMessageText`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          message_id: messageId,
          text,
          parse_mode: 'HTML',
          reply_markup: replyMarkup,
        }),
      });
      const data = await res.json();
      if (data.ok || String(data.description || '').includes('message is not modified')) {
        return data;
      }
    } catch {
      // Fall back to sendTelegramMessage cleanly
    }
  }
  return sendTelegramMessage(chatId, text, replyMarkup);
}

function buildInChatHomePayload() {
  const totalCooked = foodItems.reduce((s, f) => s + calculateTotalCooked(f), 0);
  const totalSold = foodItems.reduce((s, f) => s + calculateDispatchedOrSold(f), 0);
  const totalRem = foodItems.reduce((s, f) => s + calculateMainKitchenRemainingStock(f), 0);
  const peresipkaTotal = foodItems.reduce((s, f) => s + (f.replate_needed || 0) + (f.replate_to_set || 0), 0);
  const debtCount = groupOrders.filter((o) => o.status !== 'cancelled' && (o.paymentStatus === 'debt' || (o.isDebt && !o.debtSettled))).length;

  const text =
    `📱 <b>FOOD CALCULATOR — Bot Ichidagi Boshqaruv</b>\n` +
    `<i>Emailsiz va parolsiz tezkor nazorat • ${getTashkentDateKey()}</i>\n\n` +
    `📊 <b>ZERO-SUM BALANS:</b>\n` +
    `• Jami Pishdi: <b>${totalCooked} ta</b>\n` +
    `• Sotildi / Berildi: <b>${totalSold} ta</b>\n` +
    `• Oshxonada Qoldi: <b>${totalRem} ta</b>\n` +
    `• 🔄 Peresipka: <b>${peresipkaTotal} ta</b>\n` +
    `• 💳 Faol qarzlar: <b>${debtCount} ta</b>\n\n` +
    `👇 Kerakli bo‘limni tanlang:`;

  const keyboard = {
    inline_keyboard: [
      [
        { text: '📋 Menyu', callback_data: 'fc_inchat_menu' },
        { text: '⚡ Qoldiq (+1 / Peresipka)', callback_data: 'fc_inchat_qoldiq' },
      ],
      [
        { text: '🏪 Lavka & Mahalla', callback_data: 'fc_inchat_lavka' },
        { text: `💳 Qarzlar (${debtCount})`, callback_data: 'fc_inchat_debts' },
      ],
      [
        { text: '🔄 Yangilash', callback_data: 'fc_inchat_home' },
      ],
    ],
  };

  return { text, keyboard };
}

function buildInChatQoldiqPayload() {
  if (foodItems.length === 0) {
    return {
      text: `⚡ <b>Qoldiq & Tezkor Sotuv</b>\n\n<i>Hozircha bugungi taomlar kiritilmagan.</i>`,
      keyboard: {
        inline_keyboard: [[{ text: '⬅️ Orqaga', callback_data: 'fc_inchat_home' }]],
      },
    };
  }

  const lines = foodItems.map((f) => {
    const setBal = f.is_bitali_only ? '—' : `${calculateSetRemainingBalance(f)}`;
    const bitBal = calculateBitaliRemainingBalance(f);
    const prepS2B = f.replate_needed ? ` | 🔄 Set➔Bit: <b>${f.replate_needed}</b>` : '';
    const prepB2S = f.replate_to_set ? ` | 🔄 Bit➔Set: <b>${f.replate_to_set}</b>` : '';
    const short =
      calculateTotalCooked(f) > 0 && ((!f.is_bitali_only && (f.set_planned_count || 0) > 0 && calculateSetRemainingBalance(f) < 0) || bitBal < 0)
        ? ' | ⚠️ <b>Yetmayapti!</b>'
        : '';
    return `• <b>${f.food_name}</b>\n  Set: <b>${setBal}</b> | Bitali: <b>${bitBal}</b>${prepS2B}${prepB2S}${short}`;
  }).join('\n');

  const buttons = foodItems.slice(0, 6).map((f) => {
    const row: any[] = [];
    if (!f.is_bitali_only) {
      row.push({ text: `+1 Set (${f.food_name.slice(0, 10)})`, callback_data: `fc_inc:${f.id}:set` });
    }
    row.push({ text: `+1 Bit (${f.food_name.slice(0, 10)})`, callback_data: `fc_inc:${f.id}:single` });
    if (!f.is_bitali_only) {
      row.push({ text: `🔄 +1 Per`, callback_data: `fc_prep:${f.id}` });
    }
    return row;
  });

  buttons.push([
    { text: '🔄 Yangilash', callback_data: 'fc_inchat_qoldiq' },
    { text: '⬅️ Bosh menyu', callback_data: 'fc_inchat_home' },
  ]);

  return {
    text: `⚡ <b>QOLDIQ VA TEZKOR SOTUV (Set / Bittali / Peresipka)</b>\n\n${lines}`,
    keyboard: { inline_keyboard: buttons },
  };
}

// Guruh-filial xaritasining eski izohi (tepada e'lon qilingan)

// ============================================================================
// 2. CONVERSATIONAL AI AGENT & INTENT PROCESSOR (MULTI-BRANCH & MULTI-TENANT)
// ============================================================================
async function processAdminConversationalMessage(
  senderName: string,
  userMessage: string,
  isGroup: boolean = false,
  chatId?: string | number,
  chatTitle: string = '',
  telegramMessageKey?: string,
  isEditedMessage: boolean = false,
  senderMeta?: {
    id?: string | number;
    username?: string;
    repliedFrom?: { id?: number | string; username?: string; first_name?: string; last_name?: string } | null;
  }
): Promise<{ replyText: string; keyboardMarkup?: any; reactionEmoji?: string }> {
  const trimmed = userMessage.trim();
  const lower = trimmed.toLowerCase();
  const cleanLower = lower.replace(/@osiyodeliverybot\b/g, '').trim();

  // Multi-tenant branch resolution
  const chatIdStr = chatId ? String(chatId) : '';
  if (chatIdStr && !chatBranchMap[chatIdStr]) {
    const tLower = (chatTitle || '').toLowerCase();
    if (tLower.includes('ishonch') || tLower.includes('ишонч')) {
      chatBranchMap[chatIdStr] = 'ishonch';
      saveBranchChatMapToFirestore(chatBranchMap);
    } else if (tLower.includes('osiyo') || tLower.includes('азия') || tLower.includes('kollektiv')) {
      chatBranchMap[chatIdStr] = 'osiyo';
      saveBranchChatMapToFirestore(chatBranchMap);
    }
  }

  const activeBranch: 'osiyo' | 'ishonch' = chatIdStr && chatBranchMap[chatIdStr] ? chatBranchMap[chatIdStr] : 'osiyo';
  const isIshonchBranch = activeBranch === 'ishonch';

  const totalCooked = foodItems.reduce((s, f) => s + calculateTotalCooked(f), 0);
  const totalDispatched = foodItems.reduce((s, f) => s + calculateDispatchedOrSold(f), 0);
  const totalRemaining = foodItems.reduce((s, f) => s + calculateMainKitchenRemainingStock(f), 0);
  const totalPeresipka = foodItems.reduce((s, f) => s + (f.replate_needed || 0) + (f.replate_to_set || 0), 0);

  // Ishonchli Taom specific metrics
  const ishonchTotalGiven = foodItems.reduce((s, f) => s + (f.ishonch_given_count || 0), 0);
  const ishonchOrders = groupOrders.filter((o) => o.branch === 'ishonch' && o.status !== 'cancelled');
  const ishonchSoldFromOrders = ishonchOrders.reduce((s, o) => s + (o.totalQuantity || 0), 0);
  const ishonchRemaining = Math.max(0, ishonchTotalGiven - ishonchSoldFromOrders);

  const senderIdStr = senderMeta?.id !== undefined ? String(senderMeta.id) : '';
  const senderUsername = senderMeta?.username;

  // Claim first owner automatically when first private /start happens if ownerIds is empty
  if (!isGroup && senderIdStr && telegramAccessConfig.ownerIds.length === 0) {
    telegramAccessConfig = {
      ...telegramAccessConfig,
      ownerIds: [senderIdStr],
    };
    saveAllowedTelegramConfigToFirestore(telegramAccessConfig).catch(() => {});
  }

  // Zero-email Telegram Whitelist check (only enforced if restrictAccess === true)
  const isCmd = trimmed.startsWith('/');
  if (
    !isGroup &&
    telegramAccessConfig.restrictAccess &&
    cleanLower !== '/id' &&
    cleanLower !== '/myid' &&
    !isTelegramUserAuthorized(telegramAccessConfig, { id: senderIdStr, username: senderUsername })
  ) {
    return {
      replyText:
        `🔒 <b>Kirish cheklangan (Email talab qilinmaydi)</b>\n\n` +
        `Sizning Telegram hisobingiz hali ruxsatlar ro‘yxatida emas.\n` +
        `• <b>Telegram ID:</b> <code>${senderIdStr || 'Noma’lum'}</code>\n` +
        (senderUsername ? `• <b>Username:</b> @${senderUsername}\n` : '') +
        `\n<i>Ushbu ID yoki @username ni asosiy adminga yuboring — admin <code>/ruxsat ${senderIdStr || (senderUsername ? '@' + senderUsername : '')}</code> yozishi bilan darhol kira olasiz.</i>`,
    };
  }

  // Command 0.0: /id or /myid or /info or /branch-info
  if (cleanLower === '/id' || cleanLower === '/myid' || cleanLower === '/info' || cleanLower === '/status' || cleanLower === 'id') {
    return {
      replyText:
        `ℹ️ <b>Telegram va Filial Ma’lumotlari:</b>\n\n` +
        (senderIdStr ? `• <b>Sizning Telegram ID:</b> <code>${senderIdStr}</code>\n` : '') +
        (senderUsername ? `• <b>Sizning Username:</b> @${senderUsername}\n` : '') +
        `• <b>Chat ID:</b> <code>${chatId || 'Shaxsiy chat'}</code>\n` +
        `• <b>Guruh nomi:</b> ${chatTitle || 'Shaxsiy chat'}\n` +
        `• <b>Bog‘langan filial:</b> <b>${isIshonchBranch ? '🏢 Ishonchli Taom Catering' : '👑 Osiyo Catering (Bosh oshxona)'}</b>\n` +
        `• <b>Idish turi:</b> ${isIshonchBranch ? 'Faqat Bittali idishlar' : 'Setli (5-talik) + Bittali + Sho‘rva'}\n\n` +
        `<i>Buyruqlar:</i>\n` +
        `• <code>/ruxsat @username</code> yoki <code>/ruxsat 123456789</code> — xodimga ruxsat berish\n` +
        `• <code>/adminlar</code> — ruxsat berilganlar ro‘yxati\n` +
        `• <code>/yopiq</code> / <code>/ochiq</code> — faqat ruxsat etilganlarga cheklash`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // Command 0.0.a: Grant Telegram user access (/ruxsat @username or /ruxsat 12345678 or reply)
  if (cleanLower === '/ruxsat' || cleanLower.startsWith('/ruxsat ') || cleanLower.startsWith('/adduser ')) {
    const arg = trimmed.replace(/^\/(ruxsat|adduser)(@osiyodeliverybot)?/i, '').trim();
    const target = parseAllowTarget(arg, senderMeta?.repliedFrom);
    if (!target) {
      return {
        replyText:
          `❓ <b>Foydalanuvchiga ruxsat berish tartibi (emailsiz):</b>\n\n` +
          `1) Xodimning xabariga <i>Reply</i> qilib <code>/ruxsat</code> yozing, YOKI\n` +
          `2) <code>/ruxsat @username</code> yoki <code>/ruxsat 123456789</code> shaklida yuboring.\n\n` +
          `<i>Xodim o‘z Telegram ID sini bilishi uchun botga <code>/myid</code> yozishi kifoya.</i>`,
      };
    }
    if (senderIdStr && !telegramAccessConfig.ownerIds.includes(senderIdStr)) {
      if (telegramAccessConfig.ownerIds.length > 0) {
        return { replyText: `⚠️ Ruxsat berish huquqi faqat asosiy bot egasida.` };
      }
      telegramAccessConfig.ownerIds.push(senderIdStr);
    }
    telegramAccessConfig = addAllowedTelegramUser(telegramAccessConfig, target, 'admin');
    await saveAllowedTelegramConfigToFirestore(telegramAccessConfig);
    return {
      replyText:
        `✅ <b>Telegram foydalanuvchiga ruxsat berildi!</b>\n\n` +
        `• <b>Foydalanuvchi:</b> ${target.displayName}\n` +
        `• <b>Ruxsat holati:</b> Emailsiz va parolsiz to‘liq kirish (Food Calculator)\n\n` +
        `Endi u <b>«📱 Bot Ichida Kalkulyator (Emailsiz)»</b> orqali ham, Mini App orqali ham ishlay oladi.`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // Command 0.0.b: List / Remove / Toggle restriction for Telegram users
  if (cleanLower === '/adminlar' || cleanLower === '/users') {
    const listStr =
      telegramAccessConfig.users.length > 0
        ? telegramAccessConfig.users
            .map(
              (u, i) =>
                `${i + 1}. <b>${u.displayName}</b>${u.telegramId ? ` (ID: <code>${u.telegramId}</code>)` : ''}${
                  u.username ? ` (@${u.username})` : ''
                }`
            )
            .join('\n')
        : '<i>Hali qo‘shimcha foydalanuvchi qo‘shilmagan.</i>';

    return {
      replyText:
        `👥 <b>Ruxsat Berilgan Telegram Foydalanuvchilar:</b>\n\n` +
        `• <b>Rejim:</b> ${telegramAccessConfig.restrictAccess ? '🔒 Faqat ro‘yxatdagilar' : '🌐 Hamma kirishi mumkin (Ochiq)'}\n` +
        `• <b>Asosiy admin ID:</b> ${telegramAccessConfig.ownerIds.join(', ') || 'Avto'}\n\n` +
        `${listStr}\n\n` +
        `<i>Buyruqlar:</i> <code>/ruxsat @user</code>, <code>/ochirish @user</code>, <code>/yopiq</code>, <code>/ochiq</code>`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  if (cleanLower.startsWith('/ochirish ') || cleanLower.startsWith('/deluser ')) {
    const arg = trimmed.replace(/^\/(ochirish|deluser)(@osiyodeliverybot)?/i, '').trim();
    const resDel = removeAllowedTelegramUser(telegramAccessConfig, arg);
    telegramAccessConfig = resDel.config;
    await saveAllowedTelegramConfigToFirestore(telegramAccessConfig);
    return {
      replyText:
        resDel.removedCount > 0
          ? `🗑 <b>${arg}</b> ruxsat ro‘yxatidan olib tashlandi.`
          : `ℹ️ <b>${arg}</b> ro‘yxatda topilmadi.`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  if (cleanLower === '/yopiq' || cleanLower === '/ochiq') {
    const restrict = cleanLower === '/yopiq';
    if (senderIdStr && !telegramAccessConfig.ownerIds.includes(senderIdStr)) {
      telegramAccessConfig.ownerIds.push(senderIdStr);
    }
    telegramAccessConfig = {
      ...telegramAccessConfig,
      restrictAccess: restrict,
      updated_at: new Date().toISOString(),
    };
    await saveAllowedTelegramConfigToFirestore(telegramAccessConfig);
    return {
      replyText: restrict
        ? `🔒 Rejim <b>«Faqat ruxsat berilgan Telegram foydalanuvchilar»</b> ga o‘tkazildi (Email kerak emas).`
        : `🌐 Rejim <b>«Ochiq kirish»</b> ga o‘tkazildi — barcha xodimlar emailsiz kira oladi.`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // Command 0.0.c: Configure live public Mini App URL
  if (cleanLower.startsWith('/seturl ')) {
    const rawUrl = trimmed.replace(/^\/seturl(@osiyodeliverybot)?/i, '').trim().replace(/\/+$/, '');
    if (!rawUrl.startsWith('https://')) {
      return { replyText: `⚠️ Havola <code>https://</code> bilan boshlanishi kerak. Masalan: <code>/seturl https://sizning-sayt.run.app</code>` };
    }
    dynamicPublicAppUrl = rawUrl;
    await savePublicAppUrlToFirestore(rawUrl);
    return {
      replyText: `✅ Mini App havolasi yangilandi va Firebase’ga saqlandi:\n<code>${dynamicPublicAppUrl}/miniapp</code>`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // Command 0.0.d: Demo seeding disabled in production
  if (cleanLower === '/demo') {
    return {
      replyText:
        `ℹ️ <b>Production rejimi faol</b>\n\nDemo ma’lumotlar o‘chirilgan. Haqiqiy kunlik Kollektiv menyusini yuborishingiz yoki Mini App orqali ishlashingiz mumkin.`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // Suppress unused warning when evaluating isCmd
  void isCmd;

  // Command 0.0.1: Change branch explicitly
  if (cleanLower === '/filial ishonch' || cleanLower === '/branch ishonch') {
    if (chatIdStr) {
      chatBranchMap[chatIdStr] = 'ishonch';
      await saveBranchChatMapToFirestore(chatBranchMap);
    }
    return {
      replyText:
        `✅ <b>Muvaffaqiyatli bog‘landi!</b>\n\n` +
        `Ushbu guruh <b>🏢 Ishonchli Taom Catering</b> filialiga biriktirildi (Firebase’ga saqlandi).\n` +
        `• Barcha buyurtmalar va taomlar endi <b>faqat Bittali idishda</b> qabul qilinadi.\n` +
        `• Admin hisobotlarida bosh oshxona (Osiyo)ning Setli yoki Sho‘rva qoldiqlari ko‘rinmaydi.`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  if (cleanLower === '/filial osiyo' || cleanLower === '/branch osiyo') {
    if (chatIdStr) {
      chatBranchMap[chatIdStr] = 'osiyo';
      await saveBranchChatMapToFirestore(chatBranchMap);
    }
    return {
      replyText:
        `✅ <b>Muvaffaqiyatli bog‘landi!</b>\n\n` +
        `Ushbu guruh <b>👑 Osiyo Catering (Bosh oshxona)</b> filialiga biriktirildi (Firebase’ga saqlandi).\n` +
        `• Setli + Bittali + Suyuq Sho‘rva va Peresipka to‘liq nazoratda!`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // 0.0 Kollektiv Daily Menu Detection (masalan: "Setli", "Bitali/Bittali", "Itogo", "Suyiq/Sho'rva", yoki bitta bo'limli menyu)
  if (isKollektivMenuText(trimmed)) {
    const menuResult = parseKollektivMenu(trimmed);
    if (menuResult.success) {
      const todayTashkentKey = getTashkentClockParts().dateKey;
      const todaysActiveOrders = groupOrders.filter(
        (o) => o.status !== 'cancelled' && (!o.createdAt || getTashkentClockParts(new Date(o.createdAt)).dateKey === todayTashkentKey)
      );
      foodItems = reconcileOrdersOntoFoods(
        applyKollektivMenuToFoods(menuResult, foodItems),
        todaysActiveOrders
      );
      lastKollektivMenu = menuResult;
      initCounterOutput();
      await persistCurrentState();
      await persistTomorrowMenuIfEvening(menuResult, trimmed);
      return {
        replyText: menuResult.summaryText,
        keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
      };
    }
  }

  // 0.1 20:00 Kollektiv Reminder Command
  if (lower.includes('20:00') || lower.includes('eslat') || cleanLower === '/remind') {
    return {
      replyText:
        `⏰ <b>Ertangi Menyu Eslatmasi (Kollektiv):</b>\n\n` +
        `Hurmatli Admin! Ertangi kunlik savdo uchun ovqatlar menyusi va sonini yuborish vaqti bo‘ldi.\n\n` +
        `<i>Iltimos, Kollektiv guruhiga menyuni odatiy shaklda yuboring:</i>\n\n` +
        `<code>Setli\nКотлет 55\nКуриный казан кебаб 70\nМанти 180\nМакарон 60\n\nSuyiq 50\n\nBittali\nКотлет 50\nКуриный казан кебаб 30\nМанти 200\nМакарон 25\n\nItogo\nКотлет 105\nКуриный казан кебаб 100\nМанти 380\nМакарон 85\n\nSuyiq 50</code>\n\n` +
        `<i>AI agent bu menyuni 100% aniqlik bilan qabul qilib, ertangi kunlik bazani avtomat yaratadi.</i>`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // 0.1.5 /shablon command: Send ready-to-copy templates for Lavka, Chaka Savdo (Setli/Bittali), and Mahalla Catering
  if (cleanLower === '/shablon' || cleanLower === '/template' || cleanLower === 'shablon') {
    return {
      replyText:
        `📝 <b>Zakazlar Uchun Rasmiy Shablonlar (Nusxa olib foydalaning):</b>\n\n` +
        `<b>1️⃣ Lavka Guruhi (Doim Bittali idish):</b>\n` +
        `<pre>${ORDER_TEMPLATES.lavka}</pre>\n\n` +
        `<b>2️⃣ Chaka Savdo — Setli idishda:</b>\n` +
        `<pre>${ORDER_TEMPLATES.chaka_setli}</pre>\n\n` +
        `<b>3️⃣ Chaka Savdo — Bittali idishda:</b>\n` +
        `<pre>${ORDER_TEMPLATES.chaka_bitali}</pre>\n\n` +
        `<b>4️⃣ Mahalla Catering (Edit qilinsa ham qayta qo‘shilmaydi, aniq jamlanadi):</b>\n` +
        `<pre>${ORDER_TEMPLATES.mahalla}</pre>`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // 0.2 Telegram Group Kitchen Order Detection (supports NEW + EDITED messages with ZERO double-counting!)
  const isSingleLineNaturalCommand =
    !trimmed.includes('\n') &&
    !/zakz|zakaz|заказ|buyurtma/i.test(lower) &&
    (lower.includes('berildi') ||
      lower.includes('sotild') ||
      lower.includes('ketd') ||
      lower.includes('qaytar') ||
      lower.includes('ishonchga') ||
      lower.includes('mahallaga'));

  if (!isSingleLineNaturalCommand && looksLikeGroupOrder(trimmed)) {
    const lockGroupBranch = isGroup && Boolean(chatIdStr && chatBranchMap[chatIdStr]);
    const existingIdx = telegramMessageKey
      ? groupOrders.findIndex((o) => o.telegramMessageKey === telegramMessageKey)
      : -1;

    // Case A: Existing message was EDITED (e.g., Mahalla Catering or group order updated)
    if (existingIdx !== -1) {
      if (!isEditedMessage) {
        console.log(`⏭️ [Telegram] Allaqachon qabul qilingan xabar (${telegramMessageKey}) qayta o‘tkazildi.`);
        return { replyText: '' };
      }

      const existingOrder = groupOrders[existingIdx];
      if ((existingOrder.rawText || '').trim() === trimmed) {
        return { replyText: '' };
      }

      // 1) Roll back ONLY this message's previous counts cleanly
      reverseGroupOrderFromFoods(existingOrder, foodItems);

      // 2) Re-parse full edited text & apply new consolidated counts
      const nextEditCount = (existingOrder.editCount || 0) + 1;
      const existingPayStatus: OrderPaymentStatus =
        existingOrder.paymentStatus ||
        (existingOrder.isDebt && !existingOrder.debtSettled
          ? 'debt'
          : existingOrder.isDebt && existingOrder.debtSettled
          ? 'paid_cash'
          : 'pending');
      const editedResult = processGroupOrderMessage(trimmed, foodItems, activeBranch, lockGroupBranch, {
        telegramMessageKey,
        preserveOrderId: existingOrder.id,
        preserveOrderNumber: existingOrder.orderNumber,
        preserveCreatedAt: existingOrder.createdAt,
        editCount: nextEditCount,
        clientUsername: existingOrder.clientUsername || senderMeta?.repliedFrom?.username || senderMeta?.username,
        preservePaymentStatus: existingPayStatus,
        preservePaidAmount: existingOrder.paidAmount,
      });

      if (editedResult.success && editedResult.order) {
        const addedItems = computeAddedItemsDiff(existingOrder.items, editedResult.order.items);
        const prevHistory: OrderEditHistoryEntry[] =
          Array.isArray(existingOrder.editHistory) && existingOrder.editHistory.length > 0
            ? [...existingOrder.editHistory]
            : [
                {
                  timeLabel: existingOrder.createdAt ? getTashkentTimeHHMM(new Date(existingOrder.createdAt)) : getTashkentTimeHHMM(),
                  timestamp: existingOrder.createdAt || new Date().toISOString(),
                  addedItems: existingOrder.items.map((it) => ({ foodName: it.foodName, quantity: it.quantity })),
                  totalAfter: existingOrder.totalQuantity,
                  isInitial: true,
                },
              ];
        prevHistory.push({
          timeLabel: getTashkentTimeHHMM(),
          timestamp: new Date().toISOString(),
          addedItems:
            addedItems.length > 0
              ? addedItems
              : editedResult.order.items.map((it) => ({ foodName: it.foodName, quantity: it.quantity })),
          totalAfter: editedResult.order.totalQuantity,
          isInitial: false,
        });

        editedResult.order.editHistory = prevHistory;
        editedResult.order.isDebt = existingOrder.isDebt;
        editedResult.order.debtAmount = existingOrder.isDebt ? editedResult.order.totalAmount : existingOrder.debtAmount;
        editedResult.order.debtNote = existingOrder.debtNote;
        editedResult.order.debtMarkedAt = existingOrder.debtMarkedAt;
        editedResult.order.debtSettled = existingOrder.debtSettled;
        editedResult.order.debtSettledAt = existingOrder.debtSettledAt;
        editedResult.order.paymentUpdatedAt = existingOrder.paymentUpdatedAt;
        editedResult.order.paymentUpdatedBy = existingOrder.paymentUpdatedBy;

        groupOrders[existingIdx] = editedResult.order;
        initCounterOutput();
        await persistCurrentState();
        await saveGroupOrderToFirestore(editedResult.order);

        if (
          (editedResult.order.paymentStatus === 'paid_cash' || editedResult.order.paymentStatus === 'paid_card') &&
          editedResult.order.totalAmount > 0
        ) {
          const confirmedAmt =
            editedResult.order.paidAmount && editedResult.order.paidAmount > 0
              ? editedResult.order.paidAmount
              : editedResult.order.totalAmount;
          await saveBotCashTransactionToFirestore({
            id: `tx_tg_${editedResult.order.id}`,
            idempotency_key: `TG_ORD_${editedResult.order.id}`,
            type: 'order_income',
            category: 'savdo',
            branch: editedResult.order.branch || activeBranch,
            amount: confirmedAmt,
            payment_method: editedResult.order.paymentStatus === 'paid_card' ? 'card' : 'cash',
            reference_id: editedResult.order.id,
            performed_by: `${senderName} (Telegram Edit #${nextEditCount})`,
            description: `Telegram zakaz (Edit #${nextEditCount}): ${editedResult.order.orderNumber} (${editedResult.order.totalQuantity} porsiya)`,
            timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
          });
        }

        console.log(`✏️ [Telegram] Tahrirlangan zakaz qayta hisoblandi (${editedResult.order.channel}, Edit #${nextEditCount}): ${editedResult.order.totalQuantity} porsiya`);

        if (isGroup) {
          if (
            isPollingActive &&
            telegramAccessConfig.ownerIds.length > 0 &&
            ((editedResult.peresipkaAlerts?.length || 0) > 0 || (editedResult.shortageAlerts?.length || 0) > 0)
          ) {
            const pMsgs = (editedResult.peresipkaAlerts || []).map((p) =>
              p.direction === 'set_to_bitali'
                ? `🔄 <b>${p.foodName}</b>: ${p.count} ta Set ➔ Bittaliga peresipka`
                : `🔄 <b>${p.foodName}</b>: ${p.count} ta Bittali ➔ Setliga peresipka`
            );
            const sMsgs = (editedResult.shortageAlerts || []).map(
              (s) => `⚠️ <b>YETMAYAPTI:</b> ${s.foodName} — <b>${s.missing} ta</b> yetmayapti!`
            );
            const alertBody =
              `📢 <b>Oshxona Ogohlantirishi (${editedResult.order.branch === 'ishonch' ? 'Ishonchli Taom' : 'Osiyo'} • ${editedResult.order.orderNumber} tahrir):</b>\n\n` +
              [...pMsgs, ...sMsgs].join('\n');
            for (const ownerId of telegramAccessConfig.ownerIds) {
              void sendTelegramMessage(ownerId, alertBody).catch(() => {});
            }
          }
          return {
            replyText: '',
            reactionEmoji: '👍',
          };
        }
        return {
          replyText: editedResult.summaryMessage,
          keyboardMarkup: getFoodCalculatorKeyboardMarkup(false),
        };
      }
      return { replyText: '' };
    }

    // Case B: Brand-new message (check identical rawText dedup only if not an edited_message)
    if (!isEditedMessage) {
      const isDuplicateOrder = groupOrders.some(
        (o) => o.branch === activeBranch && (o.rawText || '').trim() === trimmed
      );
      if (isDuplicateOrder) {
        console.log(`⏭️ [Telegram] Takroriy buyurtma e’tiborsiz qoldirildi (${activeBranch}): ${trimmed.slice(0, 40)}`);
        return { replyText: '' };
      }
    }

    const orderResult = processGroupOrderMessage(trimmed, foodItems, activeBranch, lockGroupBranch, {
      telegramMessageKey,
      clientUsername: senderMeta?.repliedFrom?.username || senderMeta?.username,
    });
    if (orderResult.success && orderResult.order) {
      orderResult.order.editHistory = [
        {
          timeLabel: getTashkentTimeHHMM(),
          timestamp: orderResult.order.createdAt,
          addedItems: orderResult.order.items.map((it) => ({ foodName: it.foodName, quantity: it.quantity })),
          totalAfter: orderResult.order.totalQuantity,
          isInitial: true,
        },
      ];
      groupOrders.unshift(orderResult.order);
      initCounterOutput();
      await persistCurrentState();
      await saveGroupOrderToFirestore(orderResult.order);
      // Qabul qilingan zakazlar guruhida bot HECH QACHON matnli xabar yubormaydi — faqat jimgina 👍 reaksiyasi!
      if (isGroup) {
        if (
          isPollingActive &&
          telegramAccessConfig.ownerIds.length > 0 &&
          ((orderResult.peresipkaAlerts?.length || 0) > 0 || (orderResult.shortageAlerts?.length || 0) > 0)
        ) {
          const pMsgs = (orderResult.peresipkaAlerts || []).map((p) =>
            p.direction === 'set_to_bitali'
              ? `🔄 <b>${p.foodName}</b>: ${p.count} ta Set ➔ Bittaliga peresipka`
              : `🔄 <b>${p.foodName}</b>: ${p.count} ta Bittali ➔ Setliga peresipka`
          );
          const sMsgs = (orderResult.shortageAlerts || []).map(
            (s) => `⚠️ <b>YETMAYAPTI:</b> ${s.foodName} — <b>${s.missing} ta</b> yetmayapti!`
          );
          const alertBody =
            `📢 <b>Oshxona Ogohlantirishi (${orderResult.order.branch === 'ishonch' ? 'Ishonchli Taom' : 'Osiyo'} • ${orderResult.order.orderNumber}):</b>\n\n` +
            [...pMsgs, ...sMsgs].join('\n');
          for (const ownerId of telegramAccessConfig.ownerIds) {
            void sendTelegramMessage(ownerId, alertBody).catch(() => {});
          }
        }
        return {
          replyText: '',
          reactionEmoji: '👍',
        };
      }
      return {
        replyText: orderResult.summaryMessage,
        keyboardMarkup: getFoodCalculatorKeyboardMarkup(false),
      };
    }
  }

  // 1. /start or greeting or /miniapp
  if (cleanLower === '/start' || cleanLower.startsWith('/start') || cleanLower === '/miniapp' || cleanLower === 'salom') {
    if (isIshonchBranch) {
      return {
        replyText:
          `Assalomu alaykum, <b>${senderName}</b>! 👨‍🍳\n\n` +
          `<b>🏢 "Ishonchli Taom Catering" — Admin Boshqaruvi</b>\n` +
          `<i>Filial qoidasi: Faqat Bittali idishlar sotiladi (Sho‘rva va Setli idishlar yo‘q).</i>\n\n` +
          `📊 <b>FILIALNING KUNLIK BALANSI:</b>\n` +
          `• Bosh oshxonadan olingan: <b>${ishonchTotalGiven} ta (Bittali)</b>\n` +
          `• Guruh orqali sotilgan: <b>${ishonchSoldFromOrders} ta</b>\n` +
          `• Filialdagi amaldagi qoldiq: <b>${ishonchRemaining} ta</b>\n\n` +
          `👇 <i>Buyurtma yuborish uchun odatiy shaklda yozing: "Zakz 15, Osh 3, Langet 2, 901234567"</i>`,
        keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
      };
    }

    const welcome =
      `Assalomu alaykum, <b>${senderName}</b>! 👨‍🍳\n\n` +
      `<b>👑 "Osiyo Catering" Food Calculator — Bosh Admin</b>\n` +
      `Filiallar: <i>Ishonchli Taom, Mahalla Catering, Lavka Groups</i>\n\n` +
      `📊 <b>ZERO-SUM BALANS HOLATI:</b>\n` +
      `• Jami pishdi: <b>${totalCooked} dona</b>\n` +
      `• Sotildi / Berildi: <b>${totalDispatched} dona</b>\n` +
      `• Oshxonada qoldi: <b>${totalRemaining} dona</b>\n` +
      (totalPeresipka > 0 ? `• 🔄 Peresipka qilingan: <b>${totalPeresipka} ta Set ⇄ Bitali</b>\n\n` : '\n') +
      `👇 <i>Telegram ichida qulay boshqarish uchun Admin Mini App'ni oching yoki buyruq yozing:</i>`;

    return {
      replyText: welcome,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // 2. Peresipka command
  if (lower.includes('peresipka') || cleanLower === '/peresipka') {
    const peresipkaLines = foodItems
      .filter((f) => !f.is_bitali_only)
      .map((f) => {
        const sBal = calculateSetRemainingBalance(f);
        const bBal = calculateBitaliRemainingBalance(f);
        const pS2B = f.replate_needed || 0;
        const pB2S = f.replate_to_set || 0;
        const prepTag = [
          pS2B > 0 ? `Set➔Bit: <b>${pS2B}</b>` : '',
          pB2S > 0 ? `Bit➔Set: <b>${pB2S}</b>` : '',
        ].filter(Boolean).join(', ');
        const shortageTag =
          sBal < 0 || bBal < 0
            ? ` ⚠️ <b>Yetmayapti: ${Math.abs(Math.min(0, sBal) + Math.min(0, bBal))} ta</b>`
            : '';
        return `• <b>${f.food_name}</b>: Set: <b>${sBal}</b> | Bitali: <b>${bBal}</b>${prepTag ? ` | ${prepTag}` : ''}${shortageTag}`;
      })
      .join('\n');

    const bitaliOnlyShortages = foodItems
      .filter((f) => f.is_bitali_only && calculateBitaliRemainingBalance(f) < 0)
      .map(
        (f) =>
          `• ⚠️ <b>${f.food_name}</b> (Faqat Bittali): <b>${Math.abs(calculateBitaliRemainingBalance(f))} ta yetmayapti!</b>`
      )
      .join('\n');

    return {
      replyText:
        `🔄 <b>Peresipka va Qoldiq Holati (Osiyo & Ishonchli Taom):</b>\n\n` +
        (peresipkaLines || '<i>Hozircha Setli menyu kiritilmagan.</i>') +
        (bitaliOnlyShortages ? `\n\n⚠️ <b>Faqat Bittali Taomlarda Yetishmovchilik:</b>\n${bitaliOnlyShortages}` : '') +
        `\n\n<i>Eslatma: Setli ro‘yxatda bo‘lmagan taomlar (Норин, Аччик ош, Sho‘rva...) faqat Bittali idishdan ayriladi va peresipka qilinmaydi.</i>`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // 3. Branches command
  if (cleanLower === '/branches' || cleanLower === '/filial' || cleanLower === '/filiallar' || lower.includes('filiallar')) {
    const ishonchTotal = foodItems.reduce((s, f) => s + (f.ishonch_given_count || 0), 0);
    const mahallaTotal = foodItems.reduce((s, f) => s + (f.mahalla_given_count || 0), 0);
    const lavkaTotal = foodItems.reduce((s, f) => s + (f.lavka_given_count || 0), 0);

    return {
      replyText:
        `🏢 <b>Filiallarga Taqsimot (Branch Dispatches):</b>\n\n` +
        `• <b>Ishonchli Taom:</b> ${ishonchTotal} ta berilgan\n` +
        `• <b>Mahalla Catering:</b> ${mahallaTotal} ta berilgan\n` +
        `• <b>Lavka Guruhlari:</b> ${lavkaTotal} ta berilgan\n\n` +
        `Jami filiallarga chiqim: <b>${ishonchTotal + mahallaTotal + lavkaTotal} dona</b>\n` +
        `<i>Filiallardan qaytarilgan taomlar darhol oshxona qoldig‘iga qo‘shiladi.</i>`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // 4. Balans command
  if (lower.includes('balans') || lower.includes('reja') || cleanLower === '/balans') {
    if (isIshonchBranch) {
      return {
        replyText:
          `📊 <b>"Ishonchli Taom Catering" Kunlik Balansi:</b>\n\n` +
          `• Bosh oshxonadan olingan: <b>${ishonchTotalGiven} dona</b>\n` +
          `• Sotilgan porsiyalar: <b>${ishonchSoldFromOrders} dona</b>\n` +
          `• Filialdagi amaldagi qoldiq: <b>${ishonchRemaining} dona</b>\n\n` +
          `<i>Qadoq shakli: 100% Bittali idish.</i>`,
        keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
      };
    }

    return {
      replyText:
        `📊 <b>ZERO-SUM BALANS (Osiyo Catering Bosh Baza):</b>\n\n` +
        `• Jami Pishdi: <b>${totalCooked} dona</b>\n` +
        `• Sotildi / Berildi: <b>${totalDispatched} dona</b>\n` +
        `• Oshxonada Qoldi: <b>${totalRemaining} dona</b>\n` +
        `• Peresipka: <b>${totalPeresipka} dona</b>`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // 4.1 Menu command
  if (cleanLower === '/menu' || cleanLower === 'menyu' || cleanLower === '/taomnoma') {
    if (isIshonchBranch) {
      const ishonchLines = foodItems
        .filter((f) => (f.ishonch_given_count || 0) > 0 || f.single_planned_count > 0)
        .map(
          (f) => `• <b>${f.food_name}</b> (Bittali): <b>${f.ishonch_given_count || 0} ta</b> berilgan | Narxi: ${f.unit_price_single.toLocaleString('uz-UZ')} so‘m`
        )
        .join('\n');

      return {
        replyText:
          `📋 <b>"Ishonchli Taom Catering" Menyusi:</b>\n\n` +
          (ishonchLines || `<i>Hozircha filialga taomlar ajratilmagan.</i>`) +
          `\n\n<i>Eslatma: Ushbu filialga faqat Bittali idishlar yetkaziladi.</i>`,
        keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
      };
    }

    const soup = lastKollektivMenu?.soup_count ?? 0;
    if (foodItems.length === 0 && soup === 0) {
      return {
        replyText:
          `📋 <b>Bugungi Kollektiv Menyusi (Osiyo Catering):</b>\n\n` +
          `<i>Hozircha kunlik menyu kiritilmagan (0 ta).</i>\n` +
          `<i>Menyuni botga matn shaklida yuboring yoki Mini App orqali kiriting.</i>`,
        keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
      };
    }

    const dishLines = foodItems.map(
      (f) => `• <b>${f.food_name}</b>: Set: <b>${f.set_planned_count}</b> | Bitali: <b>${f.single_planned_count}</b> | Jami: <b>${calculateTotalCooked(f)}</b>`
    ).join('\n');

    return {
      replyText:
        `📋 <b>Bugungi Kollektiv Menyusi (Osiyo Catering):</b>\n\n` +
        (dishLines || '<i>Taomlar ro‘yxati bo‘sh</i>') +
        `\n\n🍲 <b>Suyuq Sho‘rva:</b> <b>${soup} ta</b> (Faqat Osiyo Catering)\n` +
        `<i>Eslatma: Har kuni 20:00 da ertangi kun menyusi kiritiladi.</i>`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // 4.2 Clear All Demo Data command (wipes memory + Firestore)
  if (
    cleanLower === '/tozalash' ||
    cleanLower === '/tozala' ||
    cleanLower === '/cleardata' ||
    cleanLower === '/clear' ||
    cleanLower === '/reset' ||
    cleanLower === 'tozalash' ||
    cleanLower === 'tozala'
  ) {
    const wipeRes = await resetAllErpDataAndFirestore();

    return {
      replyText:
        `🧹 <b>Barcha ma’lumotlar Firebase va serverdan to‘liq tozalandi!</b>\n\n` +
        `• O‘chirilgan baza yozuvlari: <b>${wipeRes.deletedCount} ta</b>\n` +
        `• Taomlar menyusi: <b>0 ta (toza)</b>\n` +
        `• Buyurtmalar ro‘yxati: <b>0 ta</b>\n` +
        `• Sotilgan porsiyalar: <b>0 ta</b>\n` +
        `• Filiallarga berilganlar: <b>0 ta</b>\n` +
        `• Kassa/Moliya yozuvlari: <b>0 so‘m</b>\n\n` +
        `<i>Tizim 100% toza holatda! Kollektiv menyusini yuboring yoki yangi zakaz kiriting.</i>`,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // 5. Natural language sales or dispatch parsing (ONLY in private admin DM, NEVER in group chats!)
  let actionTaken = false;
  let responseText = '';

  const matchedNaturalFood = !isGroup
    ? matchFoodItem(trimmed, foodItems) ||
      foodItems.find((f) => lower.includes(f.food_name.toLowerCase())) ||
      null
    : null;

  if (!isGroup && matchedNaturalFood) {
    const food = matchedNaturalFood;
    const m = trimmed.match(/(\d+)/);
    const qty = m ? parseInt(m[1], 10) : 1;

    if (lower.includes('ishonch')) {
      const res = processBranchTransfer(food, 'ishonch', qty);
      if (res.success) {
        branchTransfers.unshift({
          id: `tx_${Date.now()}`,
          branch: 'ishonch',
          foodId: food.id,
          foodName: food.food_name,
          quantity: qty,
          time: getTashkentTimeHHMM(),
        });
      }
      responseText = res.message;
      actionTaken = true;
    } else if (lower.includes('mahalla')) {
      const res = processBranchTransfer(food, 'mahalla', qty);
      if (res.success) {
        branchTransfers.unshift({
          id: `tx_${Date.now()}`,
          branch: 'mahalla',
          foodId: food.id,
          foodName: food.food_name,
          quantity: qty,
          time: getTashkentTimeHHMM(),
        });
      }
      responseText = res.message;
      actionTaken = true;
    } else if (lower.includes('set') && !isIshonchBranch) {
      // Set sale (only Osiyo Catering)
      const setBal = calculateSetRemainingBalance(food);
      if (setBal >= qty) {
        food.set_sold_count += qty;
        responseText = `✅ <b>${food.food_name}</b>: ${qty} ta Setli sotildi. (Qoldi: ${calculateSetRemainingBalance(food)} Set)`;
        actionTaken = true;
        const rev = qty * (food.unit_price_set || 55000);
        await saveBotCashTransactionToFirestore({
          id: `tx_tg_sale_${Date.now()}`,
          idempotency_key: `TG_SALE_${food.id}_SET_${Date.now()}`,
          type: 'order_income',
          category: 'savdo',
          branch: 'osiyo',
          amount: rev,
          payment_method: 'cash',
          performed_by: `${senderName} (Telegram)`,
          description: `Telegram sotuv: ${food.food_name} (${qty} ta Setli)`,
          timestamp: getTashkentDateTimeDisplay(),
        });
      } else {
        responseText = `⚠️ Yetarli Setli ${food.food_name} mavjud emas (Mavjud: ${setBal} ta)!`;
        actionTaken = true;
      }
    } else if (lower.includes('bitali') || lower.includes('sotild') || lower.includes('ketd')) {
      // Bitali sale with peresipka check
      const bitaliBal = calculateBitaliRemainingBalance(food);
      if (bitaliBal < qty) {
        const deficit = qty - Math.max(0, bitaliBal);
        if (!food.is_bitali_only && food.set_planned_count > 0) {
          const setBal = calculateSetRemainingBalance(food);
          if (setBal >= deficit) {
            executePeresipka(food, deficit);
            food.single_sold_count += qty;
            responseText = `✅ <b>${food.food_name}</b>: ${qty} ta Bitali sotildi!\n🔄 <i>Bitali tugagani sababli ${deficit} ta Set ➔ Bitaliga peresipka qilindi.</i>\n(Bitali qoldiq: ${calculateBitaliRemainingBalance(food)} ta)`;
            actionTaken = true;
          } else {
            responseText = `⚠️ Bitali tugagan va Set qoldig‘i ham yetarli emas!`;
            actionTaken = true;
          }
        } else {
          responseText = `⚠️ "${food.food_name}" taomida Bitali qoldiq yetarli emas!`;
          actionTaken = true;
        }
      } else {
        food.single_sold_count += qty;
        responseText = `✅ <b>${food.food_name}</b>: ${qty} ta Bitali sotildi. (Qoldi: ${calculateBitaliRemainingBalance(food)} Bitali)`;
        actionTaken = true;
      }
      if (actionTaken && responseText.startsWith('✅')) {
        const rev = qty * (food.unit_price_single || 45000);
        await saveBotCashTransactionToFirestore({
          id: `tx_tg_sale_${Date.now()}`,
          idempotency_key: `TG_SALE_${food.id}_SINGLE_${Date.now()}`,
          type: 'order_income',
          category: 'savdo',
          branch: activeBranch,
          amount: rev,
          payment_method: 'cash',
          performed_by: `${senderName} (Telegram)`,
          description: `Telegram sotuv: ${food.food_name} (${qty} ta Bittali)`,
          timestamp: getTashkentDateTimeDisplay(),
        });
      }
    }
  }

  if (actionTaken) {
    await persistCurrentState();
    return {
      replyText: responseText,
      keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
    };
  }

  // If in group chat and no command/order matched, stay quiet to avoid spamming the group
  if (isGroup && !lower.includes('@osiyodeliverybot')) {
    return { replyText: '' };
  }

  // Default guide (in private chats or when directly addressed)
  return {
    replyText:
      `Tushundim, <b>${senderName}</b>! 👨‍🍳\n\n` +
      `Siz bot orqali quyidagi amallarni bajarishingiz mumkin:\n` +
      `• <i>"Лангет setli 10 ta sotildi"</i>\n` +
      `• <i>"Ishonchga 30 ta osh berildi"</i>\n` +
      `• <i>"Mahallaga 20 ta tok"</i>\n` +
      `• <i>/id, /menu, /balans, /peresipka</i>\n\n` +
      `Yoki to‘liq imkoniyatlar uchun pastdagi <b>Food Calculator Mini App</b> tugmasini bosing!`,
    keyboardMarkup: getFoodCalculatorKeyboardMarkup(isGroup),
  };
}

// ============================================================================
// 3. REST API ENDPOINTS (FOOD CALCULATOR ERP)
// ============================================================================

// 1. Get complete Food Calculator State (supports ?date=YYYY-MM-DD Calendar history + Lavka 7-day history)
app.get('/api/food-calculator/state', async (req, res) => {
  await hydrationPromise;
  await ensureCurrentTashkentDayLoaded();
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const todayKey = getTashkentDateKey();
  const reqDate =
    typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : todayKey;

  const lavkaWeeklyHistory = await loadLavkaWeeklyHistoryFromFirestore(groupOrders, todayKey, 7);

  if (reqDate !== todayKey) {
    const historical = await loadStateFromFirestore(reqDate);
    return res.json({
      success: true,
      dateKey: reqDate,
      isHistorical: true,
      foods: historical?.foods || [],
      group_orders: historical?.group_orders || [],
      last_kollektiv_menu: historical?.last_kollektiv_menu || null,
      counter_output: historical?.counter_output || {},
      counter_logs: historical?.counter_logs || [],
      branch_transfers: historical?.branch_transfers || [],
      lavka_groups: [],
      lavka_weekly_history: lavkaWeeklyHistory,
    });
  }

  return res.json({
    success: true,
    dateKey: todayKey,
    isHistorical: false,
    foods: foodItems,
    group_orders: groupOrders,
    last_kollektiv_menu: lastKollektivMenu,
    counter_output: counterOutput,
    counter_logs: counterLogs,
    branch_transfers: branchTransfers,
    lavka_groups: lavkaGroups,
    lavka_weekly_history: lavkaWeeklyHistory,
  });
});

// 1.0 Kollektiv Daily Menu Intake (Admin Setup)
app.post('/api/food-calculator/kollektiv-menu', async (req, res) => {
  await hydrationPromise;
  await ensureCurrentTashkentDayLoaded();
  const { rawText } = req.body;
  if (!rawText || typeof rawText !== 'string') {
    return res.status(400).json({ success: false, error: 'Menyu matni kiritilmadi' });
  }

  const menuResult = parseKollektivMenu(rawText);
  if (!menuResult.success) {
    return res.status(400).json({ success: false, error: 'Kollektiv menyusini tahlil qilib bo‘lmadi' });
  }

  const todayTashkentKey = getTashkentClockParts().dateKey;
  const todaysActiveOrders = groupOrders.filter(
    (o) => o.status !== 'cancelled' && (!o.createdAt || getTashkentClockParts(new Date(o.createdAt)).dateKey === todayTashkentKey)
  );
  foodItems = reconcileOrdersOntoFoods(
    applyKollektivMenuToFoods(menuResult, foodItems),
    todaysActiveOrders
  );
  lastKollektivMenu = menuResult;
  initCounterOutput();
  await persistCurrentState();
  await persistTomorrowMenuIfEvening(menuResult, rawText);

  return res.json({
    success: true,
    menuResult,
    foods: foodItems,
  });
});

// 1.0.1 Trigger 20:00 Kollektiv Reminder
app.post('/api/food-calculator/trigger-evening-reminder', async (_req, res) => {
  const reminderText =
    `⏰ <b>Ertangi Menyu Eslatmasi (Kollektiv):</b>\n\n` +
    `Hurmatli Admin! Ertangi kunlik savdo uchun ovqatlar menyusi va sonini yuborish vaqti bo‘ldi.\n\n` +
    `<i>Iltimos, Kollektiv guruhiga menyuni odatiy shaklda yuboring:</i>\n\n` +
    `<code>Setli\nКотлет 55\nКуриный казан кебаб 70\nМанти 180\nМакарон 60\n\nSuyiq 50\n\nBittali\nКотлет 50\nКуриный казан кебаб 30\nМанти 200\nМакарон 25\n\nItogo\nКотлет 105\nКуриный казан кебаб 100\nМанти 380\nМакарон 85\n\nSuyiq 50</code>`;

  return res.json({
    success: true,
    reminderText,
    time: '20:00',
  });
});

// 1.1 Parse Order from Raw Text (Simulator & Manual Admin Intake)
app.post('/api/food-calculator/parse-order', async (req, res) => {
  await hydrationPromise;
  await ensureCurrentTashkentDayLoaded();
  const { rawText } = req.body;
  if (!rawText || typeof rawText !== 'string') {
    return res.status(400).json({ success: false, error: 'Matn kiritilmadi' });
  }

  const result = processGroupOrderMessage(rawText, foodItems);
  if (!result.success || !result.order) {
    return res.status(400).json({ success: false, error: result.error || 'Buyurtma tahlil qilinmadi' });
  }

  result.order.editHistory = [
    {
      timeLabel: getTashkentTimeHHMM(),
      timestamp: result.order.createdAt,
      addedItems: result.order.items.map((it) => ({ foodName: it.foodName, quantity: it.quantity })),
      totalAfter: result.order.totalQuantity,
      isInitial: true,
    },
  ];
  groupOrders.unshift(result.order);
  initCounterOutput();
  await persistCurrentState();
  await saveGroupOrderToFirestore(result.order);

  return res.json({
    success: true,
    order: result.order,
    summaryMessage: result.summaryMessage,
    foods: foodItems,
    group_orders: groupOrders,
  });
});

// 1.2 Buyurtma holatini yangilash ('new' | 'preparing' | 'delivered' | 'cancelled')
app.post('/api/food-calculator/update-order-status', async (req, res) => {
  try {
    const { orderId, status } = req.body || {};
    const validStatuses = ['new', 'preparing', 'delivered', 'cancelled'];
    if (!orderId || !validStatuses.includes(status)) {
      return res.status(400).json({ success: false, error: 'Buyurtma ID yoki holat noto‘g‘ri' });
    }
    const order = groupOrders.find((o) => o.id === orderId);
    if (!order) {
      return res.status(404).json({ success: false, error: 'Buyurtma topilmadi' });
    }

    const oldStatus = order.status;
    order.status = status;

    // Agar buyurtma bekor qilinsa, porsiyalar qoldiqqa qaytariladi va kassa yozuvi o'chiriladi
    if (status === 'cancelled' && oldStatus !== 'cancelled') {
      reverseGroupOrderFromFoods(order, foodItems);
      await deleteBotCashTransactionFromFirestore(`tx_tg_${order.id}`);
    }

    await persistCurrentState();
    await saveGroupOrderToFirestore(order);

    return res.json({
      success: true,
      order,
      foods: foodItems,
      group_orders: groupOrders,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Ichki server xatosi' });
  }
});

// 1.2.b Qo'lda zakazni tahrirlash (Admin / Mini App) — eski taomlarni qaytarib, yangisini aniq hisoblab qayta ayiradi
app.post('/api/food-calculator/edit-group-order', async (req, res) => {
  try {
    await hydrationPromise;
    await ensureCurrentTashkentDayLoaded();

    const { orderId, items, branch, channel, groupTitle, clientPhone, clientUsername, targetTime, notes, editedBy } =
      req.body || {};

    if (!orderId || typeof orderId !== 'string') {
      return res.status(400).json({ success: false, error: 'Buyurtma ID kiritilmadi' });
    }

    const existingIdx = groupOrders.findIndex((o) => o.id === orderId);
    if (existingIdx === -1) {
      return res.status(404).json({ success: false, error: 'Buyurtma topilmadi' });
    }

    const existingOrder = groupOrders[existingIdx];
    const correction = applyManualOrderCorrection(
      existingOrder,
      {
        items,
        branch,
        channel,
        groupTitle,
        clientPhone,
        clientUsername,
        targetTime,
        notes,
        editedBy: typeof editedBy === 'string' && editedBy.trim() ? editedBy.trim() : 'Admin (Mini App)',
      },
      foodItems
    );

    if (!correction.success || !correction.order) {
      return res.status(400).json({ success: false, error: correction.error || 'Zakazni yangilab bo‘lmadi' });
    }

    groupOrders[existingIdx] = correction.order;
    initCounterOutput();
    await persistCurrentState();
    await saveGroupOrderToFirestore(correction.order);

    // Sync linked cash transaction if order was already marked paid
    if (
      (correction.order.paymentStatus === 'paid_cash' || correction.order.paymentStatus === 'paid_card') &&
      correction.order.status !== 'cancelled'
    ) {
      const confirmedAmt =
        correction.order.paidAmount && correction.order.paidAmount > 0
          ? correction.order.paidAmount
          : correction.order.totalAmount;
      if (confirmedAmt > 0) {
        await saveBotCashTransactionToFirestore({
          id: `tx_tg_${correction.order.id}`,
          idempotency_key: `TG_ORD_${correction.order.id}`,
          type: 'order_income',
          category: 'savdo',
          branch: correction.order.branch || 'osiyo',
          amount: confirmedAmt,
          payment_method: correction.order.paymentStatus === 'paid_card' ? 'card' : 'cash',
          reference_id: correction.order.id,
          performed_by: correction.order.editedBy || 'Admin (Mini App)',
          description: `Qo‘lda tuzatilgan zakaz: ${correction.order.orderNumber} (${correction.order.totalQuantity} porsiya)`,
          timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
        });
      } else {
        await deleteBotCashTransactionFromFirestore(`tx_tg_${correction.order.id}`);
      }
    }

    return res.json({
      success: true,
      order: correction.order,
      foods: foodItems,
      group_orders: groupOrders,
      peresipkaAlerts: correction.peresipkaAlerts,
      shortageAlerts: correction.shortageAlerts,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Zakazni tahrirlashda server xatosi' });
  }
});

// 1.2.c Xato zakazni butunlay o'chirish yoki bekor qilish — taomlar soni va peresipkani 100% joyiga qaytaradi
app.post('/api/food-calculator/delete-group-order', async (req, res) => {
  try {
    await hydrationPromise;
    await ensureCurrentTashkentDayLoaded();

    const { orderId, mode = 'delete' } = req.body || {};
    if (!orderId || typeof orderId !== 'string') {
      return res.status(400).json({ success: false, error: 'Buyurtma ID kiritilmadi' });
    }

    const existingOrder = groupOrders.find((o) => o.id === orderId);
    if (!existingOrder) {
      return res.status(404).json({ success: false, error: 'Buyurtma topilmadi' });
    }

    const safeMode = mode === 'cancel' ? 'cancel' : 'delete';
    const removal = removeOrCancelGroupOrder(existingOrder, foodItems, groupOrders, safeMode);
    groupOrders = removal.groupOrders;

    initCounterOutput();
    await persistCurrentState();
    await deleteBotCashTransactionFromFirestore(`tx_tg_${orderId}`);

    if (safeMode === 'delete') {
      await deleteGroupOrderFromFirestore(orderId);
    } else {
      await saveGroupOrderToFirestore(removal.order);
    }

    return res.json({
      success: true,
      deletedOrderId: safeMode === 'delete' ? orderId : undefined,
      order: removal.order,
      foods: foodItems,
      group_orders: groupOrders,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Zakazni o‘chirishda server xatosi' });
  }
});

// 1.3 Full Payment Classification ('paid_cash' | 'paid_card' | 'debt' | 'pending') + custom amount & @username
app.post('/api/food-calculator/update-order-payment', async (req, res) => {
  const { orderId, paymentStatus, amount, note, clientUsername, updatedBy = 'Admin / Mini App' } = req.body as {
    orderId: string;
    paymentStatus: OrderPaymentStatus;
    amount?: number;
    note?: string;
    clientUsername?: string;
    updatedBy?: string;
  };

  const validStatuses: OrderPaymentStatus[] = ['paid_cash', 'paid_card', 'debt', 'pending'];
  if (!validStatuses.includes(paymentStatus)) {
    return res.status(400).json({ success: false, error: 'Noto‘g‘ri to‘lov statusi' });
  }

  const order = groupOrders.find((o) => o.id === orderId);
  const nowIso = new Date().toISOString();
  const numericAmount = typeof amount === 'number' && Number.isFinite(amount) && amount >= 0 ? Math.round(amount) : undefined;
  const cleanUsername = typeof clientUsername === 'string' ? clientUsername.replace(/^@/, '').trim() : undefined;

  if (order) {
    const wasUnsettledDebt = order.isDebt && !order.debtSettled;
    const effectiveAmount =
      numericAmount !== undefined && numericAmount > 0
        ? numericAmount
        : order.paidAmount && order.paidAmount > 0
        ? order.paidAmount
        : order.totalAmount || 0;

    order.paymentStatus = paymentStatus;
    order.paidAmount = effectiveAmount;
    order.paymentUpdatedAt = nowIso;
    order.paymentUpdatedBy = updatedBy;
    if (cleanUsername !== undefined) {
      order.clientUsername = cleanUsername || undefined;
    }
    if (typeof note === 'string') {
      order.debtNote = note.trim() || undefined;
    }

    if (paymentStatus === 'debt') {
      order.isDebt = true;
      order.debtAmount = effectiveAmount;
      order.debtMarkedAt = order.debtMarkedAt || nowIso;
      order.debtSettled = false;
      order.debtSettledAt = undefined;
      await deleteBotCashTransactionFromFirestore(`tx_tg_${order.id}`);
    } else if (paymentStatus === 'pending') {
      order.isDebt = false;
      order.debtAmount = 0;
      order.debtSettled = false;
      order.debtSettledAt = undefined;
      await deleteBotCashTransactionFromFirestore(`tx_tg_${order.id}`);
    } else {
      // paid_cash or paid_card
      if (wasUnsettledDebt) {
        order.isDebt = true;
        order.debtSettled = true;
        order.debtSettledAt = nowIso;
      } else {
        order.isDebt = false;
        order.debtSettled = false;
      }
      if (effectiveAmount > 0 && order.status !== 'cancelled') {
        await saveBotCashTransactionToFirestore({
          id: `tx_tg_${order.id}`,
          idempotency_key: `TG_ORD_${order.id}`,
          type: wasUnsettledDebt ? 'debt_collection' : 'order_income',
          category: 'savdo',
          branch: order.branch || 'osiyo',
          amount: effectiveAmount,
          payment_method: paymentStatus === 'paid_card' ? 'card' : 'cash',
          reference_id: order.id,
          performed_by: updatedBy,
          description: `${paymentStatus === 'paid_card' ? 'Karta' : 'Naqt'} (${order.clientUsername ? '@' + order.clientUsername : order.orderNumber}): ${order.debtNote || order.orderNumber}`,
          timestamp: nowIso.replace('T', ' ').slice(0, 16),
        });
      }
    }

    await saveGroupOrderPaymentStatusToFirestore(order.id, {
      clientUsername: order.clientUsername,
      paymentStatus: order.paymentStatus,
      paidAmount: order.paidAmount,
      paymentUpdatedAt: order.paymentUpdatedAt,
      paymentUpdatedBy: order.paymentUpdatedBy,
      isDebt: order.isDebt,
      debtAmount: order.debtAmount,
      debtNote: order.debtNote,
      debtMarkedAt: order.debtMarkedAt,
      debtSettled: order.debtSettled,
      debtSettledAt: order.debtSettledAt,
    });
    await persistCurrentState();
  } else {
    // Allow direct Firestore update even if order exists only in Firestore (e.g. demo or archived day)
    const fallbackPatch: Record<string, any> = {
      paymentStatus,
      paymentUpdatedAt: nowIso,
      paymentUpdatedBy: updatedBy,
    };
    if (numericAmount !== undefined) fallbackPatch.paidAmount = numericAmount;
    if (cleanUsername !== undefined) fallbackPatch.clientUsername = cleanUsername;
    if (typeof note === 'string') fallbackPatch.debtNote = note.trim();
    if (paymentStatus === 'debt') {
      fallbackPatch.isDebt = true;
      if (numericAmount !== undefined) fallbackPatch.debtAmount = numericAmount;
      fallbackPatch.debtMarkedAt = nowIso;
      fallbackPatch.debtSettled = false;
      await deleteBotCashTransactionFromFirestore(`tx_tg_${orderId}`);
    } else if (paymentStatus === 'pending') {
      fallbackPatch.isDebt = false;
      fallbackPatch.debtSettled = false;
      await deleteBotCashTransactionFromFirestore(`tx_tg_${orderId}`);
    } else if (numericAmount && numericAmount > 0) {
      fallbackPatch.isDebt = false;
      await saveBotCashTransactionToFirestore({
        id: `tx_tg_${orderId}`,
        idempotency_key: `TG_ORD_${orderId}`,
        type: 'order_income',
        category: 'savdo',
        branch: 'osiyo',
        amount: numericAmount,
        payment_method: paymentStatus === 'paid_card' ? 'card' : 'cash',
        reference_id: orderId,
        performed_by: updatedBy,
        description: `${paymentStatus === 'paid_card' ? 'Karta' : 'Naqt'} (${cleanUsername ? '@' + cleanUsername : orderId})`,
        timestamp: nowIso.replace('T', ' ').slice(0, 16),
      });
    }
    await saveGroupOrderPaymentStatusToFirestore(orderId, fallbackPatch);
  }

  return res.json({
    success: true,
    order: order || null,
    group_orders: groupOrders,
  });
});

// 1.3.b Toggle Debt ("Qarzga oldi") from Mini App Qarzlar tab (Backwards-compatible)
app.post('/api/food-calculator/toggle-debt', async (req, res) => {
  const { orderId, isDebt, debtNote } = req.body;
  const order = groupOrders.find((o) => o.id === orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Buyurtma topilmadi' });
  }

  const nextIsDebt = Boolean(isDebt);
  const nowIso = new Date().toISOString();
  order.isDebt = nextIsDebt;
  order.paymentStatus = nextIsDebt ? 'debt' : 'paid_cash';
  order.debtAmount = nextIsDebt ? (order.paidAmount || order.totalAmount) : 0;
  order.debtNote = typeof debtNote === 'string' && debtNote.trim() ? debtNote.trim() : order.debtNote;
  order.debtMarkedAt = nextIsDebt ? nowIso : undefined;
  order.debtSettled = false;
  order.debtSettledAt = undefined;
  order.paymentUpdatedAt = nowIso;

  if (nextIsDebt) {
    // Do not count unpaid credit as collected cash in P&L until Manager settles it
    await deleteBotCashTransactionFromFirestore(`tx_tg_${order.id}`);
  } else if (order.totalAmount > 0 && order.status !== 'cancelled') {
    const amt = order.paidAmount || order.totalAmount;
    await saveBotCashTransactionToFirestore({
      id: `tx_tg_${order.id}`,
      idempotency_key: `TG_ORD_${order.id}`,
      type: 'order_income',
      category: 'savdo',
      branch: order.branch || 'osiyo',
      amount: amt,
      payment_method: 'cash',
      reference_id: order.id,
      performed_by: 'Mini App / Admin',
      description: `Telegram zakaz: ${order.orderNumber} (${order.totalQuantity} porsiya)`,
      timestamp: nowIso.replace('T', ' ').slice(0, 16),
    });
  }

  await saveGroupOrderPaymentStatusToFirestore(order.id, {
    paymentStatus: order.paymentStatus,
    isDebt: order.isDebt,
    debtAmount: order.debtAmount,
    debtNote: order.debtNote,
    debtMarkedAt: order.debtMarkedAt,
    debtSettled: false,
    debtSettledAt: undefined,
    paymentUpdatedAt: order.paymentUpdatedAt,
  });
  await persistCurrentState();

  return res.json({
    success: true,
    order,
    group_orders: groupOrders,
  });
});

// 1.4 Settle Debt from Manager Dashboard FinanceView
app.post('/api/food-calculator/settle-group-debt', async (req, res) => {
  const { orderId, settledBy = 'Menejer', paymentMethod = 'cash' } = req.body;
  const nowIso = new Date().toISOString();
  const order = groupOrders.find((o) => o.id === orderId);
  const nextPayStatus: OrderPaymentStatus = paymentMethod === 'card' ? 'paid_card' : 'paid_cash';

  if (order) {
    order.debtSettled = true;
    order.debtSettledAt = nowIso;
    order.paymentStatus = nextPayStatus;
    order.paymentUpdatedAt = nowIso;
    order.paymentUpdatedBy = settledBy;
    const paidAmount = order.debtAmount || order.paidAmount || order.totalAmount || 0;
    order.paidAmount = paidAmount;
    if (paidAmount > 0) {
      await saveBotCashTransactionToFirestore({
        id: `tx_tg_${order.id}`,
        idempotency_key: `TG_DEBT_SETTLE_${order.id}`,
        type: 'debt_collection',
        category: 'savdo',
        branch: order.branch || 'osiyo',
        amount: paidAmount,
        payment_method: paymentMethod === 'card' ? 'card' : 'cash',
        reference_id: order.id,
        performed_by: settledBy,
        description: `Qarz yopildi (Telegram): ${order.debtNote || order.orderNumber}`,
        timestamp: nowIso.replace('T', ' ').slice(0, 16),
      });
    }
    await persistCurrentState();
  }

  await saveGroupOrderPaymentStatusToFirestore(orderId, {
    paymentStatus: nextPayStatus,
    debtSettled: true,
    debtSettledAt: nowIso,
    paymentUpdatedAt: nowIso,
    paymentUpdatedBy: settledBy,
  });

  return res.json({
    success: true,
    order: order || null,
    group_orders: groupOrders,
  });
});

// 2. To'g'ridan-to'g'ri sotuv (Osiyo Catering) va avtomatik Peresipka
app.post('/api/food-calculator/sell', async (req, res) => {
  try {
    const { foodId, containerType, quantity = 1 } = req.body || {};
    const safeQty = Math.floor(Number(quantity));
    if (!foodId || !Number.isFinite(safeQty) || safeQty <= 0) {
      return res.status(400).json({ success: false, error: 'Miqdor musbat butun son bo‘lishi kerak' });
    }
    const food = foodItems.find((f) => f.id === foodId);
    if (!food) return res.status(404).json({ success: false, error: 'Taom topilmadi' });

    if (containerType === 'single') {
      const bitaliBal = calculateBitaliRemainingBalance(food);
      if (bitaliBal < safeQty) {
        const deficit = safeQty - bitaliBal;
        if (!food.is_bitali_only && food.set_planned_count > 0) {
          const setBal = calculateSetRemainingBalance(food);
          if (setBal >= deficit) {
            executePeresipka(food, deficit);
          } else {
            return res.status(400).json({ success: false, error: 'Yetarli Set qoldig‘i mavjud emas' });
          }
        } else {
          return res.status(400).json({ success: false, error: 'Faqat bitali taomda qoldiq yetmaydi' });
        }
      }
      food.single_sold_count = (food.single_sold_count || 0) + safeQty;
    } else {
      const setBal = calculateSetRemainingBalance(food);
      if (setBal < safeQty) {
        return res.status(400).json({ success: false, error: 'Yetarli Setli taom mavjud emas' });
      }
      food.set_sold_count = (food.set_sold_count || 0) + safeQty;
    }

    const unitPrice = containerType === 'set' ? (food.unit_price_set || 55000) : (food.unit_price_single || 45000);
    await saveBotCashTransactionToFirestore({
      id: `tx_miniapp_${Date.now()}`,
      idempotency_key: `MINIAPP_SELL_${food.id}_${Date.now()}`,
      type: 'order_income',
      category: 'savdo',
      branch: 'osiyo',
      amount: safeQty * unitPrice,
      payment_method: 'cash',
      performed_by: 'Food Calculator Mini App',
      description: `Mini App sotuv: ${food.food_name} (${safeQty} ta ${containerType === 'set' ? 'Setli' : 'Bittali'})`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
    });

    await persistCurrentState();
    return res.json({ success: true, foods: foodItems });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Sotuvda server xatosi' });
  }
});

// 3. Qo'lda Peresipka (Setli idishni Bittali idishga o'tkazish)
app.post('/api/food-calculator/peresipka', async (req, res) => {
  try {
    const { foodId, count, quantity } = req.body || {};
    const numToConvert = Math.floor(Number(count ?? quantity ?? 0));
    if (!numToConvert || numToConvert <= 0) {
      return res.status(400).json({ success: false, error: 'O‘tkazish miqdori musbat son bo‘lishi kerak' });
    }

    const food = foodItems.find((f) => f.id === foodId);
    if (!food) return res.status(404).json({ success: false, error: 'Taom topilmadi' });

    const result = executePeresipka(food, numToConvert);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }

    await persistCurrentState();
    return res.json({ success: true, converted: result.converted, foods: foodItems });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Peresipka xatosi' });
  }
});

// 4. Filiallarga jo'natish va qaytarish
app.post('/api/food-calculator/dispatch', async (req, res) => {
  try {
    const { foodId, branch, quantity } = req.body || {};
    const safeQty = Math.floor(Number(quantity));
    if (!foodId || !branch || !Number.isFinite(safeQty) || safeQty === 0) {
      return res.status(400).json({ success: false, message: 'Taom, filial va miqdor to‘g‘ri kiritilishi shart' });
    }
    const food = foodItems.find((f) => f.id === foodId);
    if (!food) return res.status(404).json({ success: false, error: 'Taom topilmadi' });

    const transferResult = processBranchTransfer(food, branch, safeQty);
    if (!transferResult.success) {
      return res.status(400).json({ success: false, message: transferResult.message });
    }

    const record: BranchDispatchRecord = {
      id: `tx_${Date.now()}`,
      branch,
      foodId: food.id,
      foodName: food.food_name,
      quantity: safeQty,
      time: new Date().toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' }),
    };
    branchTransfers.unshift(record);
    await persistCurrentState();

    return res.json({
      success: true,
      message: transferResult.message,
      foods: foodItems,
      branch_transfers: branchTransfers,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err?.message || 'Filialga yuborish xatosi' });
  }
});

// 5. Admin kunlik rejasi va ortiqcha pishgan taom sonlarini tahrirlash
app.post('/api/food-calculator/update-plan', async (req, res) => {
  try {
    const { foodId, set_planned_count, single_planned_count, set_excess_count, single_excess_count } = req.body || {};
    const food = foodItems.find((f) => f.id === foodId);
    if (!food) return res.status(404).json({ success: false, error: 'Taom topilmadi' });

    if (typeof set_planned_count === 'number' && Number.isFinite(set_planned_count)) {
      food.set_planned_count = Math.max(0, set_planned_count);
    }
    if (typeof single_planned_count === 'number' && Number.isFinite(single_planned_count)) {
      food.single_planned_count = Math.max(0, single_planned_count);
    }
    if (typeof set_excess_count === 'number' && Number.isFinite(set_excess_count)) {
      food.set_excess_count = Math.max(0, set_excess_count);
    }
    if (typeof single_excess_count === 'number' && Number.isFinite(single_excess_count)) {
      food.single_excess_count = Math.max(0, single_excess_count);
    }

    await persistCurrentState();
    return res.json({ success: true, foods: foodItems });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Reja yangilash xatosi' });
  }
});

// 6. Sanagich (Counter) orqali chiqim hisobini yuritish
app.post('/api/food-calculator/count', async (req, res) => {
  try {
    const { foodId, dishType, countDelta, note } = req.body || {};
    const delta = Number(countDelta);
    if (!foodId || !Number.isFinite(delta) || delta === 0) {
      return res.status(400).json({ success: false, error: 'Sanagich qiymati noto‘g‘ri' });
    }
    const food = foodItems.find((f) => f.id === foodId);
    if (!food) return res.status(404).json({ success: false, error: 'Taom topilmadi' });

    if (!counterOutput[foodId]) {
      counterOutput[foodId] = {
        foodId,
        foodName: food.food_name,
        set_counted: 0,
        single_counted: 0,
        total_counted: 0,
      };
    }

    const output = counterOutput[foodId];
    if (dishType === 'set') {
      output.set_counted = Math.max(0, output.set_counted + delta);
    } else {
      output.single_counted = Math.max(0, output.single_counted + delta);
    }
    output.total_counted = output.set_counted + output.single_counted;

    const log: CounterLog = {
      id: `clog_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      foodId,
      foodName: food.food_name,
      dishType,
      count: delta,
      time: new Date().toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' }),
      note,
    };
    counterLogs.unshift(log);
    await persistCurrentState();

    return res.json({
      success: true,
      counter_output: counterOutput,
      counter_logs: counterLogs,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Sanagich xatosi' });
  }
});

// 6. Edit or delete count log
app.post('/api/food-calculator/edit-count-log', (req, res) => {
  const { logId, action } = req.body;
  const index = counterLogs.findIndex((l) => l.id === logId);
  if (index === -1) return res.status(404).json({ success: false, error: 'Log topilmadi' });

  const log = counterLogs[index];
  if (action === 'delete') {
    if (counterOutput[log.foodId]) {
      const output = counterOutput[log.foodId];
      if (log.dishType === 'set') {
        output.set_counted = Math.max(0, output.set_counted - log.count);
      } else {
        output.single_counted = Math.max(0, output.single_counted - log.count);
      }
      output.total_counted = output.set_counted + output.single_counted;
    }
    counterLogs.splice(index, 1);
    persistCurrentState();
  }

  return res.json({
    success: true,
    counter_output: counterOutput,
    counter_logs: counterLogs,
  });
});

// 7. Reset Food Calculator / Clear ALL Demo Data (Memory + Firestore)
app.post(['/api/food-calculator/reset', '/api/food-calculator/clear-demo-data', '/api/food-calculator/wipe-firestore'], async (_req, res) => {
  await hydrationPromise;
  const wipeResult = await resetAllErpDataAndFirestore();
  return res.json({
    success: true,
    deletedFirestoreDocs: wipeResult.deletedCount,
    message: 'Barcha demo ma’lumotlar Firebase’dan va serverdan to‘liq tozalandi (0 ga tushirildi).',
    foods: foodItems,
    group_orders: groupOrders,
    counter_output: counterOutput,
    counter_logs: counterLogs,
    branch_transfers: branchTransfers,
  });
});

// Live BOM & Production Plan endpoints (calculated dynamically from live foodItems, 0 demo)
app.get('/api/production-plan/current', (_req, res) => {
  const todayKey = getTashkentDateKey();
  const totalPlanned = foodItems.reduce((s, f) => s + calculateTotalCooked(f), 0);
  const totalSold = foodItems.reduce((s, f) => s + calculateDispatchedOrSold(f), 0);
  return res.json({
    success: true,
    plan: {
      ...currentPlan,
      id: todayKey,
      date: todayKey,
      total_planned: totalPlanned,
      total_sold: totalSold,
      total_remaining: Math.max(0, totalPlanned - totalSold),
    },
  });
});

app.get('/api/production-plan/bom-report', (_req, res) => {
  const todayKey = getTashkentDateKey();
  const totalPlanned = foodItems.reduce((s, f) => s + calculateTotalCooked(f), 0);
  const totalSold = foodItems.reduce((s, f) => s + calculateDispatchedOrSold(f), 0);
  const totalRevenue = foodItems.reduce((s, f) => {
    const branchSingleSold =
      (f.ishonch_given_count || 0) + (f.mahalla_given_count || 0) + (f.lavka_given_count || 0);
    return (
      s +
      (f.set_sold_count || 0) * (f.unit_price_set || 0) +
      ((f.single_sold_count || 0) + branchSingleSold) * (f.unit_price_single || 0)
    );
  }, 0);

  // Aggregate BOM ingredients from DISH_BOM_MAP based on live sold items
  const ingMap: Record<string, { id: string; name: string; unit: string; grossPerPortion: number; totalUsed: number }> = {};
  for (const food of foodItems) {
    const soldQty = calculateDispatchedOrSold(food);
    if (soldQty <= 0) continue;
    const bomEntry =
      DISH_BOM_MAP[food.food_name] ||
      Object.entries(DISH_BOM_MAP).find(([key]) => food.food_name.toLowerCase().includes(key.toLowerCase()))?.[1];
    if (!bomEntry) continue;
    for (const ing of bomEntry.ingredients) {
      if (!ingMap[ing.id]) {
        ingMap[ing.id] = {
          id: ing.id,
          name: ing.name,
          unit: ing.unit,
          grossPerPortion: ing.gross_qty,
          totalUsed: 0,
        };
      }
      ingMap[ing.id].totalUsed = Math.round((ingMap[ing.id].totalUsed + ing.gross_qty * soldQty) * 100) / 100;
    }
  }

  const invLookup = new Map<string, InventoryItem>(currentInventoryItems.map((i) => [i.id, i]));
  let totalFoodCost = 0;

  const ingredients = Object.values(ingMap).map((ing) => {
    const invItem = invLookup.get(ing.id);
    const unitCost = invItem?.avg_purchase_price || 0;
    const totalCost = Math.round(ing.totalUsed * unitCost);
    totalFoodCost += totalCost;
    const stockBefore = invItem ? Math.round((invItem.current_stock + ing.totalUsed) * 10) / 10 : 0;
    const stockAfter = invItem ? Math.round(invItem.current_stock * 10) / 10 : 0;
    const minAlert = invItem?.min_stock_alert || 0;
    const status: 'safe' | 'low' | 'critical' =
      invItem && stockAfter <= minAlert * 0.6 ? 'critical' : invItem && stockAfter <= minAlert ? 'low' : 'safe';

    return {
      ingredient_id: ing.id,
      ingredient_name: ing.name,
      unit: ing.unit,
      gross_per_portion: ing.grossPerPortion,
      total_used: ing.totalUsed,
      unit_cost: unitCost,
      total_cost: totalCost,
      stock_before: stockBefore,
      stock_after: stockAfter,
      status,
    };
  });

  // Packaging usage calculation (Setli lanchboks + Bittali boks + Sho'rva kosa)
  const setPlannedBoxes = foodItems.reduce((s, f) => s + (f.set_planned_count || 0), 0);
  const setUsedBoxes = foodItems.reduce((s, f) => s + (f.set_sold_count || 0), 0);
  const singlePlannedBoxes = foodItems.filter((f) => f.id !== 'food_shurva').reduce((s, f) => s + (f.single_planned_count || 0), 0);
  const singleUsedBoxes = foodItems
    .filter((f) => f.id !== 'food_shurva')
    .reduce((s, f) => s + (f.single_sold_count || 0) + (f.ishonch_given_count || 0) + (f.mahalla_given_count || 0) + (f.lavka_given_count || 0), 0);
  const shurvaFood = foodItems.find((f) => f.id === 'food_shurva');
  const soupPlannedBoxes = shurvaFood ? (shurvaFood.single_planned_count || 0) : 0;
  const soupUsedBoxes = shurvaFood ? (shurvaFood.single_sold_count || 0) : 0;

  const setPackInv = invLookup.get('inv_pack_set');
  const singlePackInv = invLookup.get('inv_pack_single');
  const soupPackInv = invLookup.get('inv_pack_soup');

  const packagings = [
    {
      package_type: 'setli' as const,
      title: 'Setli 5-bo‘limli lanchboks (Osiyo)',
      planned: setPlannedBoxes,
      used: setUsedBoxes,
      remaining_boxes: Math.max(0, setPlannedBoxes - setUsedBoxes),
      unit_cost: setPackInv?.avg_purchase_price || 2200,
      total_cost: setUsedBoxes * (setPackInv?.avg_purchase_price || 2200),
      stock_before: (setPackInv?.current_stock || 0) + setUsedBoxes,
      stock_after: setPackInv?.current_stock || 0,
    },
    {
      package_type: 'bittali' as const,
      title: 'Bittali termo eko-boks (Osiyo + Ishonchli)',
      planned: singlePlannedBoxes,
      used: singleUsedBoxes,
      remaining_boxes: Math.max(0, singlePlannedBoxes - singleUsedBoxes),
      unit_cost: singlePackInv?.avg_purchase_price || 1100,
      total_cost: singleUsedBoxes * (singlePackInv?.avg_purchase_price || 1100),
      stock_before: (singlePackInv?.current_stock || 0) + singleUsedBoxes,
      stock_after: singlePackInv?.current_stock || 0,
    },
    {
      package_type: 'suyuq' as const,
      title: 'Suyuq sho‘rva kosasi (Faqat Osiyo)',
      planned: soupPlannedBoxes,
      used: soupUsedBoxes,
      remaining_boxes: Math.max(0, soupPlannedBoxes - soupUsedBoxes),
      unit_cost: soupPackInv?.avg_purchase_price || 950,
      total_cost: soupUsedBoxes * (soupPackInv?.avg_purchase_price || 950),
      stock_before: (soupPackInv?.current_stock || 0) + soupUsedBoxes,
      stock_after: soupPackInv?.current_stock || 0,
    },
  ].filter((p) => p.planned > 0 || p.used > 0);

  const totalPackagingCost = packagings.reduce((s, p) => s + p.total_cost, 0);
  const grossProfit = Math.max(0, totalRevenue - totalFoodCost - totalPackagingCost);
  const marginPercent = totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 100) : 0;

  const restockRecommendations = currentInventoryItems
    .filter((i) => i.current_stock <= i.min_stock_alert)
    .map((i) => ({
      item_name: i.name,
      suggested_qty: Math.max(1, Math.ceil((i.min_stock_alert * 1.4 - i.current_stock) * 10) / 10),
      unit: i.unit,
      urgency: (i.current_stock <= i.min_stock_alert * 0.65 ? 'high' : 'medium') as 'high' | 'medium',
      reason: `Ombor qoldig‘i (${i.current_stock} ${i.unit}) minimal chegaradan (${i.min_stock_alert} ${i.unit}) pastda`,
    }));

  const aiManagerInsights: string[] = [];
  if (totalSold > 0) {
    aiManagerInsights.push(`Bugun jami ${totalSold} porsiya taom sotildi va tarqatildi; yalpi marja ${marginPercent}% ni tashkil etmoqda.`);
  }
  if (restockRecommendations.length > 0) {
    aiManagerInsights.push(`${restockRecommendations.length} ta xomashyo/idish zaxirasi xavfli chegarada — xarid rejasi tuzish tavsiya etiladi.`);
  }
  const totalPeresipkaNow = foodItems.reduce((s, f) => s + (f.replate_needed || 0) + (f.replate_to_set || 0), 0);
  if (totalPeresipkaNow > 0) {
    aiManagerInsights.push(`Oshxonada ${totalPeresipkaNow} dona Setli ⇄ Bittali peresipka bajarilmoqda.`);
  }

  return res.json({
    success: true,
    plan: {
      ...currentPlan,
      id: todayKey,
      date: todayKey,
      total_planned: totalPlanned,
      total_sold: totalSold,
      total_remaining: Math.max(0, totalPlanned - totalSold),
      total_revenue: totalRevenue,
      total_cost: totalFoodCost + totalPackagingCost,
      packaging_summary: {
        bittali_planned: singlePlannedBoxes,
        bittali_sold: singleUsedBoxes,
        bittali_remaining: Math.max(0, singlePlannedBoxes - singleUsedBoxes),
        setli_planned: setPlannedBoxes,
        setli_sold: setUsedBoxes,
        setli_remaining: Math.max(0, setPlannedBoxes - setUsedBoxes),
        suyuq_planned: soupPlannedBoxes,
        suyuq_sold: soupUsedBoxes,
        suyuq_remaining: Math.max(0, soupPlannedBoxes - soupUsedBoxes),
        total_boxes_planned: singlePlannedBoxes + setPlannedBoxes + soupPlannedBoxes,
        total_boxes_used: singleUsedBoxes + setUsedBoxes + soupUsedBoxes,
        total_boxes_remaining: Math.max(
          0,
          singlePlannedBoxes + setPlannedBoxes + soupPlannedBoxes - (singleUsedBoxes + setUsedBoxes + soupUsedBoxes)
        ),
      },
    },
    report: {
      total_revenue: totalRevenue,
      total_food_cost: totalFoodCost,
      total_packaging_cost: totalPackagingCost,
      gross_profit: grossProfit,
      profit_margin_percent: marginPercent,
      is_written_off: isPlanWrittenOff,
      written_off_at: planWrittenOffAt,
      ingredients,
      packagings,
      ai_manager_insights: aiManagerInsights,
      restock_recommendations: restockRecommendations,
    },
  });
});

app.post('/api/production-plan/write-off-stock', (_req, res) => {
  isPlanWrittenOff = true;
  planWrittenOffAt = new Date().toISOString();
  return res.json({
    success: true,
    updatedInventory: currentInventoryItems,
  });
});

// Demo seeding disabled in production
app.post('/api/demo/seed', (_req, res) => {
  return res.status(410).json({
    success: false,
    error: 'Demo ma’lumotlarni yuklash production rejimida o‘chirilgan.',
  });
});

// 24/7 Cloud serverlar (Render, Railway, UptimeRobot) uchun sog'liq tekshiruvi
app.get('/api/health', (_req, res) => {
  return res.json({
    ok: true,
    service: 'osiyo-catering-erp',
    uptimeSec: Math.round(process.uptime()),
    pollingActive: isPollingActive,
    geminiConfigured: Boolean(ai),
    botConfigured: HAS_BOT_TOKEN,
    foodsCount: foodItems.length,
    groupOrdersCount: groupOrders.length,
    tashkentClock: getTashkentClockParts(),
  });
});

// Flutter & Web mijozlar uchun tabiiy tildagi buyurtma xabarini Gemini AI + lokal parser orqali tahlil qilish
app.post('/api/gemini/parse-message', async (req, res) => {
  const body = req.body || {};
  const messageText = typeof body.message === 'string' ? body.message : body.messageText;
  if (!messageText || typeof messageText !== 'string') {
    return res.status(400).json({ success: false, error: 'message matni yuborilmadi' });
  }

  // Avval lokal o'zbekcha parser bilan asosiy maydonlarni ajratamiz (API kalitsiz ham ishlaydi!)
  const localDraft = parseClientMessageToDraft(messageText);
  const todayStr = getTashkentDateKey();

  const buildUnifiedPayload = (source: 'gemini' | 'local_fallback', vals: {
    clientName: string;
    phone: string;
    eventDate: string;
    eventTime: string;
    portions: number;
    detectedDishes: string[];
    deliveryAddress: string;
  }) => ({
    success: true,
    source,
    data: vals,
    client_name: vals.clientName,
    phone: vals.phone,
    event_date: vals.eventDate,
    event_time: vals.eventTime,
    portions: vals.portions,
    dish_name: vals.detectedDishes[0] || 'Toshkentcha Osh',
    address: vals.deliveryAddress,
  });

  if (!ai) {
    return res.json(
      buildUnifiedPayload('local_fallback', {
        clientName: localDraft.clientName || 'Telegram Mijoz',
        phone: localDraft.phone || '',
        eventDate: localDraft.deliveryDate || todayStr,
        eventTime: '13:00',
        portions: localDraft.portions || 1,
        detectedDishes: localDraft.detectedDishes.length > 0 ? localDraft.detectedDishes : ['Toshkentcha Osh'],
        deliveryAddress: 'Kelishilgan manzil',
      })
    );
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Quyidagi O'zbek tilidagi catering buyurtma xabarini JSON formatida ajratib bering:\n"${messageText}"\n\nFaqat JSON qaytaring: {"client_name": string, "phone": string, "event_date": "YYYY-MM-DD", "event_time": "HH:MM", "portions": number, "dish_name": string, "address": string}`,
      config: { responseMimeType: 'application/json' },
    });
    const parsed = JSON.parse((response.text || '{}').trim());
    const dishName = parsed.dish_name || localDraft.detectedDishes[0] || 'Toshkentcha Osh';
    return res.json(
      buildUnifiedPayload('gemini', {
        clientName: parsed.client_name || localDraft.clientName || 'Telegram Mijoz',
        phone: parsed.phone || localDraft.phone || '',
        eventDate: parsed.event_date || localDraft.deliveryDate || todayStr,
        eventTime: parsed.event_time || '13:00',
        portions: Number(parsed.portions) > 0 ? Number(parsed.portions) : localDraft.portions || 1,
        detectedDishes: [dishName],
        deliveryAddress: parsed.address || 'Kelishilgan manzil',
      })
    );
  } catch {
    return res.json(
      buildUnifiedPayload('local_fallback', {
        clientName: localDraft.clientName || 'Telegram Mijoz',
        phone: localDraft.phone || '',
        eventDate: localDraft.deliveryDate || todayStr,
        eventTime: '13:00',
        portions: localDraft.portions || 1,
        detectedDishes: localDraft.detectedDishes.length > 0 ? localDraft.detectedDishes : ['Toshkentcha Osh'],
        deliveryAddress: 'Kelishilgan manzil',
      })
    );
  }
});

// Telegram Mini App foydalanuvchisini tekshirish
app.post('/api/food-calculator/verify-tg-user', async (req, res) => {
  await hydrationPromise;
  const { telegramId, username } = req.body || {};
  const allowed = isTelegramUserAuthorized(telegramAccessConfig, { id: telegramId, username });
  return res.json({
    success: true,
    allowed,
    restrictAccess: telegramAccessConfig.restrictAccess,
    ownerIds: telegramAccessConfig.ownerIds,
    allowedCount: telegramAccessConfig.users.length,
  });
});

// Bot holati
app.get('/api/telegram/status', async (_req, res) => {
  if (!HAS_BOT_TOKEN) {
    return res.json({
      success: true,
      bot: null,
      botTokenConfigured: false,
      pollingActive: false,
      pausedReason: IS_AI_STUDIO_SANDBOX
        ? 'AI Studio muhitida Telegram polling to‘xtatilgan (Render.com asosiy server sifatida ishlaydi).'
        : 'TELEGRAM_BOT_TOKEN kiritilmagan.',
      appUrl: dynamicPublicAppUrl,
      miniAppUrl: `${dynamicPublicAppUrl}/miniapp`,
      restrictAccess: telegramAccessConfig.restrictAccess,
      allowedUsersCount: telegramAccessConfig.users.length,
    });
  }
  try {
    const tgRes = await fetch(`${TELEGRAM_API_BASE}/getMe`, { signal: AbortSignal.timeout(8000) });
    const data = await tgRes.json();
    return res.json({
      success: true,
      bot: data.result,
      botTokenConfigured: true,
      pollingActive: isPollingActive,
      appUrl: dynamicPublicAppUrl,
      miniAppUrl: `${dynamicPublicAppUrl}/miniapp`,
      restrictAccess: telegramAccessConfig.restrictAccess,
      allowedUsersCount: telegramAccessConfig.users.length,
    });
  } catch (err: any) {
    return res.json({
      success: false,
      error: err.message,
      botTokenConfigured: HAS_BOT_TOKEN,
      pollingActive: isPollingActive,
    });
  }
});

// Chat simulyator sinovi
app.post('/api/telegram/chat', async (req, res) => {
  await hydrationPromise;
  await ensureCurrentTashkentDayLoaded();
  const { senderName = 'Admin', messageText, isGroup = false, chatId, chatTitle = '' } = req.body || {};
  if (!messageText) return res.status(400).json({ error: 'messageText kiritilmadi' });

  const result = await processAdminConversationalMessage(
    senderName,
    messageText,
    Boolean(isGroup),
    chatId,
    chatTitle
  );
  return res.json({
    success: true,
    replyText: result.replyText,
    reactionEmoji: result.reactionEmoji || null,
    keyboard: result.keyboardMarkup,
    foods: foodItems,
  });
});

// Qo'lda yoki cron orqali proaktiv AI eslatmalarini ishga tushirish
app.post('/api/food-calculator/run-ai-reminders', async (_req, res) => {
  const sent = await runProactiveAiReminders();
  return res.json({ success: true, sentCount: sent.length, reminders: sent });
});

// ============================================================================
// 4. REAL TELEGRAM BOT LONG-POLLING ENGINE (24/7 IDEMPOTENT & TIMEOUT HIMOYALI)
// ============================================================================
let isPollingActive = SHOULD_RUN_TELEGRAM_POLLING;
let isPollInFlight = false;
let webhookCleared = false;
let consecutive409Count = 0;
let pollTimer: ReturnType<typeof setTimeout> | null = null;
let reminderInterval: ReturnType<typeof setInterval> | null = null;
const STALE_GROUP_MESSAGE_MAX_AGE_SECONDS = 180; // Server uyg'onganda 3 daqiqadan eski guruh xabarlariga takror javob bermaydi

function markMessageKeyProcessed(key: string) {
  if (!key || processedMessageKeySet.has(key)) return;
  processedMessageKeySet.add(key);
  processedMessageKeys.push(key);
  if (processedMessageKeys.length > 400) {
    const removed = processedMessageKeys.shift();
    if (removed) processedMessageKeySet.delete(removed);
  }
}

// Har 1 daqiqada rollar bo'yicha unutilgan vazifalarni tekshirib, kuniga 1 marta Telegram orqali eslatadi
async function runProactiveAiReminders() {
  try {
    await hydrationPromise;
    if (!isPollingActive || !HAS_BOT_TOKEN) return [];

    const clock = getTashkentClockParts();
    const [latestInventory, usageReports] = await Promise.all([
      loadInventoryItemsFromFirestore(),
      loadKitchenUsageReportsFromFirestore(),
    ]);
    if (Array.isArray(latestInventory)) {
      currentInventoryItems = latestInventory;
    }

    const dueReminders = evaluateScheduledTelegramReminders({
      tashkentDateKey: clock.dateKey,
      tashkentHour: clock.hour,
      tashkentMinute: clock.minute,
      lastKollektivMenu,
      foodItems,
      groupOrders,
      inventory: currentInventoryItems,
      usageReports,
      alreadySentKeys: aiReminderSentKeys,
    });

    if (dueReminders.length === 0) return [];

    // Eslatmalarni egalariga (ownerIds) yoki ruxsat berilgan xodim chatlariga yuboramiz
    const recipientChatIds = Array.from(
      new Set([
        ...(telegramAccessConfig.ownerIds || []),
        ...telegramAccessConfig.users.filter((u) => Boolean(u.telegramId)).map((u) => String(u.telegramId)),
      ])
    );

    if (recipientChatIds.length === 0) {
      return [];
    }

    for (const rem of dueReminders) {
      for (const targetChatId of recipientChatIds) {
        await sendTelegramMessage(targetChatId, rem.messageHtml);
      }
      aiReminderSentKeys.add(rem.dedupKey);
    }

    await saveReminderSentKeysToFirestore(Array.from(aiReminderSentKeys));
    return dueReminders;
  } catch (err: any) {
    console.warn('⚠️ [AI Eslatma] Tekshiruvda ogohlantirish:', err?.message);
    return [];
  }
}

async function pollTelegramUpdates() {
  if (!isPollingActive || !HAS_BOT_TOKEN) return;
  if (isPollInFlight) return;
  isPollInFlight = true;
  let nextPollDelayMs = 1500;

  try {
    // Polling boshlashdan oldin Firestore kursorini (pollingLastUpdateId) kutamiz
    await hydrationPromise;

    if (!webhookCleared) {
      try {
        const delRes = await fetch(`${TELEGRAM_API_BASE}/deleteWebhook?drop_pending_updates=false`, {
          signal: AbortSignal.timeout(8000),
        });
        const delData = await delRes.json();
        console.log('Telegram webhook status:', delData.description || 'checked');
        webhookCleared = true;
      } catch (e: any) {
        console.warn('Webhook cleanup check:', e.message);
      }
    }

    const res = await fetch(`${TELEGRAM_API_BASE}/getUpdates?offset=${pollingLastUpdateId + 1}&timeout=3`, {
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      consecutive409Count = 0;
      const data = await res.json();
      if (data.ok && Array.isArray(data.result) && data.result.length > 0) {
        let batchProcessedCount = 0;

        for (const update of data.result) {
          if (update.update_id <= pollingLastUpdateId) {
            continue;
          }
          pollingLastUpdateId = Math.max(pollingLastUpdateId, update.update_id);
          batchProcessedCount++;

          const updKey = `upd:${update.update_id}`;
          if (processedMessageKeySet.has(updKey)) {
            continue;
          }
          markMessageKeyProcessed(updKey);

          // Handle Bot Added to Group (Auto-detect & greet)
          if (update.my_chat_member) {
            const mcm = update.my_chat_member;
            const newStatus = mcm.new_chat_member?.status;
            const mChat = mcm.chat;
            const mcmAge = mcm.date ? Math.floor(Date.now() / 1000) - mcm.date : 0;
            if (
              mChat &&
              (mChat.type === 'group' || mChat.type === 'supergroup') &&
              (newStatus === 'member' || newStatus === 'administrator') &&
              mcmAge <= STALE_GROUP_MESSAGE_MAX_AGE_SECONDS
            ) {
              const mChatIdStr = String(mChat.id);
              const mTitle = mChat.title || '';
              const tLow = mTitle.toLowerCase();
              if (!chatBranchMap[mChatIdStr]) {
                chatBranchMap[mChatIdStr] = (tLow.includes('ishonch') || tLow.includes('ишонч')) ? 'ishonch' : 'osiyo';
                await saveBranchChatMapToFirestore(chatBranchMap);
              }
              const assigned = chatBranchMap[mChatIdStr];
              await sendTelegramMessage(
                mChat.id,
                `👋 Assalomu alaykum! Bot guruhga muvaffaqiyatli qo‘shildi.\n` +
                  `• <b>Guruh:</b> ${mTitle}\n` +
                  `• <b>Bog‘langan filial:</b> <b>${assigned === 'ishonch' ? '🏢 Ishonchli Taom (Faqat Bittali)' : '👑 Osiyo Catering (Bosh oshxona)'}</b>\n\n` +
                  `Tekshirish uchun <code>/id</code>, o‘zgartirish uchun <code>/filial ishonch</code> yoki <code>/filial osiyo</code> yozing.`,
                getFoodCalculatorKeyboardMarkup(true)
              );
            }
          }

          // Handle Telegram Inline Buttons (Branch-Scoped!)
          if (update.callback_query) {
            const cb = update.callback_query;
            const cbKey = `cb:${cb.id}`;
            if (processedMessageKeySet.has(cbKey)) continue;
            markMessageKeyProcessed(cbKey);

            const cbChatId = cb.message?.chat?.id;
            const cbMessageId = cb.message?.message_id;
            const cbChatType = cb.message?.chat?.type;
            const cbIsGroup = cbChatType === 'group' || cbChatType === 'supergroup';
            const cbChatTitle = cb.message?.chat?.title || '';
            const cbData: string = cb.data || '';
            const cbFromId = cb.from?.id !== undefined ? String(cb.from.id) : '';
            const cbFromUsername = cb.from?.username;

            const isCbAuthorized =
              cbIsGroup ||
              isTelegramUserAuthorized(telegramAccessConfig, { id: cbFromId, username: cbFromUsername });

            await fetch(`${TELEGRAM_API_BASE}/answerCallbackQuery`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                callback_query_id: cb.id,
                text: isCbAuthorized ? undefined : 'Ruxsat berilmagan (/myid ni adminga yuboring)',
                show_alert: !isCbAuthorized,
              }),
            });

            if (cbChatId && isCbAuthorized) {
              const cbIdStr = String(cbChatId);
              if (!chatBranchMap[cbIdStr]) {
                const tLow = cbChatTitle.toLowerCase();
                if (tLow.includes('ishonch') || tLow.includes('ишонч')) {
                  chatBranchMap[cbIdStr] = 'ishonch';
                  await saveBranchChatMapToFirestore(chatBranchMap);
                }
              }
              const cbBranch: 'osiyo' | 'ishonch' = chatBranchMap[cbIdStr] || 'osiyo';
              const isCbIshonch = cbBranch === 'ishonch';

              if (cbData === 'fc_inchat_home') {
                const home = buildInChatHomePayload();
                await editOrSendTelegramMessage(cbChatId, cbMessageId, home.text, home.keyboard);
              } else if (cbData === 'fc_inchat_menu') {
                const soup = lastKollektivMenu?.soup_count ?? (foodItems.find((f) => f.id === 'food_shurva')?.single_planned_count || 0);
                const lines = foodItems
                  .map(
                    (f) =>
                      `• <b>${f.food_name}</b>: Set <b>${f.set_planned_count}</b> | Bit <b>${f.single_planned_count}</b> | Oshiqcha <b>+${(f.set_excess_count || 0) + (f.single_excess_count || 0)}</b>`
                  )
                  .join('\n');
                await editOrSendTelegramMessage(
                  cbChatId,
                  cbMessageId,
                  `📋 <b>KUNLIK MENYU VA SONLAR:</b>\n\n${lines || '<i>Menyu kiritilmagan</i>'}\n\n🍲 <b>Suyuq Sho‘rva:</b> <b>${soup} ta</b>`,
                  {
                    inline_keyboard: [
                      [{ text: '⚡ Qoldiq & Sotuvga o‘tish', callback_data: 'fc_inchat_qoldiq' }],
                      [{ text: '⬅️ Bosh menyu', callback_data: 'fc_inchat_home' }],
                    ],
                  }
                );
              } else if (cbData === 'fc_inchat_qoldiq') {
                const q = buildInChatQoldiqPayload();
                await editOrSendTelegramMessage(cbChatId, cbMessageId, q.text, q.keyboard);
              } else if (cbData.startsWith('fc_inc:')) {
                const [, fId, dType] = cbData.split(':');
                const targetFood = foodItems.find((f) => f.id === fId);
                if (targetFood) {
                  if (dType === 'set') targetFood.set_sold_count += 1;
                  else targetFood.single_sold_count += 1;
                  await persistCurrentState();
                }
                const q = buildInChatQoldiqPayload();
                await editOrSendTelegramMessage(cbChatId, cbMessageId, q.text, q.keyboard);
              } else if (cbData.startsWith('fc_prep:')) {
                const fId = cbData.slice('fc_prep:'.length);
                const targetFood = foodItems.find((f) => f.id === fId);
                if (targetFood) {
                  executePeresipka(targetFood, 1);
                  await persistCurrentState();
                }
                const q = buildInChatQoldiqPayload();
                await editOrSendTelegramMessage(cbChatId, cbMessageId, q.text, q.keyboard);
              } else if (cbData === 'fc_inchat_lavka') {
                const active = groupOrders.filter((o) => o.status !== 'cancelled');
                const lavkas = active.filter((o) => o.channel === 'lavka');
                const mahallas = active.filter((o) => o.channel === 'mahalla');
                const lText = lavkas.length > 0
                  ? lavkas.map((o) => `• 🏪 <b>${o.groupTitle || o.orderNumber}</b>: ${o.items.map((i) => `${i.foodName} ${i.quantity}`).join(', ')}`).join('\n')
                  : '<i>Lavka zakazi yo‘q</i>';
                const mText = mahallas.length > 0
                  ? mahallas.map((o) => `• 🏘️ <b>${o.orderNumber}</b>: ${o.items.map((i) => `${i.foodName} ${i.quantity}`).join(', ')}`).join('\n')
                  : '<i>Mahalla zakazi yo‘q</i>';

                await editOrSendTelegramMessage(
                  cbChatId,
                  cbMessageId,
                  `🏪 <b>LAVKA & MAHALLA (Bittali idish):</b>\n\n<b>Lavka guruhlari:</b>\n${lText}\n\n<b>Mahalla Catering:</b>\n${mText}`,
                  {
                    inline_keyboard: [
                      [{ text: '🔄 Yangilash', callback_data: 'fc_inchat_lavka' }],
                      [{ text: '⬅️ Bosh menyu', callback_data: 'fc_inchat_home' }],
                    ],
                  }
                );
              } else if (cbData === 'fc_inchat_debts' || cbData.startsWith('fc_debt:')) {
                if (cbData.startsWith('fc_debt:')) {
                  const ordId = cbData.slice('fc_debt:'.length);
                  const ord = groupOrders.find((o) => o.id === ordId);
                  if (ord) {
                    const nextDebt = !Boolean(ord.isDebt);
                    const nowIso = new Date().toISOString();
                    ord.isDebt = nextDebt;
                    ord.paymentStatus = nextDebt ? 'debt' : 'paid_cash';
                    ord.paidAmount = ord.paidAmount ?? ord.totalAmount;
                    ord.debtSettled = false;
                    ord.debtAmount = nextDebt ? (ord.paidAmount || ord.totalAmount) : 0;
                    ord.debtMarkedAt = nextDebt ? nowIso : undefined;
                    ord.paymentUpdatedAt = nowIso;
                    ord.paymentUpdatedBy = 'Admin (Bot)';
                    await saveGroupOrderPaymentStatusToFirestore(ord.id, {
                      paymentStatus: ord.paymentStatus,
                      paidAmount: ord.paidAmount,
                      isDebt: ord.isDebt,
                      debtAmount: ord.debtAmount,
                      debtSettled: false,
                      debtMarkedAt: ord.debtMarkedAt,
                      paymentUpdatedAt: ord.paymentUpdatedAt,
                      paymentUpdatedBy: ord.paymentUpdatedBy,
                    });
                    await persistCurrentState();
                  }
                }
                const active = groupOrders.filter((o) => o.status !== 'cancelled').slice(0, 8);
                const dLines = active.length > 0
                  ? active.map((o) => `• ${o.isDebt && !o.debtSettled ? '🔴 QARZ' : '🟢 Oddiy'} — <b>${o.orderNumber}</b> (${o.groupTitle || (o.branch === 'ishonch' ? 'Ishonchli' : 'Osiyo')}): ${o.totalQuantity} ta`).join('\n')
                  : '<i>Zakazlar mavjud emas</i>';
                const dButtons = active.slice(0, 5).map((o) => [
                  {
                    text: `${o.isDebt ? '✅ Qarzdan chiqarish' : '💳 Qarzga oldi'}: ${o.orderNumber}`,
                    callback_data: `fc_debt:${o.id}`,
                  },
                ]);
                dButtons.push([{ text: '⬅️ Bosh menyu', callback_data: 'fc_inchat_home' }]);
                await editOrSendTelegramMessage(
                  cbChatId,
                  cbMessageId,
                  `💳 <b>QARZDOR ZAKAZLARNI BELGILASH:</b>\n\n${dLines}`,
                  { inline_keyboard: dButtons }
                );
              } else if (cbData === 'fc_peresipka') {
                const lines = foodItems
                  .filter((f) => !f.is_bitali_only)
                  .map((f) => {
                    const sBal = calculateSetRemainingBalance(f);
                    const bBal = calculateBitaliRemainingBalance(f);
                    const pS2B = f.replate_needed || 0;
                    const pB2S = f.replate_to_set || 0;
                    const prepTag = [
                      pS2B > 0 ? `Set➔Bit: <b>${pS2B}</b>` : '',
                      pB2S > 0 ? `Bit➔Set: <b>${pB2S}</b>` : '',
                    ].filter(Boolean).join(', ');
                    const shortage =
                      sBal < 0 || bBal < 0
                        ? ` ⚠️ <b>Yetmayapti: ${Math.abs(Math.min(0, sBal) + Math.min(0, bBal))}</b>`
                        : '';
                    return `• <b>${f.food_name}</b>: Set: <b>${sBal}</b> | Bitali: <b>${bBal}</b>${prepTag ? ` | ${prepTag}` : ''}${shortage}`;
                  })
                  .join('\n');

                const bitaliOnlyShortages = foodItems
                  .filter((f) => f.is_bitali_only && calculateBitaliRemainingBalance(f) < 0)
                  .map(
                    (f) =>
                      `• ⚠️ <b>${f.food_name}</b> (Faqat Bittali): <b>${Math.abs(calculateBitaliRemainingBalance(f))} ta yetmayapti!</b>`
                  )
                  .join('\n');

                await sendTelegramMessage(
                  cbChatId,
                  `🔄 <b>Peresipka (Set ⇄ Bittali) Holati:</b>\n\n${lines || '<i>Hozircha Setli menyu kiritilmagan.</i>'}${bitaliOnlyShortages ? `\n\n⚠️ <b>Faqat Bittali Yetishmovchilik:</b>\n${bitaliOnlyShortages}` : ''}`,
                  getFoodCalculatorKeyboardMarkup(cbIsGroup)
                );
              } else if (cbData === 'fc_branches') {
                const ishonchTotal = foodItems.reduce((s, f) => s + (f.ishonch_given_count || 0), 0);
                if (isCbIshonch) {
                  const ishonchSold = groupOrders
                    .filter((o) => o.branch === 'ishonch' && o.status !== 'cancelled')
                    .reduce((s, o) => s + (o.totalQuantity || 0), 0);
                  await sendTelegramMessage(
                    cbChatId,
                    `🏢 <b>Ishonchli Taom Filiali Taqsimoti:</b>\n\n` +
                      `• Bosh oshxonadan olingan (Bittali): <b>${ishonchTotal} ta</b>\n` +
                      `• Sotilgan: <b>${ishonchSold} ta</b>\n` +
                      `• Amaldagi qoldiq: <b>${Math.max(0, ishonchTotal - ishonchSold)} dona</b>`,
                    getFoodCalculatorKeyboardMarkup(cbIsGroup)
                  );
                } else {
                  const mahallaTotal = foodItems.reduce((s, f) => s + (f.mahalla_given_count || 0), 0);
                  const lavkaTotal = foodItems.reduce((s, f) => s + (f.lavka_given_count || 0), 0);

                  await sendTelegramMessage(
                    cbChatId,
                    `🏢 <b>Filiallarga Taqsimot:</b>\n\n` +
                      `• Ishonchli Taom: <b>${ishonchTotal} ta</b>\n` +
                      `• Mahalla Catering: <b>${mahallaTotal} ta</b>\n` +
                      `• Lavka Groups: <b>${lavkaTotal} ta</b>\n\n` +
                      `Jami: <b>${ishonchTotal + mahallaTotal + lavkaTotal} dona</b>`,
                    getFoodCalculatorKeyboardMarkup(cbIsGroup)
                  );
                }
              } else if (cbData === 'fc_counter') {
                const countedSummary = foodItems
                  .slice(0, 5)
                  .map((f) => {
                    const out = counterOutput[f.id] || { total_counted: 0 };
                    return `• ${f.food_name}: <b>${out.total_counted} ta</b> sanaldi`;
                  })
                  .join('\n');

                await sendTelegramMessage(
                  cbChatId,
                  `🔢 <b>Sanagich (Counter) Chiqishi:</b>\n\n${countedSummary || '<i>Hozircha sanalgan taomlar yo‘q.</i>'}\n\n<i>To‘liq sanash uchun Mini App'dagi Counter bo‘limidan foydalaning.</i>`,
                  getFoodCalculatorKeyboardMarkup(cbIsGroup)
                );
              } else if (cbData === 'fc_balance') {
                if (isCbIshonch) {
                  const ishonchTotal = foodItems.reduce((s, f) => s + (f.ishonch_given_count || 0), 0);
                  const ishonchSold = groupOrders
                    .filter((o) => o.branch === 'ishonch' && o.status !== 'cancelled')
                    .reduce((s, o) => s + (o.totalQuantity || 0), 0);
                  await sendTelegramMessage(
                    cbChatId,
                    `📊 <b>"Ishonchli Taom" Balansi (Faqat Bittali):</b>\n\n` +
                      `• Olingan: <b>${ishonchTotal} dona</b>\n` +
                      `• Sotilgan: <b>${ishonchSold} dona</b>\n` +
                      `• Filialda qoldi: <b>${Math.max(0, ishonchTotal - ishonchSold)} dona</b>`,
                    getFoodCalculatorKeyboardMarkup(cbIsGroup)
                  );
                } else {
                  const tc = foodItems.reduce((s, f) => s + calculateTotalCooked(f), 0);
                  const td = foodItems.reduce((s, f) => s + calculateDispatchedOrSold(f), 0);
                  const tr = foodItems.reduce((s, f) => s + calculateMainKitchenRemainingStock(f), 0);

                  await sendTelegramMessage(
                    cbChatId,
                    `📊 <b>ZERO-SUM BALANS (Osiyo Catering):</b>\n\n` +
                      `• Jami Pishdi: <b>${tc} dona</b>\n` +
                      `• Sotildi / Berildi: <b>${td} dona</b>\n` +
                      `• Oshxonada Qoldi: <b>${tr} dona</b>`,
                    getFoodCalculatorKeyboardMarkup(cbIsGroup)
                  );
                }
              }
            }
          }

          // Handle Text Messages & Edited Messages (e.g., Mahalla Catering & edited orders)
          const incomingMsg = update.message || update.edited_message;
          const isEditedMessage = Boolean(!update.message && update.edited_message);
          if (incomingMsg && incomingMsg.text) {
            const rawText = incomingMsg.text;
            const senderName =
              `${incomingMsg.from?.first_name || ''} ${
                incomingMsg.from?.last_name || ''
              }`.trim() || 'Admin';
            const chatId = incomingMsg.chat.id;
            const chatType = incomingMsg.chat.type;
            const chatTitle = incomingMsg.chat.title || '';
            const isGroup = chatType === 'group' || chatType === 'supergroup';
            const messageId = incomingMsg.message_id;
            const messageThreadId = incomingMsg.message_thread_id;
            const telegramMessageKey = `${chatId}:${messageId}`;
            const dedupKey = isEditedMessage
              ? `edit:${chatId}:${messageId}:${incomingMsg.edit_date || update.update_id}`
              : `msg:${chatId}:${messageId}`;

            if (processedMessageKeySet.has(dedupKey)) {
              console.log(`⏭️ [Telegram] Allaqachon ishlangan xabar (${dedupKey}) qayta o‘tkazildi.`);
              continue;
            }
            markMessageKeyProcessed(dedupKey);

            // Prevent re-replying to stale queued backlog messages when container wakes up after sleeping!
            // For edited messages, check edit_date so editing an earlier today's Mahalla message works live!
            const eventTimestamp = isEditedMessage
              ? (incomingMsg.edit_date || incomingMsg.date || 0)
              : (incomingMsg.date || 0);
            const ageSeconds = eventTimestamp ? Math.floor(Date.now() / 1000) - eventTimestamp : 0;
            if (isGroup && ageSeconds > STALE_GROUP_MESSAGE_MAX_AGE_SECONDS) {
              console.log(
                `⏭️ [Telegram] Eski navbatdagi guruh xabari (${ageSeconds}s oldin) o‘tkazib yuborildi (${chatTitle}): ${rawText.slice(0, 40)}`
              );
              continue;
            }

            console.log(
              `Telegram ${isEditedMessage ? 'EDIT ' : ''}xabar keldi (${chatType} "${chatTitle}" @${incomingMsg.from?.username || senderName}): ${rawText}`
            );
            try {
              await ensureCurrentTashkentDayLoaded();
              const result = await processAdminConversationalMessage(
                senderName,
                rawText,
                isGroup,
                chatId,
                chatTitle,
                telegramMessageKey,
                isEditedMessage,
                {
                  id: incomingMsg.from?.id,
                  username: incomingMsg.from?.username,
                  repliedFrom: incomingMsg.reply_to_message?.from || incomingMsg.reply_to_message?.forward_from || null,
                }
              );
              if (result?.reactionEmoji && isGroup && messageId) {
                await setTelegramMessageReaction(chatId, messageId, result.reactionEmoji);
              }
              if (result && result.replyText) {
                await sendTelegramMessage(chatId, result.replyText, result.keyboardMarkup, isGroup ? messageId : undefined, messageThreadId);
              }
            } catch (msgErr: any) {
              console.error('❌ [Telegram] Xabarni qayta ishlashda xatolik:', msgErr?.message || msgErr);
            }
          } else if (
            incomingMsg &&
            !isEditedMessage &&
            Array.isArray(incomingMsg.photo) &&
            incomingMsg.photo.length > 0
          ) {
            const chatId = incomingMsg.chat.id;
            const chatType = incomingMsg.chat.type;
            const isGroup = chatType === 'group' || chatType === 'supergroup';
            const messageId = incomingMsg.message_id;
            const messageThreadId = incomingMsg.message_thread_id;
            const caption: string = incomingMsg.caption || '';
            const capLower = caption.toLowerCase();
            const senderName =
              `${incomingMsg.from?.first_name || ''} ${
                incomingMsg.from?.last_name || ''
              }`.trim() || 'Admin';

            const photoDedupKey = `photo:${chatId}:${messageId}`;
            if (processedMessageKeySet.has(photoDedupKey)) continue;
            markMessageKeyProcessed(photoDedupKey);

            const ageSeconds = incomingMsg.date
              ? Math.floor(Date.now() / 1000) - incomingMsg.date
              : 0;
            if (isGroup && ageSeconds > STALE_GROUP_MESSAGE_MAX_AGE_SECONDS) {
              continue;
            }

            const wantsMediaInGroup =
              capLower.includes('menyu') ||
              capLower.includes('menu') ||
              capLower.includes('video') ||
              capLower.includes('reklama') ||
              capLower.includes('@osiyodeliverybot');

            if (!isGroup || wantsMediaInGroup) {
              const bestPhoto = incomingMsg.photo[incomingMsg.photo.length - 1];
              if (bestPhoto?.file_id) {
                void handleAdminFoodPhoto(
                  chatId,
                  messageId,
                  messageThreadId,
                  bestPhoto.file_id,
                  caption,
                  senderName,
                  isGroup
                );
              }
            }
          }
        }

        if (batchProcessedCount > 0) {
          // Kursorni Firestore bazasiga yozamiz va Telegramga offsetni tasdiqlaymiz
          await saveTelegramPollingStateToFirestore(pollingLastUpdateId, processedMessageKeys);
          await fetch(`${TELEGRAM_API_BASE}/getUpdates?offset=${pollingLastUpdateId + 1}&timeout=0`, {
            signal: AbortSignal.timeout(8000),
          }).catch(() => {});
        }
      }
    } else {
      if (res.status === 409) {
        consecutive409Count += 1;
        const backoffMs = Math.min(30_000, 5000 * consecutive409Count);
        console.warn(
          `Telegram 409 Conflict (#${consecutive409Count}): eski server to‘xtashi kutilmoqda (${backoffMs / 1000}s).`
        );
        if (consecutive409Count === 1) {
          await fetch(`${TELEGRAM_API_BASE}/deleteWebhook?drop_pending_updates=false`, {
            signal: AbortSignal.timeout(8000),
          }).catch(() => {});
        }
        nextPollDelayMs = backoffMs;
      }
    }
  } catch (err: any) {
    console.warn('Telegram polling ogohlantirish:', err?.message || err);
    nextPollDelayMs = 4000;
  } finally {
    isPollInFlight = false;
  }

  if (isPollingActive) {
    pollTimer = setTimeout(pollTelegramUpdates, nextPollDelayMs);
  }
}

// Bot polling va 60 soniyalik proaktiv AI eslatmalar siklini faqat ruxsat etilgan 24/7 serverda ishga tushiramiz.
// 4.5s kutish: Render yangi konteynerni yoqayotganda eski konteyner SIGTERM bilan to‘xtab ulgurishi uchun (409 oldini oladi).
if (isPollingActive) {
  pollTimer = setTimeout(pollTelegramUpdates, 4500);
  reminderInterval = setInterval(() => {
    void runProactiveAiReminders();
  }, 60_000);
} else {
  console.log('⏸️ [Telegram] AI Studio / lokal muhitda bot polling to‘xtatildi (Render.com 24/7 serveri bilan to‘qnashmaslik uchun).');
}

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(process.cwd(), 'dist', 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Food Calculator ERP server running on http://0.0.0.0:${PORT}`);
    console.log(`Telegram Mini App URL: ${APP_PUBLIC_URL}/miniapp`);
    if (isPollingActive && HAS_BOT_TOKEN) {
      console.log(`Telegram bot polling ACTIVE (token prefix: ${BOT_TOKEN.slice(0, 8)}...)`);
    } else {
      console.log('Telegram bot polling PAUSED in this environment.');
    }
  });

  // Render deploy / restart paytida eski serverni xatosiz (exit 0) yopish — exit code 143 va 409 Conflict'ni yo'qotadi
  const gracefulShutdown = (signal: string) => {
    console.log(`🛑 [${signal}] Server xavfsiz to‘xtatilmoqda...`);
    isPollingActive = false;
    if (unsubscribeDailyPlan) {
      unsubscribeDailyPlan();
      unsubscribeDailyPlan = null;
    }
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
    if (reminderInterval) {
      clearInterval(reminderInterval);
      reminderInterval = null;
    }
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer();
