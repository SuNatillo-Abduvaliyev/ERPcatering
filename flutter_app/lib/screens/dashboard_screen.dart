// ==============================================================================
// BOSHQARUV PANELI (DashboardScreen)
// - Admin, Menejer va Oshpaz uchun real-vaqtli KPI ko'rsatkichlari
// - AI Nazorat Zanjiri: unutib qoldirilgan menyu, to'lov, sarf va FIFO muddatlar
// - Jonli buyurtmalar va ombor defitsiti ogohlantirishlari
// ==============================================================================
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';
import '../providers/catering_provider.dart';
import '../models/order.dart';
import '../models/inventory_item.dart';
import '../widgets/new_order_dialog.dart';
import '../widgets/stock_transaction_dialog.dart';

class DashboardScreen extends StatelessWidget {
  final Function(int)? onNavigateToTab;

  const DashboardScreen({super.key, this.onNavigateToTab});

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<CateringProvider>();
    final NumberFormat currencyFormat = NumberFormat('#,###', 'uz_UZ');

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Welcome & Title banner
            Row(
              mainAxisAlignment: MainAxisAlignment.between,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Boshqaruv Paneli & Umumiy Holat',
                      style: TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF0F172A),
                        letterSpacing: -0.5,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Bugun: ${DateFormat('dd MMMM, yyyy', 'uz_UZ').format(DateTime.now())} • Real vaqt rejimida yangilanmoqda',
                      style: TextStyle(fontSize: 13, color: Colors.grey.shade600),
                    ),
                  ],
                ),
                Wrap(
                  spacing: 10,
                  children: [
                    ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFFE11D48),
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                      ),
                      onPressed: () => showDialog(
                        context: context,
                        builder: (_) => const NewOrderDialog(),
                      ),
                      icon: const Icon(Icons.add_shopping_cart, size: 18),
                      label: const Text('Yangi Buyurtma', style: TextStyle(fontWeight: FontWeight.bold)),
                    ),
                    OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(
                        foregroundColor: const Color(0xFF0F172A),
                        side: BorderSide(color: Colors.grey.shade300),
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                        backgroundColor: Colors.white,
                      ),
                      onPressed: () => showDialog(
                        context: context,
                        builder: (_) => const StockTransactionDialog(isReceipt: true),
                      ),
                      icon: const Icon(Icons.add_box_outlined, size: 18, color: Color(0xFF10B981)),
                      label: const Text('Omborga Kirim'),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 20),

            // AI Nazorat Zanjiri (Real vaqtda unutilgan vazifa va xatoliklarni ko'rsatadi)
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFFEEF2FF), Color(0xFFE0E7FF)],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFC7D2FE)),
              ),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: const Color(0xFF6366F1),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: const Icon(Icons.auto_awesome, color: Colors.white, size: 22),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          provider.erpAlerts.isEmpty
                              ? 'AI Nazorat Zanjiri: Barcha jarayonlar joyida'
                              : 'AI Nazorat Eslatmasi (${provider.erpAlerts.length} ta vazifa)',
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14, color: Color(0xFF1E1B4B)),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          provider.erpAlerts.isEmpty
                              ? 'Bugungi buyurtmalar, ombor yaroqlilik muddatlari va kassa hisobotlari nazorat ostida.'
                              : '${provider.erpAlerts.first.title} — ${provider.erpAlerts.first.description}',
                          style: TextStyle(fontSize: 12.5, color: Colors.grey.shade800),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF4F46E5),
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                    ),
                    onPressed: () => onNavigateToTab?.call(5), // AI Prognoz tab
                    child: const Text('Prognozni Ko‘rish', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),

            // Top Metrics Grid
            LayoutBuilder(
              builder: (context, constraints) {
                final isWide = constraints.maxWidth > 900;
                return GridView.count(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  crossAxisCount: isWide ? 4 : 2,
                  crossAxisSpacing: 14,
                  mainAxisSpacing: 14,
                  childAspectRatio: isWide ? 2.1 : 1.7,
                  children: [
                    _buildKpiCard(
                      title: 'Bugungi Reja Porsiya',
                      value: '${provider.totalPortionsToday} ta',
                      subtitle: '${provider.orders.length} ta umumiy buyurtma',
                      icon: Icons.dinner_dining,
                      color: const Color(0xFF6366F1),
                      bg: const Color(0xFFEEF2FF),
                    ),
                    _buildKpiCard(
                      title: 'Kutilayotgan Tushum',
                      value: '${currencyFormat.format(provider.totalRevenue)} so‘m',
                      subtitle: 'Bugungi tasdiqlangan',
                      icon: Icons.payments,
                      color: const Color(0xFF10B981),
                      bg: const Color(0xFFECFDF5),
                    ),
                    _buildKpiCard(
                      title: 'Tekshiruvdagi Buyurtmalar',
                      value: '${provider.pendingOrders.length} ta',
                      subtitle: 'Telegram / Instagram AI orqali',
                      icon: Icons.mark_chat_unread,
                      color: const Color(0xFFF59E0B),
                      bg: const Color(0xFFFFFBEB),
                    ),
                    _buildKpiCard(
                      title: 'Kam Qolgan Mahsulotlar',
                      value: '${provider.deficitItems.length} ta',
                      subtitle: 'Ombor defitsit xavfi',
                      icon: Icons.warning_amber_rounded,
                      color: const Color(0xFFEF4444),
                      bg: const Color(0xFFFEF2F2),
                    ),
                  ],
                );
              },
            ),
            const SizedBox(height: 24),

            // Main Content: Left Orders Feed (8 col), Right Inventory Deficits (4 col)
            LayoutBuilder(
              builder: (context, constraints) {
                final isWide = constraints.maxWidth > 1000;
                return Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Orders Stream
                    Expanded(
                      flex: isWide ? 7 : 12,
                      child: Container(
                        padding: const EdgeInsets.all(20),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: Colors.grey.shade200),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.between,
                              children: [
                                Row(
                                  children: [
                                    const Text(
                                      'Jonli Buyurtmalar Oqimi',
                                      style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: Color(0xFF0F172A)),
                                    ),
                                    const SizedBox(width: 8),
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFFF1F5F9),
                                        borderRadius: BorderRadius.circular(6),
                                      ),
                                      child: Text(
                                        '${provider.orders.length} ta',
                                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFF64748B)),
                                      ),
                                    ),
                                  ],
                                ),
                                TextButton(
                                  onPressed: () => onNavigateToTab?.call(4), // Orders tab
                                  child: const Text('Barchasini ko‘rish →', style: TextStyle(fontSize: 12, color: Color(0xFFE11D48))),
                                ),
                              ],
                            ),
                            const Divider(height: 20),
                            if (provider.orders.isEmpty)
                              const Padding(
                                padding: EdgeInsets.all(32),
                                child: Center(child: Text('Hozircha buyurtmalar yo‘q', style: TextStyle(color: Colors.grey))),
                              )
                            else
                              ListView.separated(
                                shrinkWrap: true,
                                physics: const NeverScrollableScrollPhysics(),
                                itemCount: provider.orders.take(6).length,
                                separatorBuilder: (_, __) => const Divider(height: 1),
                                itemBuilder: (context, index) {
                                  final order = provider.orders[index];
                                  return _buildOrderRow(context, order, currencyFormat, provider);
                                },
                              ),
                          ],
                        ),
                      ),
                    ),

                    if (isWide) const SizedBox(width: 20),

                    // Right Side: Inventory Deficits & System Status
                    if (isWide)
                      Expanded(
                        flex: 5,
                        child: Column(
                          children: [
                            // Stock Alert Card
                            Container(
                              padding: const EdgeInsets.all(20),
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(color: Colors.grey.shade200),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.between,
                                    children: [
                                      const Row(
                                        children: [
                                          Icon(Icons.inventory_2_outlined, size: 18, color: Color(0xFFE11D48)),
                                          SizedBox(width: 6),
                                          Text(
                                            'Ombor Ogohlantirishlari',
                                            style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Color(0xFF0F172A)),
                                          ),
                                        ],
                                      ),
                                      TextButton(
                                        onPressed: () => onNavigateToTab?.call(3), // Inventory
                                        child: const Text('Omborga o‘tish', style: TextStyle(fontSize: 11, color: Color(0xFF6366F1))),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 8),
                                  if (provider.deficitItems.isEmpty)
                                    const Padding(
                                      padding: EdgeInsets.symmetric(vertical: 20),
                                      child: Center(
                                        child: Text(
                                          'Barcha xomashyo yetarli darajada',
                                          style: TextStyle(color: Color(0xFF10B981), fontSize: 12),
                                        ),
                                      ),
                                    )
                                  else
                                    ...provider.deficitItems.map((item) => _buildDeficitItem(item, currencyFormat)),
                                ],
                              ),
                            ),
                            const SizedBox(height: 16),

                            // Quick Integration status
                            Container(
                              padding: const EdgeInsets.all(18),
                              decoration: BoxDecoration(
                                color: const Color(0xFF0F172A),
                                borderRadius: BorderRadius.circular(16),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                    'Bot va Sun’iy Intellekt Holati',
                                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14, color: Colors.white),
                                  ),
                                  const SizedBox(height: 12),
                                  _buildBotStatusRow('Telegram Bot:', '@OsiyoDeliveryBot', true),
                                  const SizedBox(height: 8),
                                  _buildBotStatusRow('Gemini AI Dvigateli:', 'Gemini 2.5 Flash', true),
                                  const SizedBox(height: 8),
                                  _buildBotStatusRow('Cloud Firestore:', 'Jonli Ulanish', true),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                );
              },
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildKpiCard({
    required String title,
    required String value,
    required String subtitle,
    required IconData icon,
    required Color color,
    required Color bg,
  }) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: Colors.grey.shade200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.between,
            children: [
              Text(title, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Colors.grey.shade600)),
              Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(8)),
                child: Icon(icon, color: color, size: 18),
              ),
            ],
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                value,
                style: const TextStyle(fontSize: 19, fontWeight: FontWeight.bold, color: Color(0xFF0F172A), letterSpacing: -0.5),
              ),
              const SizedBox(height: 2),
              Text(subtitle, style: TextStyle(fontSize: 11, color: Colors.grey.shade500)),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildOrderRow(BuildContext context, CateringOrder order, NumberFormat fmt, CateringProvider provider) {
    Color statusColor;
    String statusText;
    switch (order.status) {
      case 'confirmed':
        statusColor = const Color(0xFF10B981);
        statusText = 'Tasdiqlangan';
        break;
      case 'in_preparation':
        statusColor = const Color(0xFFF59E0B);
        statusText = 'Oshxonada';
        break;
      case 'ready':
        statusColor = const Color(0xFF6366F1);
        statusText = 'Tayyor';
        break;
      case 'delivered':
        statusColor = const Color(0xFF059669);
        statusText = 'Yetkazildi';
        break;
      default:
        statusColor = const Color(0xFFE11D48);
        statusText = 'Kutilmoqda';
    }

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(9),
            decoration: BoxDecoration(
              color: const Color(0xFFF8FAFC),
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: Colors.grey.shade200),
            ),
            child: Icon(
              order.source == 'telegram' ? Icons.send : Icons.shopping_bag_outlined,
              size: 16,
              color: order.source == 'telegram' ? const Color(0xFF0088CC) : const Color(0xFF0F172A),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text(
                      order.client.name,
                      style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Color(0xFF0F172A)),
                    ),
                    if (order.client.isCorporate) ...[
                      const SizedBox(width: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                        decoration: BoxDecoration(color: const Color(0xFFF1F5F9), borderRadius: BorderRadius.circular(4)),
                        child: const Text('Kompaniya', style: TextStyle(fontSize: 10, color: Color(0xFF475569))),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  '${order.totalPortions} porsiya • ${order.orderNumber} • ${order.eventTime}',
                  style: TextStyle(fontSize: 11, color: Colors.grey.shade500),
                ),
              ],
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(
                '${fmt.format(order.finalAmount)} so‘m',
                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Color(0xFF0F172A)),
              ),
              const SizedBox(height: 2),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: statusColor.withOpacity(0.12),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(
                  statusText,
                  style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: statusColor),
                ),
              ),
            ],
          ),
          const SizedBox(width: 12),
          if (order.status == 'review_pending' || order.status == 'draft')
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF10B981),
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                minimumSize: Size.zero,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(6)),
              ),
              onPressed: () => provider.approveOrder(order),
              child: const Text('Tasdiqlash', style: TextStyle(fontSize: 11)),
            ),
        ],
      ),
    );
  }

  Widget _buildDeficitItem(InventoryItem item, NumberFormat fmt) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: const Color(0xFFFEF2F2),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: const Color(0xFFFECACA)),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.between,
        children: [
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                item.name,
                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12.5, color: Color(0xFF991B1B)),
              ),
              Text(
                'Qoldiq: ${item.currentStock} ${item.unit} (Min: ${item.minThreshold} ${item.unit})',
                style: const TextStyle(fontSize: 11, color: Color(0xFFB91C1C)),
              ),
            ],
          ),
          const Icon(Icons.error_outline, color: Color(0xFFDC2626), size: 18),
        ],
      ),
    );
  }

  Widget _buildBotStatusRow(String label, String value, bool isOnline) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.between,
      children: [
        Text(label, style: const TextStyle(fontSize: 12, color: Colors.white70)),
        Row(
          children: [
            Container(
              width: 7,
              height: 7,
              decoration: BoxDecoration(
                color: isOnline ? const Color(0xFF10B981) : Colors.red,
                shape: BoxShape.circle,
              ),
            ),
            const SizedBox(width: 6),
            Text(value, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.white)),
          ],
        ),
      ],
    );
  }
}
