// ==============================================================================
// KASSA VA MOLIYA EKRANI (FinanceScreen)
// - Faqat Admin va Menejer rollari uchun ochiq (Oshpaz uchun yopiq - RBAC)
// - Sof kassa balansi, kirim-chiqim jurnali va mijozlar nasiya/qarz daftari
// ==============================================================================
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';
import '../providers/catering_provider.dart';
import '../models/finance.dart';

class FinanceScreen extends StatelessWidget {
  const FinanceScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<CateringProvider>();
    final NumberFormat currencyFormat = NumberFormat('#,###', 'uz_UZ');

    // Role check: Chef has no access to finance
    if (provider.currentRole == UserRole.chef) {
      return Scaffold(
        backgroundColor: const Color(0xFFF8FAFC),
        body: Center(
          child: Container(
            padding: const EdgeInsets.all(32),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: Colors.grey.shade200),
            ),
            child: const Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.lock_outline, size: 48, color: Colors.grey),
                SizedBox(height: 12),
                Text(
                  'Kassa va Moliya moduli cheklangan',
                  style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                ),
                SizedBox(height: 4),
                Text(
                  'Ushbu modul faqat Admin va Menejer ruxsatiga ega foydalanuvchilar uchun ochiq.',
                  style: TextStyle(color: Colors.grey, fontSize: 12),
                ),
              ],
            ),
          ),
        ),
      );
    }

    final debtorOrders = provider.orders.where((o) => o.payment.debtAmount > 0).toList();

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Page Header
            Row(
              mainAxisAlignment: MainAxisAlignment.between,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Kassa va Moliya Boshqaruvi',
                      style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Kirim-chiqimlar, to‘lov turlari taqsimoti va mijozlar qarzdorlik daftari',
                      style: TextStyle(fontSize: 13, color: Colors.grey.shade600),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 20),

            // Financial Summary Cards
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
                    _buildFinanceCard(
                      'Sof Kassa Balansi',
                      '${currencyFormat.format(provider.cashBalance)} so‘m',
                      'Barcha amaldagi qoldiq',
                      Icons.account_balance_wallet,
                      const Color(0xFF10B981),
                      const Color(0xFFECFDF5),
                    ),
                    _buildFinanceCard(
                      'Bugungi Jami Tushum',
                      '${currencyFormat.format(provider.totalRevenue)} so‘m',
                      'Barcha tasdiqlangan buyurtmalar',
                      Icons.trending_up,
                      const Color(0xFF6366F1),
                      const Color(0xFFEEF2FF),
                    ),
                    _buildFinanceCard(
                      'Mijozlar Nasiya Qarzi',
                      '${currencyFormat.format(provider.totalDebt)} so‘m',
                      '${debtorOrders.length} ta qarzdor buyurtma',
                      Icons.warning_amber_rounded,
                      const Color(0xFFEF4444),
                      const Color(0xFFFEF2F2),
                    ),
                    _buildFinanceCard(
                      'Operatsiyalar Soni',
                      '${provider.transactions.length} ta',
                      'Bugungi tranzaksiyalar',
                      Icons.receipt_long,
                      const Color(0xFF0F172A),
                      const Color(0xFFF1F5F9),
                    ),
                  ],
                );
              },
            ),
            const SizedBox(height: 24),

            // Debtor Clients Ledger (Mijozlar Qarzdorlik Daftari)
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
                      Row(
                        children: [
                          const Icon(Icons.money_off, color: Color(0xFFEF4444), size: 20),
                          const SizedBox(width: 8),
                          const Text(
                            'Mijozlar Qarzdorlik Daftari (Nasiyalar)',
                            style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: Color(0xFF0F172A)),
                          ),
                          const SizedBox(width: 8),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                            decoration: BoxDecoration(color: const Color(0xFFFEF2F2), borderRadius: BorderRadius.circular(6)),
                            child: Text(
                              '${debtorOrders.length} ta',
                              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFFDC2626)),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),

                  if (debtorOrders.isEmpty)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 20),
                      child: Center(
                        child: Text('Hozirda qarzdorliklar mavjud emas', style: TextStyle(color: Color(0xFF10B981))),
                      ),
                    )
                  else
                    Table(
                      columnWidths: const {
                        0: FlexColumnWidth(2.5),
                        1: FlexColumnWidth(2),
                        2: FlexColumnWidth(2),
                        3: FlexColumnWidth(2),
                        4: FlexColumnWidth(2),
                      },
                      children: [
                        TableRow(
                          decoration: BoxDecoration(color: Colors.grey.shade50),
                          children: const [
                            Padding(padding: EdgeInsets.all(10), child: Text('Mijoz / Kompaniya', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                            Padding(padding: EdgeInsets.all(10), child: Text('Buyurtma ID', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                            Padding(padding: EdgeInsets.all(10), child: Text('Jami Summa', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                            Padding(padding: EdgeInsets.all(10), child: Text('Qarzdorlik', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                            Padding(padding: EdgeInsets.all(10), child: Text('Amal', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                          ],
                        ),
                        ...debtorOrders.map((order) {
                          return TableRow(
                            children: [
                              Padding(
                                padding: const EdgeInsets.all(10),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(order.client.name, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                                    Text(order.client.phone, style: TextStyle(fontSize: 11, color: Colors.grey.shade600)),
                                  ],
                                ),
                              ),
                              Padding(
                                padding: const EdgeInsets.all(10),
                                child: Text(order.orderNumber, style: const TextStyle(fontSize: 12.5)),
                              ),
                              Padding(
                                padding: const EdgeInsets.all(10),
                                child: Text('${currencyFormat.format(order.finalAmount)} so‘m', style: const TextStyle(fontSize: 12.5)),
                              ),
                              Padding(
                                padding: const EdgeInsets.all(10),
                                child: Text(
                                  '${currencyFormat.format(order.payment.debtAmount)} so‘m',
                                  style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Color(0xFFDC2626)),
                                ),
                              ),
                              Padding(
                                padding: const EdgeInsets.all(6),
                                child: ElevatedButton(
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: const Color(0xFF10B981),
                                    foregroundColor: Colors.white,
                                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                    minimumSize: Size.zero,
                                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(6)),
                                  ),
                                  onPressed: () => _showSettleDebtDialog(context, order, provider, currencyFormat),
                                  child: const Text('Qarzni Yopish', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                                ),
                              ),
                            ],
                          );
                        }),
                      ],
                    ),
                ],
              ),
            ),
            const SizedBox(height: 24),

            // Cash Transactions History (Kassa Kirim-Chiqim Jurnali)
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
                  const Text(
                    'Kassa Operatsiyalari Jurnali (Tranzaksiyalar)',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: Color(0xFF0F172A)),
                  ),
                  const SizedBox(height: 14),

                  ListView.separated(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    itemCount: provider.transactions.length,
                    separatorBuilder: (_, __) => const Divider(height: 1),
                    itemBuilder: (context, index) {
                      final tx = provider.transactions[index];
                      final isIncome = tx.type == 'order_income' || tx.type == 'debt_collection';

                      return Padding(
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        child: Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: isIncome ? const Color(0xFFECFDF5) : const Color(0xFFFEF2F2),
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Icon(
                                isIncome ? Icons.arrow_downward : Icons.arrow_upward,
                                size: 16,
                                color: isIncome ? const Color(0xFF10B981) : const Color(0xFFEF4444),
                              ),
                            ),
                            const SizedBox(width: 14),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    tx.description,
                                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Color(0xFF0F172A)),
                                  ),
                                  Text(
                                    '${tx.timestamp} • Bajardi: ${tx.performedBy} • Usul: ${tx.paymentMethod.toUpperCase()}',
                                    style: TextStyle(fontSize: 11, color: Colors.grey.shade500),
                                  ),
                                ],
                              ),
                            ),
                            Text(
                              '${isIncome ? "+" : "-"}${currencyFormat.format(tx.amount)} so‘m',
                              style: TextStyle(
                                fontWeight: FontWeight.bold,
                                fontSize: 13.5,
                                color: isIncome ? const Color(0xFF10B981) : const Color(0xFFEF4444),
                              ),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildFinanceCard(String title, String value, String subtitle, IconData icon, Color color, Color bg) {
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

  void _showSettleDebtDialog(BuildContext context, dynamic order, CateringProvider provider, NumberFormat fmt) {
    final controller = TextEditingController(text: order.payment.debtAmount.toStringAsFixed(0));
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('${order.client.name} qarzini yopish'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Buyurtma: ${order.orderNumber}'),
            Text('Umumiy qarzdorlik: ${fmt.format(order.payment.debtAmount)} so‘m', style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.red)),
            const SizedBox(height: 14),
            TextField(
              controller: controller,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'To‘lanayotgan summa (so‘m)', border: OutlineInputBorder()),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Bekor qilish')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF10B981), foregroundColor: Colors.white),
            onPressed: () {
              final amt = double.tryParse(controller.text.trim()) ?? 0;
              if (amt > 0) {
                provider.settleDebt(order.id, amt);
                Navigator.pop(ctx);
              }
            },
            child: const Text('To‘lovni Qabul Qilish'),
          ),
        ],
      ),
    );
  }
}
