import React, { useState, useEffect } from 'react';
import { Dish, Order, UserRole } from '../../types';
import { X, Sparkles, Check, Plus, Trash2 } from 'lucide-react';
import { parseClientMessageToDraft, generateIdempotencyKey } from '../../utils/calculator';
import { getTashkentDateKey } from '../../utils/tashkentTime';

interface NewOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  dishes: Dish[];
  currentRole: UserRole;
  onCreateOrder: (newOrder: Order) => void;
}

export const NewOrderModal: React.FC<NewOrderModalProps> = ({
  isOpen,
  onClose,
  dishes,
  currentRole,
  onCreateOrder,
}) => {
  const [rawText, setRawText] = useState('');
  const [clientName, setClientName] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [source, setSource] = useState<Order['source']>('telegram');
  const [eventDate, setEventDate] = useState(() => getTashkentDateKey());
  const [eventTime, setEventTime] = useState('13:00');
  const [deliveryType, setDeliveryType] = useState<Order['delivery_type']>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<Order['payment']['method']>('cash');
  const [items, setItems] = useState<{ dish_id: string; portions: number }[]>([
    { dish_id: dishes[0]?.id || '', portions: 50 },
  ]);

  // Taomlar ro'yxati keyinchalik kiritilganda birinchi bo'sh dish_id ni avtomatik to'ldirish
  useEffect(() => {
    if (isOpen && dishes.length > 0) {
      setItems((prev) =>
        prev.map((it) => (it.dish_id ? it : { ...it, dish_id: dishes[0].id }))
      );
    }
  }, [isOpen, dishes]);

  if (!isOpen) return null;

  const handleAIParse = () => {
    if (!rawText.trim()) return;
    const parsed = parseClientMessageToDraft(rawText);

    if (parsed.phone) setPhone(parsed.phone);
    if (parsed.portions && items.length > 0) {
      setItems([{ dish_id: items[0].dish_id, portions: parsed.portions }]);
    }

    if (parsed.detectedDishes.length > 0) {
      const detectedItems = parsed.detectedDishes
        .map((dishName) => {
          const found = dishes.find((d) => d.name.toLowerCase().includes(dishName.toLowerCase()));
          return found ? { dish_id: found.id, portions: parsed.portions || 50 } : null;
        })
        .filter(Boolean) as { dish_id: string; portions: number }[];

      if (detectedItems.length > 0) {
        setItems(detectedItems);
      }
    }
  };

  const handleAddItem = () => {
    setItems([...items, { dish_id: dishes[0]?.id || '', portions: 30 }]);
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !phone.trim() || items.length === 0 || dishes.length === 0) return;

    let totalAmount = 0;
    const orderItems = items.map((it) => {
      const dish = dishes.find((d) => d.id === it.dish_id);
      const unit_price = dish ? dish.sale_price : 0;
      const total_price = unit_price * it.portions;
      totalAmount += total_price;
      return {
        dish_id: it.dish_id,
        dish_name: dish ? dish.name : 'Noma’lum taom',
        portions: it.portions,
        unit_price,
        total_price,
      };
    });

    const totalPortions = items.reduce((sum, i) => sum + i.portions, 0);

    const newOrder: Order = {
      id: `ord_${Date.now()}`,
      order_number: `CAT-2026-${Math.floor(100 + Math.random() * 900)}`,
      source,
      client: {
        name: clientName,
        phone,
        company_name: companyName.trim() || undefined,
        is_corporate: !!companyName.trim(),
      },
      event_date: eventDate,
      event_time: eventTime,
      delivery_type: deliveryType,
      delivery_address: deliveryAddress.trim() || undefined,
      items: orderItems,
      total_portions: totalPortions,
      total_amount: totalAmount,
      discount_amount: 0,
      final_amount: totalAmount,
      payment: {
        method: paymentMethod,
        status: paymentMethod === 'debt' ? 'unpaid' : 'paid',
        paid_amount: paymentMethod === 'debt' ? 0 : totalAmount,
        debt_amount: paymentMethod === 'debt' ? totalAmount : 0,
      },
      status: 'review_pending',
      ai_parsed_raw_message: rawText.trim() || undefined,
      created_at: new Date().toISOString().replace('T', ' ').slice(0, 16),
      updated_at: new Date().toISOString().replace('T', ' ').slice(0, 16),
    };

    onCreateOrder(newOrder);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-xl overflow-hidden my-4 max-h-[90vh] flex flex-col">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <h2 className="text-base font-bold text-slate-900">
            Yangi Buyurtma Kiritish
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5"
            aria-label="Yopish"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5 overflow-y-auto">
          {/* AI Parser Input */}
          <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-xl space-y-2">
            <label className="text-xs font-semibold text-indigo-950 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span>Telegram / Instagram xabari matnini kiriting (AI avtomatik to‘ldiradi):</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Masalan: 27-oktyabrga 70 kishiga osh va sezar kerak, tel 90 999-88-77, Anvar"
                className="flex-1 px-3 py-1.5 text-xs bg-white border border-indigo-200 rounded-lg text-slate-900 focus:ring-1 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={handleAIParse}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shrink-0"
              >
                Tahlil qilish
              </button>
            </div>
          </div>

          {/* Form Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="font-medium text-slate-700 block mb-1">Mijoz ismi / Vakil *</label>
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Masalan: Sardor Rahimov"
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div>
              <label className="font-medium text-slate-700 block mb-1">Telefon raqami *</label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+998 90 123-45-67"
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div>
              <label className="font-medium text-slate-700 block mb-1">Kompaniya nomi (agar korporativ bo‘lsa)</label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Masalan: Orient Finance Bank"
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div>
              <label className="font-medium text-slate-700 block mb-1">Kelib tushgan manba</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as any)}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-900"
              >
                <option value="telegram">Telegram Bot</option>
                <option value="instagram">Instagram Direct</option>
                <option value="phone">Telefon qo‘ng‘irog‘i</option>
                <option value="corporate_portal">Korporativ Portal</option>
              </select>
            </div>

            <div>
              <label className="font-medium text-slate-700 block mb-1">Tadbir sanasi</label>
              <input
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div>
              <label className="font-medium text-slate-700 block mb-1">Tadbir vaqti</label>
              <input
                type="time"
                required
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div>
              <label className="font-medium text-slate-700 block mb-1">Xizmat turi</label>
              <select
                value={deliveryType}
                onChange={(e) => setDeliveryType(e.target.value as any)}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-900"
              >
                <option value="delivery">Yetkazib berish (Dostavka)</option>
                <option value="pickup">Olib ketish (Samovivoz)</option>
                <option value="on_site_catering">Sayyor catering (Ofitsiantlar bilan)</option>
              </select>
            </div>

            <div>
              <label className="font-medium text-slate-700 block mb-1">To‘lov turi</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as any)}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-900"
              >
                <option value="cash">Naqd pul</option>
                <option value="card">Plastik karta</option>
                <option value="bank_transfer">Bank o‘tkazmasi (Hisob raqam)</option>
                <option value="debt">Qarz / Nasiya (Admin nazoratida)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="font-medium text-slate-700 block mb-1">Manzil</label>
              <input
                type="text"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Masalan: Yunusobod 4-mavze, 12-uy"
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
          </div>

          {/* Ordered Dishes Section */}
          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-slate-900">Taomlar va Porsiyalar</h3>
              <button
                type="button"
                onClick={handleAddItem}
                className="text-xs text-indigo-600 hover:text-indigo-700 font-medium flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Taom qo‘shish</span>
              </button>
            </div>

            <div className="space-y-2">
              {dishes.length === 0 ? (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                  Hozircha menyuda faol taomlar mavjud emas. Avval «Menyu & Narxlar» bo‘limida kamida bitta taom yarating, so‘ngra buyurtma kiriting.
                </div>
              ) : (
                items.map((item, index) => (
                  <div key={index} className="flex items-center gap-3 bg-slate-50 p-2.5 rounded-lg text-xs">
                    <div className="flex-1">
                      <select
                        value={item.dish_id}
                        onChange={(e) => {
                          const newItems = [...items];
                          newItems[index].dish_id = e.target.value;
                          setItems(newItems);
                        }}
                        className="w-full px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
                      >
                        {dishes.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} ({d.sale_price.toLocaleString('uz-UZ')} so‘m)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="w-28 flex items-center gap-1">
                      <input
                        type="number"
                        min="1"
                        value={item.portions}
                        onChange={(e) => {
                          const newItems = [...items];
                          newItems[index].portions = Math.max(1, parseInt(e.target.value) || 1);
                          setItems(newItems);
                        }}
                        className="w-16 px-2 py-1 text-xs font-mono font-bold border border-slate-200 rounded-md text-slate-900 text-center"
                      />
                      <span className="text-slate-500 text-[11px]">pors</span>
                    </div>

                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(index)}
                        className="text-slate-400 hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Modal Footer Actions */}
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
              disabled={dishes.length === 0}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors shadow-xs"
            >
              Buyurtmani saqlash
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
