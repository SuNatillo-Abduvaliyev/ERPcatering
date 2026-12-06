import React, { useState } from 'react';
import { Order, UserRole } from '../../types';
import {
  ShoppingBag,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Sparkles,
  Phone,
  Building,
  UserCheck
} from 'lucide-react';

interface OrdersViewProps {
  orders: Order[];
  currentRole: UserRole;
  onOpenNewOrderModal: () => void;
  onApproveOrder: (orderId: string) => void;
  onUpdateOrderStatus: (orderId: string, status: Order['status']) => void;
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  currentRole,
  onOpenNewOrderModal,
  onApproveOrder,
  onUpdateOrderStatus,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const filteredOrders = orders.filter((o) => {
    const matchesSearch =
      o.client.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.order_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (o.client.company_name && o.client.company_name.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Buyurtmalar va Mijozlar
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Telegram bot, Instagram xabarlari va korporativ shartnomalar asosidagi buyurtmalar oqimi.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewOrderModal}
          className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Yangi buyurtma (AI Parser)</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 border border-slate-200 rounded-xl">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Mijoz yoki buyurtma raqami..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900 text-slate-900"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: 'Barchasi' },
            { id: 'review_pending', label: 'Tasdiqlash kutilmoqda' },
            { id: 'confirmed', label: 'Tasdiqlangan' },
            { id: 'in_preparation', label: 'Tayyorlanmoqda' },
            { id: 'delivered', label: 'Yetkazildi' },
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                statusFilter === st.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Orders List */}
      <div className="space-y-4">
        {filteredOrders.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-400 text-xs">
            Hech qanday buyurtma topilmadi.
          </div>
        ) : (
          filteredOrders.map((ord) => {
            const isPending = ord.status === 'review_pending' || ord.status === 'draft';
            return (
              <div
                key={ord.id}
                className="bg-white border border-slate-200 rounded-xl p-6 transition-all hover:border-slate-300"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-base font-bold text-slate-900">{ord.client.name}</span>
                      {ord.client.company_name && (
                        <span className="inline-flex items-center gap-1 text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded font-medium">
                          <Building className="w-3 h-3" />
                          <span>{ord.client.company_name}</span>
                        </span>
                      )}
                      <span className="text-xs text-slate-400">·</span>
                      <span className="font-mono text-xs font-semibold text-slate-600">{ord.order_number}</span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-[11px] text-slate-500 uppercase font-mono">{ord.source}</span>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-500 mt-1 flex-wrap">
                      <span className="flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span>{ord.client.phone}</span>
                      </span>
                      <span>·</span>
                      <span>Tadbir vaqti: <strong className="text-slate-800">{ord.event_date} soat {ord.event_time}</strong></span>
                      {ord.delivery_address && (
                        <>
                          <span>·</span>
                          <span className="truncate max-w-xs">{ord.delivery_address}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Status & Actions */}
                  <div className="flex items-center gap-3 shrink-0">
                    <span className={`text-xs px-2.5 py-1 rounded-md font-medium capitalize ${
                      ord.status === 'confirmed'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : ord.status === 'in_preparation'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : ord.status === 'delivered'
                        ? 'bg-slate-100 text-slate-700'
                        : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    }`}>
                      {ord.status === 'review_pending' ? 'Tekshirish kutilmoqda' :
                       ord.status === 'confirmed' ? 'Tasdiqlangan' :
                       ord.status === 'in_preparation' ? 'Oshxonada tayyorlanmoqda' :
                       ord.status === 'delivered' ? 'Yetkazildi' : ord.status}
                    </span>

                    {isPending && (currentRole === 'admin' || currentRole === 'manager') && (
                      <button
                        type="button"
                        onClick={() => onApproveOrder(ord.id)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors flex items-center gap-1.5 shadow-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Tasdiqlash</span>
                      </button>
                    )}

                    {ord.status === 'confirmed' && (currentRole === 'admin' || currentRole === 'head_chef') && (
                      <button
                        type="button"
                        onClick={() => onUpdateOrderStatus(ord.id, 'in_preparation')}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors"
                      >
                        <span>Pishirishga yuborish</span>
                      </button>
                    )}

                    {ord.status === 'in_preparation' && (currentRole === 'admin' || currentRole === 'manager') && (
                      <button
                        type="button"
                        onClick={() => onUpdateOrderStatus(ord.id, 'delivered')}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                      >
                        <span>Yetkazildi deb belgilash</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Ordered Items Strip */}
                <div className="py-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {ord.items.map((item, idx) => (
                    <div key={idx} className="p-2.5 bg-slate-50 rounded-lg text-xs flex justify-between items-center">
                      <div>
                        <div className="font-semibold text-slate-900">{item.dish_name}</div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {item.portions} porsiya × {item.unit_price.toLocaleString('uz-UZ')} so‘m
                        </div>
                      </div>
                      <div className="font-bold text-slate-900 font-mono tabular-nums text-xs">
                        {item.total_price.toLocaleString('uz-UZ')} so‘m
                      </div>
                    </div>
                  ))}
                </div>

                {/* Financial Summary Strip */}
                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-500 gap-2">
                  <div className="flex items-center gap-4">
                    <span>
                      To‘lov turi: <strong className="text-slate-800 uppercase font-mono">{ord.payment.method}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Holati:{' '}
                      <strong className={`font-mono ${
                        ord.payment.status === 'paid' ? 'text-emerald-600' : 'text-amber-600'
                      }`}>
                        {ord.payment.status === 'paid' ? 'To‘liq to‘langan' : `Qarz: ${ord.payment.debt_amount.toLocaleString('uz-UZ')} so‘m`}
                      </strong>
                    </span>
                  </div>

                  <div className="text-right">
                    Jami summa: <span className="text-sm font-bold text-slate-900 font-mono tabular-nums ml-1">
                      {ord.final_amount.toLocaleString('uz-UZ')} so‘m
                    </span>
                  </div>
                </div>

                {ord.ai_parsed_raw_message && (
                  <div className="mt-3 p-2.5 bg-indigo-50/50 border border-indigo-100 rounded-lg text-[11px] text-indigo-950 flex items-start gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                    <div>
                      <strong>AI NLP Parsed xabar:</strong> "{ord.ai_parsed_raw_message}"
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
