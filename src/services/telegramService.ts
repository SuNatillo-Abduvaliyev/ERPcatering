import { Order, Dish } from '../types';
import { generateIdempotencyKey } from '../utils/calculator';
import { getTashkentDateKey, getTashkentDateTimeDisplay } from '../utils/tashkentTime';

export interface TelegramWebhookPayload {
  update_id: number;
  message: {
    message_id: number;
    from: {
      id: number;
      first_name: string;
      last_name?: string;
      username?: string;
    };
    chat: {
      id: number;
      type: string;
      first_name?: string;
      username?: string;
    };
    date: number;
    text: string;
  };
}

export interface WebhookMessageRecord {
  id: string;
  source: 'telegram' | 'instagram';
  sender: string;
  senderId: string;
  text: string;
  parsedOrder?: {
    clientName?: string;
    phone?: string;
    portions?: number;
    detectedDishes?: string[];
    eventDate?: string;
    eventTime?: string;
    deliveryAddress?: string;
    deliveryType?: string;
  };
  botReply: string;
  chefNotificationSent: boolean;
  timestamp: string;
}

/**
 * Telegram Webhook qabul qiluvchi va jo'natuvchi xizmati
 */
export const telegramService = {
  /**
   * Telegram Bot webhookiga yangi xabar jo'natish (Real /api/webhooks/telegram endpointiga)
   */
  async sendWebhookMessage(params: {
    senderName: string;
    text: string;
    senderId?: number;
    username?: string;
  }): Promise<{ ok: boolean; record: WebhookMessageRecord }> {
    const senderId = params.senderId || Math.floor(10000000 + Math.random() * 90000000);
    const payload: TelegramWebhookPayload = {
      update_id: Date.now(),
      message: {
        message_id: Math.floor(1000 + Math.random() * 9000),
        from: {
          id: senderId,
          first_name: params.senderName,
          username: params.username || params.senderName.toLowerCase().replace(/\s+/g, '_'),
        },
        chat: {
          id: senderId,
          type: 'private',
          first_name: params.senderName,
          username: params.username,
        },
        date: Math.floor(Date.now() / 1000),
        text: params.text,
      },
    };

    const response = await fetch('/api/webhooks/telegram', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Telegram webhook xatosi: ${response.statusText}`);
    }

    const data = await response.json();
    return data;
  },

  /**
   * Webhook xabaridan to'liq Catering Order obyektini shakllantirish
   */
  convertWebhookToOrder(record: WebhookMessageRecord, dishes: Dish[]): Order {
    const parsed = record.parsedOrder || {};
    const portions = parsed.portions && parsed.portions > 0 ? parsed.portions : 50;

    // Taomlarni qidirish yoki default taomni olish
    let matchedDishes = dishes.filter((d) =>
      parsed.detectedDishes?.some((name: string) => d.name.toLowerCase().includes(name.toLowerCase()))
    );

    if (matchedDishes.length === 0) {
      matchedDishes = [dishes[0] || {
        id: 'dish_osh_01',
        name: 'Toshkent To‘y Oshi',
        category: 'hot_dish',
        portion_size: 450,
        sale_price: 52000,
        calculated_cost_price: 29500,
        is_active: true,
        recipe_id: 'rec_osh_01',
        created_at: '2026-10-20',
        updated_at: '2026-10-24',
      }];
    }

    // Porsiyalarni taomlar o'rtasida taqsimlash
    const portionsPerDish = Math.max(1, Math.floor(portions / matchedDishes.length));
    let totalAmount = 0;

    const items = matchedDishes.map((dish) => {
      const itemTotal = dish.sale_price * portionsPerDish;
      totalAmount += itemTotal;
      return {
        dish_id: dish.id,
        dish_name: dish.name,
        portions: portionsPerDish,
        unit_price: dish.sale_price,
        total_price: itemTotal,
      };
    });

    const plus2Days = new Date(Date.now() + 2 * 86400000);
    const eventDate = parsed.eventDate || getTashkentDateKey(plus2Days);
    const eventTime = parsed.eventTime || '13:00';

    const orderId = `ord_tg_${Date.now()}`;
    const orderNumber = `CAT-${getTashkentDateKey().slice(0, 4)}-${Math.floor(100 + Math.random() * 900)}`;

    return {
      id: orderId,
      order_number: orderNumber,
      source: 'telegram',
      client: {
        name: parsed.clientName || record.sender || 'Telegram Mijoz',
        phone: parsed.phone || '+998 90 000-00-00',
        is_corporate: false,
      },
      event_date: eventDate,
      event_time: eventTime,
      delivery_type: (parsed.deliveryType as any) || 'delivery',
      delivery_address: parsed.deliveryAddress || 'Toshkent sh., Telegram orqali yuborilgan',
      items,
      total_portions: portionsPerDish * matchedDishes.length,
      total_amount: totalAmount,
      discount_amount: 0,
      final_amount: totalAmount,
      payment: {
        method: 'cash',
        status: 'unpaid',
        paid_amount: 0,
        debt_amount: totalAmount,
      },
      status: 'review_pending',
      ai_parsed_raw_message: record.text,
      created_at: getTashkentDateTimeDisplay(),
      updated_at: getTashkentDateTimeDisplay(),
    };
  },

  /**
   * Bosh oshpazga yuboriladigan Telegram bildirishnoma matni va inline klaviaturasi
   */
  generateChefNotification(order: Order): {
    header: string;
    body: string;
    inlineButtons: Array<{ text: string; action: string }>;
  } {
    const dishesList = order.items.map((i) => `• ${i.dish_name}: ${i.portions} porsiya`).join('\n');
    return {
      header: '🔔 Yangi Catering Buyurtmasi kelib tushdi!',
      body: `📋 Buyurtma: ${order.order_number}
👤 Mijoz: ${order.client.name} (${order.client.phone})
📅 Sana: ${order.event_date} soat ${order.event_time}
🥘 Taomlar:
${dishesList}
📍 Manzil: ${order.delivery_address || 'Olib ketish'}
💰 Summa: ${order.final_amount.toLocaleString('uz-UZ')} so‘m`,
      inlineButtons: [
        { text: '✅ Oshxonaga qabul qilish', action: 'chef_accept' },
        { text: '⚠️ Retsept va xomashyo tekshirish', action: 'chef_check_recipe' },
      ],
    };
  },

  /**
   * Telegram Bot API uchun Webhook o'rnatish havolasini tayyorlash
   */
  generateSetWebhookUrl(botToken: string, appHostUrl: string): string {
    const cleanToken = botToken.trim() || '<BOT_TOKEN>';
    const webhookEndpoint = `${appHostUrl.replace(/\/$/, '')}/api/webhooks/telegram`;
    return `https://api.telegram.org/bot${cleanToken}/setWebhook?url=${encodeURIComponent(webhookEndpoint)}`;
  },

  /**
   * Jonli menyu va stop-list ma'lumotlarini serverdan olish
   */
  async getLiveMenu(): Promise<any[]> {
    try {
      const res = await fetch('/api/telegram/menu');
      if (res.ok) {
        const data = await res.json();
        return data.menu || [];
      }
    } catch (e) {
      console.warn('Error fetching live menu:', e);
    }
    return [];
  },

  /**
   * Taomning mavjudligi yoki qolgan porsiyalarini o'zgartirish (Stop-list boshqaruvi)
   */
  async updateMenuItem(id: string, is_sold_out: boolean, remaining_portions: number): Promise<boolean> {
    try {
      const res = await fetch('/api/telegram/menu/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, is_sold_out, remaining_portions }),
      });
      return res.ok;
    } catch (e) {
      console.warn('Error updating menu item:', e);
      return false;
    }
  },

  /**
   * AI suhbatdosh bilan to'g'ridan-to'g'ri muloqot qilish (Simulator / Sandbox)
   */
  async sendChatMessage(params: {
    chatId: string;
    senderName: string;
    messageText: string;
  }): Promise<{ replyText: string; detectedOrder: any | null; menu?: any[] }> {
    const res = await fetch('/api/telegram/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      throw new Error(`Chat API xatosi: ${res.statusText}`);
    }
    return await res.json();
  },

  /**
   * Chat tarixini tozalash (Restart session)
   */
  async resetChat(chatId: string): Promise<void> {
    try {
      await fetch('/api/telegram/reset-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatId }),
      });
    } catch (e) {
      console.warn('Error resetting chat:', e);
    }
  },
};

