// ==============================================================================
// BUYURTMALAR VA MIJOZLAR EKRANI (OrdersScreen)
// Telegram, Instagram va qo'lda kiritilgan buyurtmalarni holatlar bo'yicha
// (Tasdiqlash kerak, Oshxonada, Tayyor, Yetkazildi) boshqaradi.
// ==============================================================================
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';
import '../providers/catering_provider.dart';
import '../models/order.dart';
import '../widgets/new_order_dialog.dart';

class OrdersScreen extends StatefulWidget {
  const OrdersScreen({super.key});

  @override
  State<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends State<OrdersScreen> {
  String _selectedStatus = 'all';
  String _searchQuery = '';

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<CateringProvider>();
    final NumberFormat currencyFormat = NumberFormat('#,###', 'uz_UZ');

    // Filter orders
    final filteredOrders = provider.orders.where((order) {
      final matchesStatus = _selectedStatus == 'all' || order.status == _selectedStatus;
      final matchesSearch = order.client.name.toLowerCase().contains(_searchQuery.toLowerCase()) ||
          order.orderNumber.toLowerCase().contains(_searchQuery.toLowerCase()) ||
          order.client.phone.contains(_searchQuery);
      return matchesStatus && matchesSearch;
    }).toList();

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Header
            Row(
              mainAxisAlignment: MainAxisAlignment.between,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Buyurtmalar va Mijozlar',
                      style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Telegram, Instagram va telefon orqali tushgan barcha buyurtmalar monitoringi',
                      style: TextStyle(fontSize: 13, color: Colors.grey.shade600),
                    ),
                  ],
                ),
                ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFFE11D48),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                  onPressed: () => showDialog(
                    context: context,
                    builder: (_) => const NewOrderDialog(),
                  ),
                  icon: const Icon(Icons.add, size: 18),
                  label: const Text('Yangi Buyurtma', style: TextStyle(fontWeight: FontWeight.bold)),
                ),
              ],
            ),
            const SizedBox(height: 20),

            // Search & Status Tabs Bar
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: Colors.grey.shade200),
              ),
              child: Column(
                children: [
                  TextField(
                    decoration: InputDecoration(
                      hintText: 'Mijoz ismi, telefon raqami yoki buyurtma ID bo‘yicha izlash...',
                      prefixIcon: const Icon(Icons.search, size: 20),
                      isDense: true,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                    ),
                    onChanged: (val) => setState(() => _searchQuery = val),
                  ),
                  const SizedBox(height: 12),
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        _buildStatusTab('all', 'Barchasi (${provider.orders.length})'),
                        _buildStatusTab('review_pending', 'Tasdiqlash kerak (${provider.pendingOrders.length})', isAlert: provider.pendingOrders.isNotEmpty),
                        _buildStatusTab('confirmed', 'Tasdiqlangan'),
                        _buildStatusTab('in_preparation', 'Oshxonada (${provider.kitchenOrders.length})'),
                        _buildStatusTab('ready', 'Tayyor'),
                        _buildStatusTab('delivered', 'Yetkazildi'),
                        _buildStatusTab('cancelled', 'Bekor qilingan'),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),

            // Orders List
            if (filteredOrders.isEmpty)
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(48),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: Colors.grey.shade200),
                ),
                child: const Column(
                  children: [
                    Icon(Icons.inbox_outlined, size: 48, color: Colors.grey),
                    SizedBox(height: 12),
                    Text('Ushbu filtr bo‘yicha buyurtmalar topilmadi', style: TextStyle(color: Colors.grey)),
                  ],
                ),
              )
            else
              ListView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: filteredOrders.length,
                itemBuilder: (context, index) {
                  final order = filteredOrders[index];
                  return _buildOrderCard(order, currencyFormat, provider);
                },
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildStatusTab(String statusId, String label, {bool isAlert = false}) {
    final isSelected = _selectedStatus == statusId;
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: ChoiceChip(
        label: Text(label, style: TextStyle(fontSize: 12, fontWeight: isSelected ? FontWeight.bold : FontWeight.normal, color: isSelected ? Colors.white : (isAlert ? const Color(0xFFDC2626) : Colors.black87))),
        selected: isSelected,
        selectedColor: isAlert && !isSelected ? const Color(0xFFFEE2E2) : const Color(0xFF0F172A),
        onSelected: (_) => setState(() => _selectedStatus = statusId),
      ),
    );
  }

  Widget _buildOrderCard(CateringOrder order, NumberFormat fmt, CateringProvider provider) {
    Color statusBg;
    Color statusFg;
    String statusLabel;

    switch (order.status) {
      case 'confirmed':
        statusBg = const Color(0xFFECFDF5);
        statusFg = const Color(0xFF059669);
        statusLabel = 'Tasdiqlangan';
        break;
      case 'in_preparation':
        statusBg = const Color(0xFFFFFBEB);
        statusFg = const Color(0xFFD97706);
        statusLabel = 'Oshxonada tayyorlanmoqda';
        break;
      case 'ready':
        statusBg = const Color(0xFFEEF2FF);
        statusFg = const Color(0xFF4F46E5);
        statusLabel = 'Tayyor (Kuryer kutilmoqda)';
        break;
      case 'delivered':
        statusBg = const Color(0xFFF1F5F9);
        statusFg = const Color(0xFF475569);
        statusLabel = 'Mijozga yetkazildi';
        break;
      case 'cancelled':
        statusBg = const Color(0xFFFEF2F2);
        statusFg = const Color(0xFFDC2626);
        statusLabel = 'Bekor qilingan';
        break;
      default:
        statusBg = const Color(0xFFFEF2F2);
        statusFg = const Color(0xFFDC2626);
        statusLabel = 'Yangi (Tasdiqlash kerak)';
    }

    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: Colors.grey.shade200),
      ),
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Top Bar: Order ID, Source, Status, and Event time
            Row(
              mainAxisAlignment: MainAxisAlignment.between,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(
                        color: const Color(0xFF0F172A),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        order.orderNumber,
                        style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 12),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(
                        color: order.source == 'telegram' ? const Color(0xFFE0F2FE) : const Color(0xFFF1F5F9),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Row(
                        children: [
                          Icon(
                            order.source == 'telegram' ? Icons.send : Icons.phone,
                            size: 13,
                            color: order.source == 'telegram' ? const Color(0xFF0284C7) : const Color(0xFF475569),
                          ),
                          const SizedBox(width: 4),
                          Text(
                            order.source.toUpperCase(),
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.bold,
                              color: order.source == 'telegram' ? const Color(0xFF0284C7) : const Color(0xFF475569),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: statusBg,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: statusFg.withOpacity(0.2)),
                  ),
                  child: Text(
                    statusLabel,
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: statusFg),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),

            // Client and Delivery Info
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  flex: 3,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        order.client.name,
                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Color(0xFF0F172A)),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${order.client.phone} ${order.client.companyName != null ? "• ${order.client.companyName}" : ""}',
                        style: TextStyle(fontSize: 12, color: Colors.grey.shade600),
                      ),
                    ],
                  ),
                ),
                Expanded(
                  flex: 3,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          const Icon(Icons.calendar_today, size: 14, color: Colors.grey),
                          const SizedBox(width: 6),
                          Text(
                            '${order.eventDate} • ${order.eventTime}',
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold),
                          ),
                        ],
                      ),
                      const SizedBox(height: 2),
                      Row(
                        children: [
                          const Icon(Icons.location_on_outlined, size: 14, color: Colors.grey),
                          const SizedBox(width: 6),
                          Expanded(
                            child: Text(
                              order.deliveryAddress,
                              style: TextStyle(fontSize: 12, color: Colors.grey.shade600),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),

            // AI raw message if present
            if (order.aiParsedRawMessage != null) ...[
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: const Color(0xFFF8FAFC),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: Colors.grey.shade300),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.auto_awesome, size: 15, color: Color(0xFF6366F1)),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'AI qabul qilgan xabar: "${order.aiParsedRawMessage}"',
                        style: const TextStyle(fontSize: 11.5, fontStyle: FontStyle.italic, color: Color(0xFF334155)),
                      ),
                    ),
                  ],
                ),
              ),
            ],

            const SizedBox(height: 14),
            const Divider(),

            // Items breakdown
            ...order.items.map(
              (item) => Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.between,
                  children: [
                    Text(
                      '${item.portions}× ${item.dishName}',
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                    ),
                    Text(
                      '${fmt.format(item.totalPrice)} so‘m',
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 10),

            // Bottom Financials and Action Buttons
            Row(
              mainAxisAlignment: MainAxisAlignment.between,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Jami: ${fmt.format(order.finalAmount)} so‘m (${order.totalPortions} porsiya)',
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFFE11D48)),
                    ),
                    Row(
                      children: [
                        Text(
                          'To‘lov: ${order.payment.method.toUpperCase()} • ',
                          style: TextStyle(fontSize: 11, color: Colors.grey.shade600),
                        ),
                        if (order.payment.debtAmount > 0)
                          Text(
                            'Qarz: ${fmt.format(order.payment.debtAmount)} so‘m',
                            style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Colors.red),
                          )
                        else
                          const Text('To‘liq to‘langan', style: TextStyle(fontSize: 11, color: Color(0xFF10B981))),
                      ],
                    ),
                  ],
                ),

                // Dynamic Action Buttons
                Row(
                  children: [
                    if (order.status == 'review_pending' || order.status == 'draft')
                      ElevatedButton(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFF10B981),
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                        ),
                        onPressed: () => provider.approveOrder(order),
                        child: const Text('Tasdiqlash', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                      ),
                    if (order.status == 'confirmed')
                      ElevatedButton(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFFF59E0B),
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                        ),
                        onPressed: () => provider.updateOrderStatus(order.id, 'in_preparation'),
                        child: const Text('Oshxonada boshlash', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                      ),
                    if (order.status == 'in_preparation')
                      ElevatedButton(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFF6366F1),
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                        ),
                        onPressed: () => provider.updateOrderStatus(order.id, 'ready'),
                        child: const Text('Tayyor deb belgilash', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                      ),
                    if (order.status == 'ready')
                      ElevatedButton(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFF059669),
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                        ),
                        onPressed: () => provider.updateOrderStatus(order.id, 'delivered'),
                        child: const Text('Yetkazildi deb belgilash', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                      ),
                  ],
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
