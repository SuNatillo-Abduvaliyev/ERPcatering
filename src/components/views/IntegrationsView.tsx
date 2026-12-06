import React, { useState, useEffect } from 'react';
import {
  Send,
  Sparkles,
  Bot,
  Terminal,
  CheckCircle2,
  Copy,
  ExternalLink,
  ShieldCheck,
  Smartphone,
  Key,
  Check,
  AlertTriangle,
  RefreshCw,
  Sliders,
  UtensilsCrossed,
  Layers,
  Flame,
  CheckCircle,
  XCircle,
  MessageSquare
} from 'lucide-react';
import { Order, Dish } from '../../types';
import { telegramService } from '../../services/telegramService';

interface IntegrationsViewProps {
  dishes: Dish[];
  onOrderCreatedFromWebhook: (order: Order) => void;
  onUpdateDish?: (dish: Dish) => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  senderName: string;
  text: string;
  timestamp: string;
  detectedOrder?: any;
  buttons?: Array<{ text: string; action: string }>;
}

export const IntegrationsView: React.FC<IntegrationsViewProps> = ({
  dishes,
  onOrderCreatedFromWebhook,
  onUpdateDish,
}) => {
  // Xavfsizlik: Telegram bot tokeni brauzer kodida saqlanmaydi (faqat server .env / Render orqali beriladi)
  const [botToken] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notificationStatus, setNotificationStatus] = useState<string | null>(null);

  // 1. Live Menu & Stop-list State (5 dishes)
  const [liveMenu, setLiveMenu] = useState<any[]>([
    {
      id: 'dish_osh_01',
      name: 'Toshkent To‘y Oshi',
      price: 52000,
      remaining_portions: 45,
      is_sold_out: false,
      category: 'hot_dish',
      description: 'Devzira guruch, barra mol go‘shti, sariq sabzi, mayiz, bedana tuxumi',
    },
    {
      id: 'dish_qozon_02',
      name: 'Maxsus Qozon Kabob',
      price: 68000,
      remaining_portions: 0,
      is_sold_out: true,
      category: 'hot_dish',
      description: 'Qo‘y qovurg‘asi, tillarang kartoshka, sarxil piyoz va ko‘katlar',
    },
    {
      id: 'dish_norin_04',
      name: 'An’anaviy Norin',
      price: 58000,
      remaining_portions: 0,
      is_sold_out: true,
      category: 'hot_dish',
      description: 'Qo‘lda yupqa qirqilgan xamir, ot go‘shti qazisi, issiq zirovorli sho‘rva',
    },
    {
      id: 'dish_sezar_03',
      name: 'Klassik Sezar Salati',
      price: 38000,
      remaining_portions: 28,
      is_sold_out: false,
      category: 'salad',
      description: 'Ayzberg bargi, grill tovuq filesi, parmezan pishlog‘i, xushbo‘y kruton',
    },
    {
      id: 'dish_shurva_05',
      name: 'Tovuqli Sho‘rva',
      price: 28000,
      remaining_portions: 0,
      is_sold_out: true,
      category: 'soup',
      description: 'Barra tovuq go‘shti, sabzi va ko‘katlar bilan qaynatilgan xushxo‘r bulon',
    },
  ]);

  // Load menu from backend on mount
  useEffect(() => {
    telegramService.getLiveMenu().then((items) => {
      if (items && items.length > 0) {
        setLiveMenu(items);
      }
    });
  }, []);

  // 2. Interactive Conversational Chat Simulator State
  const [chatInput, setChatInput] = useState('');
  const [clientName, setClientName] = useState('Sardor Rahimov');
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([
    {
      id: 'msg_init',
      sender: 'bot',
      senderName: 'Osiyo Delivery AI',
      text: `Assalomu alaykum, <b>Sardor Rahimov</b>! 🥘\n<b>"Osiyo Catering"</b> bosh AI maslahatchisiman.\n\nBugun menyuda qaynoqqina <b>Toshkent To‘y Oshi</b> (45 porsiya qolgan) va <b>Klassik Sezar Salati</b> (28 porsiya qolgan) bor.\n<i>(Qozon kabob va Norinimiz esa bugungi barcha porsiyalari tugagan)</i>.\n\nSizga qaysi taomdan necha porsiya tayyorlab beraylik?`,
      timestamp: 'Bugun 11:30',
      buttons: [
        { text: '🥘 Menyuni ko‘rish', action: 'menu' },
        { text: '📞 Bog‘lanish', action: 'support' },
      ],
    },
  ]);

  const appUrl = window.location.origin;
  const officialWebhookUrl = telegramService.generateSetWebhookUrl(botToken || '<TELEGRAM_BOT_TOKEN>', appUrl);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Toggle dish sold out status or update portions
  const handleToggleDishAvailability = async (id: string) => {
    const dish = liveMenu.find((m) => m.id === id);
    if (!dish) return;

    const newSoldOut = !dish.is_sold_out;
    const newPortions = newSoldOut ? 0 : dish.remaining_portions || 30;

    // Local update
    setLiveMenu((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, is_sold_out: newSoldOut, remaining_portions: newPortions }
          : item
      )
    );

    // Backend update
    await telegramService.updateMenuItem(id, newSoldOut, newPortions);
    setNotificationStatus(`"${dish.name}" holati o‘zgartirildi: ${newSoldOut ? 'TUGAGAN (Stop-list)' : 'MAVJUD'}`);
    setTimeout(() => setNotificationStatus(null), 3000);
  };

  const handlePortionsChange = async (id: string, delta: number) => {
    const dish = liveMenu.find((m) => m.id === id);
    if (!dish) return;

    const newPortions = Math.max(0, (dish.remaining_portions || 0) + delta);
    const newSoldOut = newPortions === 0;

    setLiveMenu((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, remaining_portions: newPortions, is_sold_out: newSoldOut }
          : item
      )
    );

    await telegramService.updateMenuItem(id, newSoldOut, newPortions);
  };

  // Send message to the Conversational AI
  const handleSendMessage = async (textToSend?: string) => {
    const msg = (textToSend || chatInput).trim();
    if (!msg) return;

    const userMsgId = `usr_${Date.now()}`;
    const userMessage: ChatMessage = {
      id: userMsgId,
      sender: 'user',
      senderName: clientName,
      text: msg,
      timestamp: new Date().toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' }),
    };

    setChatHistory((prev) => [...prev, userMessage]);
    setChatInput('');
    setIsAiTyping(true);

    try {
      const response = await telegramService.sendChatMessage({
        chatId: 'sandbox_client_1',
        senderName: clientName,
        messageText: msg,
      });

      if (response && response.replyText) {
        const botMsg: ChatMessage = {
          id: `bot_${Date.now()}`,
          sender: 'bot',
          senderName: 'Osiyo Delivery AI',
          text: response.replyText,
          timestamp: new Date().toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' }),
          detectedOrder: response.detectedOrder,
          buttons: response.detectedOrder
            ? [
                { text: '✅ Buyurtmani tasdiqlash', action: 'confirm' },
                { text: '📞 Operator bilan bog‘lanish', action: 'support' },
              ]
            : [
                { text: '📋 Menyu', action: 'menu' },
                { text: '📞 Operator', action: 'support' },
              ],
        };

        setChatHistory((prev) => [...prev, botMsg]);

        // If order was formed
        if (response.detectedOrder) {
          const newOrder: Order = {
            id: `ord_tg_${Date.now()}`,
            order_number: `CAT-2026-${Math.floor(100 + Math.random() * 900)}`,
            source: 'telegram',
            client: {
              name: response.detectedOrder.clientName || clientName,
              phone: response.detectedOrder.phone || '+998 90 123-45-67',
              is_corporate: false,
            },
            event_date: response.detectedOrder.eventDate || '2026-10-31',
            event_time: response.detectedOrder.eventTime || '13:00',
            delivery_type: 'delivery',
            delivery_address: response.detectedOrder.deliveryAddress || 'Toshkent sh., Telegram',
            items: (response.detectedOrder.items || []).map((it: any) => ({
              dish_id: 'dish_osh_01',
              dish_name: it.name || 'Toshkent To‘y Oshi',
              portions: it.portions || 20,
              unit_price: it.price || 52000,
              total_price: (it.portions || 20) * (it.price || 52000),
            })),
            total_portions: (response.detectedOrder.items || []).reduce(
              (sum: number, it: any) => sum + (it.portions || 0),
              0
            ),
            total_amount: response.detectedOrder.totalAmount || 520000,
            discount_amount: 0,
            final_amount: response.detectedOrder.totalAmount || 520000,
            payment: {
              method: 'cash',
              status: 'unpaid',
              paid_amount: 0,
              debt_amount: response.detectedOrder.totalAmount || 520000,
            },
            status: 'review_pending',
            ai_parsed_raw_message: msg,
            created_at: new Date().toISOString().replace('T', ' ').slice(0, 16),
            updated_at: new Date().toISOString().replace('T', ' ').slice(0, 16),
          };

          onOrderCreatedFromWebhook(newOrder);
          setNotificationStatus(`🎉 Yangi buyurtma shakllandi (#${newOrder.order_number}) va Dashboard'ga qo‘shildi!`);
        }

        // Refresh menu state
        if (response.menu) {
          setLiveMenu(response.menu);
        }
      }
    } catch (err: any) {
      console.error('Chat error:', err);
    } finally {
      setIsAiTyping(false);
    }
  };

  const handleResetChat = async () => {
    await telegramService.resetChat('sandbox_client_1');
    setChatHistory([
      {
        id: `msg_reset_${Date.now()}`,
        sender: 'bot',
        senderName: 'Osiyo Delivery AI',
        text: `Chat sessiyasi tozalandi. Assalomu alaykum! Bugun qaysi taomimizdan tayyorlab beraylik?`,
        timestamp: new Date().toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' }),
        buttons: [{ text: '🥘 Menyuni ko‘rish', action: 'menu' }],
      },
    ]);
  };

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Telegram AI Sotuvchi & Jonli Menyu / Stop-List
            </h1>
            <span className="inline-flex items-center gap-1 text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full font-medium">
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span>Gemini 3.8 Flash • Stateful Agent</span>
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            AI agent tugagan taomlarni biladi, mijoz tugagan ovqatni so‘rasa quruq qaytarmasdan mavjud issiq taomlarni sota oladi.
          </p>
        </div>

        {notificationStatus && (
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-medium flex items-center gap-1.5 animate-fade-in shadow-xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{notificationStatus}</span>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 0. TELEGRAM ADMIN MINI APP ACCESS BANNER */}
      {/* ========================================================================= */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-900/50 rounded-2xl p-6 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <Smartphone className="w-5 h-5" />
            </div>
            <h2 className="font-bold text-base text-white">
              Telegram Admin Mini App (100% Mobil Boshqaruv)
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              ONLAYN
            </span>
          </div>
          <p className="text-xs text-slate-300 max-w-2xl">
            Admin telegram orqali ertangi kunlik 1,670 taomlik rejani kiritadi (Bittali: 700, Setli: 880, Suyuq: 90). Ertasi kuni esa sotilgan taomlarni Mini App orqali yoki botga yozib belgilaydi, qoldiqlar real-vaqtda hisoblab boriladi.
          </p>
          <div className="text-[11px] font-mono text-indigo-300 flex items-center gap-2">
            <span>Mini App havolasi:</span>
            <code className="bg-slate-950/80 px-2 py-0.5 rounded border border-indigo-900/60 select-all">
              {window.location.origin}/miniapp
            </code>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <a
            href="/miniapp"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs shadow-md shadow-amber-500/20 active:scale-95 transition-all flex items-center gap-1.5 whitespace-nowrap"
          >
            <Smartphone className="w-4 h-4" />
            <span>Mini App'ni yangi oynada ochish</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 1. REAL-TIME MENU & STOP-LIST MANAGEMENT (5 DISHES: 2 AVAIL, 3 SOLD OUT) */}
      {/* ========================================================================= */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <UtensilsCrossed className="w-5 h-5 text-indigo-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Oshxona Jonli Menyusi va Stop-List (5 xil taom nazorati)
              </h2>
              <p className="text-xs text-slate-500">
                Har bir taomning mavjudligi yoki tugaganligini shu yerdan boshqarasiz. Telegram botdagi AI aynan shu ma’lumotga qarab javob beradi.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
              <CheckCircle className="w-3.5 h-3.5" />
              <span>{liveMenu.filter((m) => !m.is_sold_out && m.remaining_portions > 0).length} ta mavjud</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-50 text-rose-700 font-semibold border border-rose-200">
              <XCircle className="w-3.5 h-3.5" />
              <span>{liveMenu.filter((m) => m.is_sold_out || m.remaining_portions <= 0).length} ta tugagan (Stop-list)</span>
            </span>
          </div>
        </div>

        {/* 5 Dishes Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 pt-2">
          {liveMenu.map((dish) => {
            const isSoldOut = dish.is_sold_out || dish.remaining_portions <= 0;
            return (
              <div
                key={dish.id}
                className={`p-3.5 rounded-xl border transition-all ${
                  isSoldOut
                    ? 'bg-rose-50/40 border-rose-200'
                    : 'bg-emerald-50/30 border-emerald-200 shadow-2xs'
                }`}
              >
                <div className="flex items-start justify-between gap-1 mb-2">
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded uppercase font-mono tracking-wider bg-white border border-slate-200 text-slate-600">
                    {dish.category}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      isSoldOut
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {isSoldOut ? 'TUGAGAN' : 'MAVJUD'}
                  </span>
                </div>

                <div className="font-bold text-xs text-slate-900 leading-snug min-h-[32px]">
                  {dish.name}
                </div>
                <div className="text-[11px] font-semibold text-slate-700 font-mono mt-1">
                  {dish.price.toLocaleString('uz-UZ')} so‘m
                </div>

                <div className="text-[10px] text-slate-500 line-clamp-2 mt-1 min-h-[28px]">
                  {dish.description}
                </div>

                {/* Portions adjuster */}
                <div className="mt-3 pt-2 border-t border-slate-200/60 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Qoldiq porsiya:</span>
                    <span
                      className={`text-sm font-bold font-mono ${
                        isSoldOut ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {dish.remaining_portions || 0} ta
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handlePortionsChange(dish.id, -5)}
                      disabled={dish.remaining_portions <= 0}
                      className="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold disabled:opacity-40"
                    >
                      -5
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePortionsChange(dish.id, 5)}
                      className="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
                    >
                      +5
                    </button>
                  </div>
                </div>

                {/* Stop-list Toggle Button */}
                <button
                  type="button"
                  onClick={() => handleToggleDishAvailability(dish.id)}
                  className={`mt-3 w-full py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors ${
                    isSoldOut
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-rose-100 hover:bg-rose-200 text-rose-800'
                  }`}
                >
                  {isSoldOut ? 'Mavjud deb belgilash' : 'Stop-listga qo‘yish'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. LIVE CONVERSATIONAL AI CHAT SANDBOX (TELEGRAM SIMULATOR) */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Chat Simulator (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            {/* Chat Header */}
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-indigo-600 flex items-center justify-center font-bold text-white shadow-xs">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold flex items-center gap-2">
                    <span>Osiyo Delivery Bot (@OsiyoDeliveryBot)</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  </div>
                  <div className="text-[10px] text-slate-300">
                    Gemini 3.8 Flash • Sotuv va Stop-list tahlilchisi
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetChat}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded-lg text-[11px] font-medium text-slate-300 flex items-center gap-1 transition-colors"
                  title="Suhbat tarixini tozalash"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Tozalash</span>
                </button>
              </div>
            </div>

            {/* Quick Test Prompt Chips for Admin */}
            <div className="p-3 bg-slate-50 border-b border-slate-200 text-xs flex items-center gap-2 overflow-x-auto">
              <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                Admin sinovlari:
              </span>
              <button
                type="button"
                onClick={() =>
                  handleSendMessage(`Bittali idish
Лангет 110
Ток 85
Халим 160
Ош 260
Спагетти 85

Setli idish
Лангет 120
Ток 350
Халим 100
Ош 200
Спагетти 110

Suyuq Sho'rva 90 ta`)
                }
                className="px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-100 whitespace-nowrap text-[11px] font-bold transition-all"
              >
                📋 1670 taomlik reja kiritish
              </button>
              <button
                type="button"
                onClick={() => handleSendMessage('Лангет bittali 10 ta sotildi')}
                className="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 whitespace-nowrap text-[11px] font-medium transition-all"
              >
                ⚡ "Лангет bittali 10 ta sotildi"
              </button>
              <button
                type="button"
                onClick={() => handleSendMessage('Ош setli 25 ta sotdik')}
                className="px-2.5 py-1 rounded-md bg-purple-50 border border-purple-200 text-purple-800 hover:bg-purple-100 whitespace-nowrap text-[11px] font-medium transition-all"
              >
                ⚡ "Ош setli 25 ta sotdik"
              </button>
              <button
                type="button"
                onClick={() => handleSendMessage('qoldiqlar qanaqa?')}
                className="px-2.5 py-1 rounded-md bg-sky-50 border border-sky-200 text-sky-800 hover:bg-sky-100 whitespace-nowrap text-[11px] font-medium transition-all"
              >
                🔍 "Qoldiqlar qanaqa?"
              </button>
              <button
                type="button"
                onClick={() => handleSendMessage('idishlar sarfi qanaqa?')}
                className="px-2.5 py-1 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 hover:bg-indigo-100 whitespace-nowrap text-[11px] font-medium transition-all"
              >
                📦 "Idishlar sarfi"
              </button>
            </div>

            {/* Chat Message Stream */}
            <div className="p-4 space-y-4 max-h-[460px] min-h-[380px] overflow-y-auto bg-slate-100/60">
              {chatHistory.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-col ${
                    item.sender === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1 px-1">
                    <span className="text-[10px] font-semibold text-slate-500">
                      {item.senderName}
                    </span>
                    <span className="text-[9px] text-slate-400 font-mono">{item.timestamp}</span>
                  </div>

                  <div
                    className={`max-w-[85%] rounded-2xl p-3.5 text-xs leading-relaxed ${
                      item.sender === 'user'
                        ? 'bg-slate-900 text-white rounded-tr-xs shadow-xs'
                        : 'bg-white text-slate-900 border border-slate-200 rounded-tl-xs shadow-xs'
                    }`}
                  >
                    <div
                      className="whitespace-pre-line"
                      dangerouslySetInnerHTML={{ __html: item.text }}
                    />

                    {/* Detected Order Badge if AI prepared full order */}
                    {item.detectedOrder && (
                      <div className="mt-3 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] space-y-1">
                        <div className="font-bold flex items-center gap-1 text-emerald-800">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Buyurtma shakllantirildi:</span>
                        </div>
                        <div>
                          👤 Mijoz: <b>{item.detectedOrder.clientName}</b> ({item.detectedOrder.phone})
                        </div>
                        <div>
                          🥘 Taomlar: {item.detectedOrder.items?.map((it: any) => `${it.name} (${it.portions} ta)`).join(', ')}
                        </div>
                        <div>
                          📍 Manzil: {item.detectedOrder.deliveryAddress}
                        </div>
                        <div>
                          💰 Jami: <b>{(item.detectedOrder.totalAmount || 0).toLocaleString('uz-UZ')} so‘m</b>
                        </div>
                      </div>
                    )}

                    {/* Interactive buttons simulation */}
                    {item.buttons && (
                      <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                        {item.buttons.map((b, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              if (b.action === 'confirm') {
                                handleSendMessage('Ha, to‘liq tasdiqlayman!');
                              } else if (b.action === 'menu') {
                                handleSendMessage('Nima ovqatlar bor?');
                              } else {
                                handleSendMessage('Operator bilan bog‘lanmoqchiman');
                              }
                            }}
                            className="px-2.5 py-1 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors"
                          >
                            {b.text}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {isAiTyping && (
                <div className="flex items-center gap-2 p-2 bg-white rounded-xl border border-slate-200 w-fit text-xs text-slate-500 animate-pulse">
                  <Bot className="w-3.5 h-3.5 text-indigo-600 animate-spin" />
                  <span>AI o‘ylamoqda va javob yozmoqda...</span>
                </div>
              )}
            </div>

            {/* Chat Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Telegram xabarini yozing (masalan: 10 ta qozon kabob bering)..."
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900"
              />
              <button
                type="submit"
                disabled={isAiTyping || !chatInput.trim()}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Yuborish</span>
              </button>
            </form>
          </div>
        </div>

        {/* Right: How AI Works & Real Telegram Bot Info (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Real Telegram Bot Details Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Haqiqiy Telegram Bot (@OsiyoDeliveryBot)
                </h3>
              </div>
              <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-semibold">
                Long-Polling Faol
              </span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Hozir aynan telefoningizdan Telegram orqali <b>@OsiyoDeliveryBot</b> ga /start berib, xuddi shu tarzda xabar yozsangiz, bot to‘g‘ridan-to‘g‘ri javob beradi!
            </p>

            <a
              href="https://t.me/OsiyoDeliveryBot"
              target="_blank"
              rel="noreferrer"
              className="w-full flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-xs"
            >
              <Bot className="w-4 h-4" />
              <span>Telegramda Ochish (@OsiyoDeliveryBot)</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 space-y-2">
              <div>
                <span className="font-semibold text-slate-700">Bot Token:</span>
                <code className="block bg-slate-50 p-1.5 rounded text-[10px] font-mono text-slate-700 break-all mt-0.5">
                  Server muhit o‘zgaruvchisi (TELEGRAM_BOT_TOKEN) orqali xavfsiz himoyalangan
                </code>
              </div>
              <div>
                <span className="font-semibold text-slate-700">Webhook URL:</span>
                <div className="flex items-center gap-1 mt-0.5">
                  <input
                    type="text"
                    readOnly
                    value={officialWebhookUrl}
                    className="w-full px-2 py-1 text-[10px] font-mono bg-slate-50 border border-slate-200 rounded text-slate-600 select-all truncate"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy(officialWebhookUrl, 'hook_url')}
                    className="p-1 bg-white border border-slate-200 rounded hover:bg-slate-50 text-slate-600"
                  >
                    {copiedId === 'hook_url' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* AI Sales Rules Explanation */}
          <div className="bg-slate-900 text-white rounded-xl p-5 space-y-3 shadow-md">
            <div className="flex items-center gap-2 text-indigo-400 font-bold text-xs">
              <ShieldCheck className="w-4 h-4" />
              <span>AI Maslahatchining 3 ta Asosiy Qoidasi:</span>
            </div>

            <div className="space-y-2.5 text-xs text-slate-300">
              <div className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700 space-y-1">
                <div className="font-semibold text-amber-300 flex items-center gap-1">
                  <span>1. Stop-listda bo‘lgan taom buyurtma qilinsa:</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  AI mijozga quruq "yo‘q" demaydi, xushmuomalalik bilan tushuntirib, ayni damda mavjud bo‘lgan issiqqina <b>To‘y oshi</b> va <b>Sezar salatini</b> taklif qilib, sota oladi.
                </p>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700 space-y-1">
                <div className="font-semibold text-indigo-300 flex items-center gap-1">
                  <span>2. Qoldiq zaxiradan ko‘p so‘ralsa:</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Hozir tayyor porsiya sonini aytadi va agar vaqt bo‘lsa oshpaz alohida katta qozon osib bera olishini bildirib, marosim soatini so‘raydi.
                </p>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700 space-y-1">
                <div className="font-semibold text-emerald-300 flex items-center gap-1">
                  <span>3. Bosqichma-bosqich buyurtma shakllantirish:</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Porsiya, sana, soat, manzil va telefon raqami to‘liq bo‘lgach, avtomatik order tuzib, dashboardga joylaydi.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
