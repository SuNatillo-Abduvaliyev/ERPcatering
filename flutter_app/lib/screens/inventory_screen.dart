// ==============================================================================
// OMBOR VA XOMASHYO EKRANI (InventoryScreen)
// - Mahsulotlar qoldig'i, xavfsiz minimal chegara (minStockAlert) grafigi
// - FIFO yaroqlilik muddati yaqinlashgan mahsulotlarni ajratib ko'rsatish
// - Kirim / Chiqim va yangi xomashyo qo'shish funksiyalari
// ==============================================================================
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';
import '../providers/catering_provider.dart';
import '../models/inventory_item.dart';
import '../widgets/stock_transaction_dialog.dart';

class InventoryScreen extends StatefulWidget {
  const InventoryScreen({super.key});

  @override
  State<InventoryScreen> createState() => _InventoryScreenState();
}

class _InventoryScreenState extends State<InventoryScreen> {
  String _selectedCategory = 'all';
  String _searchQuery = '';

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<CateringProvider>();
    final NumberFormat currencyFormat = NumberFormat('#,###', 'uz_UZ');

    // Filter items
    final filteredItems = provider.inventory.where((item) {
      final matchesCat = _selectedCategory == 'all' || item.category == _selectedCategory;
      final matchesSearch = item.name.toLowerCase().contains(_searchQuery.toLowerCase());
      return matchesCat && matchesSearch;
    }).toList();

    // Calculate total valuation
    final totalInventoryValuation = provider.inventory.fold(
      0.0,
      (sum, item) => sum + (item.currentStock * item.avgPurchasePrice),
    );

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
                      'Ombor va Xomashyo Boshqaruvi',
                      style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Kirim-chiqim operatsiyalari, minimal qoldiq nazorati va o‘rtacha tannarx hisobi',
                      style: TextStyle(fontSize: 13, color: Colors.grey.shade600),
                    ),
                  ],
                ),
                Wrap(
                  spacing: 10,
                  children: [
                    ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF10B981),
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                      ),
                      onPressed: () => showDialog(
                        context: context,
                        builder: (_) => const StockTransactionDialog(isReceipt: true),
                      ),
                      icon: const Icon(Icons.add_box_outlined, size: 18),
                      label: const Text('Kirim Qilish', style: TextStyle(fontWeight: FontWeight.bold)),
                    ),
                    ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFFEF4444),
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                      ),
                      onPressed: () => showDialog(
                        context: context,
                        builder: (_) => const StockTransactionDialog(isReceipt: false),
                      ),
                      icon: const Icon(Icons.remove_circle_outline, size: 18),
                      label: const Text('Chiqim Qilish (Sarf)', style: TextStyle(fontWeight: FontWeight.bold)),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 20),

            // Top Summary Cards
            LayoutBuilder(
              builder: (context, constraints) {
                final isWide = constraints.maxWidth > 800;
                return Row(
                  children: [
                    Expanded(
                      child: _buildSummaryCard(
                        'Jami Mahsulotlar',
                        '${provider.inventory.length} turdagi',
                        'Barcha ombor pozitsiyalari',
                        Icons.category_outlined,
                        const Color(0xFF6366F1),
                        const Color(0xFFEEF2FF),
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: _buildSummaryCard(
                        'Minimal Chegara Ogohlantirishlari',
                        '${provider.deficitItems.length} ta defitsit',
                        'Xarid talab qilinadi',
                        Icons.warning_amber_rounded,
                        const Color(0xFFEF4444),
                        const Color(0xFFFEF2F2),
                      ),
                    ),
                    if (isWide) ...[
                      const SizedBox(width: 14),
                      Expanded(
                        child: _buildSummaryCard(
                          'Umumiy Ombor Qiymati',
                          '${currencyFormat.format(totalInventoryValuation)} so‘m',
                          'O‘rtacha kirim narxida',
                          Icons.account_balance_outlined,
                          const Color(0xFF10B981),
                          const Color(0xFFECFDF5),
                        ),
                      ),
                    ],
                  ],
                );
              },
            ),
            const SizedBox(height: 20),

            // Bar Chart Section: Stock Level vs Safety Stock Alert (min_stock_alert)
            _buildStockVsSafetyBarChart(filteredItems),
            const SizedBox(height: 20),

            // Filter & Search Bar
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: Colors.grey.shade200),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          decoration: InputDecoration(
                            hintText: 'Xomashyo nomi bo‘yicha qidirish...',
                            prefixIcon: const Icon(Icons.search, size: 20),
                            isDense: true,
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                          ),
                          onChanged: (val) => setState(() => _searchQuery = val),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  // Category chips
                  Wrap(
                    spacing: 8,
                    children: [
                      _buildCategoryChip('all', 'Barchasi (${provider.inventory.length})'),
                      _buildCategoryChip('meat', 'Go‘sht mahsulotlari'),
                      _buildCategoryChip('grains', 'Donli & Dukkakli'),
                      _buildCategoryChip('vegetables', 'Sabzavotlar'),
                      _buildCategoryChip('oil', 'Yog‘lar'),
                      _buildCategoryChip('spices', 'Ziravorlar'),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            // Products Grid / Table
            Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: Colors.grey.shade200),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.all(16),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.between,
                      children: [
                        Text(
                          'Xomashyolar Ro‘yxati (${filteredItems.length})',
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Color(0xFF0F172A)),
                        ),
                        Text(
                          'Oxirgi yangilanish: bugun',
                          style: TextStyle(fontSize: 12, color: Colors.grey.shade500),
                        ),
                      ],
                    ),
                  ),
                  const Divider(height: 1),
                  if (filteredItems.isEmpty)
                    const Padding(
                      padding: EdgeInsets.all(32),
                      child: Center(
                        child: Text(
                          'Omborda mahsulotlar topilmadi. «Kirim Qilish» yoki veb-panel orqali mahsulot kiriting.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: Colors.grey, fontSize: 13),
                        ),
                      ),
                    )
                  else
                  ListView.separated(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    itemCount: filteredItems.length,
                    separatorBuilder: (_, __) => const Divider(height: 1),
                    itemBuilder: (context, index) {
                      final item = filteredItems[index];
                      final isLow = item.isDeficit;
                      final totalVal = item.currentStock * item.avgPurchasePrice;

                      return Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                        child: Row(
                          children: [
                            Container(
                              width: 36,
                              height: 36,
                              decoration: BoxDecoration(
                                color: isLow ? const Color(0xFFFEE2E2) : const Color(0xFFF1F5F9),
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Icon(
                                isLow ? Icons.warning_amber_rounded : Icons.inventory_2,
                                size: 18,
                                color: isLow ? const Color(0xFFEF4444) : const Color(0xFF64748B),
                              ),
                            ),
                            const SizedBox(width: 14),
                            Expanded(
                              flex: 3,
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Text(
                                        item.name,
                                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13.5, color: Color(0xFF0F172A)),
                                      ),
                                      if (isLow) ...[
                                        const SizedBox(width: 8),
                                        Container(
                                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                                          decoration: BoxDecoration(
                                            color: const Color(0xFFFEF2F2),
                                            borderRadius: BorderRadius.circular(4),
                                            border: Border.all(color: const Color(0xFFFECACA)),
                                          ),
                                          child: const Text('Defitsit', style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Color(0xFFDC2626))),
                                        ),
                                      ],
                                    ],
                                  ),
                                  const SizedBox(height: 3),
                                  Text(
                                    'Kategoriya: ${item.category} • Kirim: ${item.lastReceivedAt ?? "Kiritilmagan"}${item.expiryDate != null ? " • Muddat: ${item.expiryDate}" : ""}',
                                    style: TextStyle(
                                      fontSize: 11,
                                      color: item.needsUrgentFifoUse ? const Color(0xFFB45309) : Colors.grey.shade500,
                                      fontWeight: item.needsUrgentFifoUse ? FontWeight.w600 : FontWeight.normal,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            Expanded(
                              flex: 2,
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    '${item.currentStock} ${item.unit}',
                                    style: TextStyle(
                                      fontWeight: FontWeight.bold,
                                      fontSize: 14,
                                      color: isLow ? const Color(0xFFDC2626) : const Color(0xFF0F172A),
                                    ),
                                  ),
                                  Text('Minimal: ${item.minThreshold} ${item.unit}', style: TextStyle(fontSize: 11, color: Colors.grey.shade500)),
                                ],
                              ),
                            ),
                            Expanded(
                              flex: 2,
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.end,
                                children: [
                                  Text(
                                    '${currencyFormat.format(item.avgPurchasePrice)} so‘m',
                                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Color(0xFF0F172A)),
                                  ),
                                  Text('Jami: ${currencyFormat.format(totalVal)} so‘m', style: TextStyle(fontSize: 11, color: Colors.grey.shade600)),
                                ],
                              ),
                            ),
                            const SizedBox(width: 14),
                            // Quick buttons
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                IconButton(
                                  tooltip: 'Kirim qilish',
                                  icon: const Icon(Icons.add_circle_outline, color: Color(0xFF10B981), size: 20),
                                  onPressed: () => showDialog(
                                    context: context,
                                    builder: (_) => StockTransactionDialog(isReceipt: true, initialItemId: item.id),
                                  ),
                                ),
                                IconButton(
                                  tooltip: 'Chiqim qilish',
                                  icon: const Icon(Icons.remove_circle_outline, color: Color(0xFFEF4444), size: 20),
                                  onPressed: () => showDialog(
                                    context: context,
                                    builder: (_) => StockTransactionDialog(isReceipt: false, initialItemId: item.id),
                                  ),
                                ),
                              ],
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

  Widget _buildSummaryCard(String title, String value, String subtitle, IconData icon, Color color, Color bg) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: Colors.grey.shade200),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(10)),
            child: Icon(icon, color: color, size: 22),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: TextStyle(fontSize: 11.5, color: Colors.grey.shade600)),
                const SizedBox(height: 3),
                Text(value, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
                Text(subtitle, style: TextStyle(fontSize: 10.5, color: Colors.grey.shade500)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCategoryChip(String catId, String label) {
    final isSelected = _selectedCategory == catId;
    return ChoiceChip(
      label: Text(label, style: TextStyle(fontSize: 11.5, color: isSelected ? Colors.white : Colors.black87)),
      selected: isSelected,
      selectedColor: const Color(0xFF0F172A),
      onSelected: (_) => setState(() => _selectedCategory = catId),
    );
  }

  Widget _buildStockVsSafetyBarChart(List<InventoryItem> items) {
    if (items.isEmpty) return const SizedBox.shrink();

    return Container(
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
                  Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: const Color(0xFFEEF2FF),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: const Icon(Icons.bar_chart_rounded, color: Color(0xFF6366F1), size: 22),
                  ),
                  const SizedBox(width: 12),
                  const Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Qoldiqlar Darajasi va Xavfsiz Zahira (min_stock_alert) Tahlili',
                        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Color(0xFF0F172A)),
                      ),
                      SizedBox(height: 2),
                      Text(
                        'Mavjud qoldiq, xavfsiz chegara va farq (kamomad yoki profitsit) solishtirmasi',
                        style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                      ),
                    ],
                  ),
                ],
              ),
              // Legend
              Wrap(
                spacing: 16,
                children: [
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(width: 10, height: 10, decoration: BoxDecoration(color: const Color(0xFF10B981), borderRadius: BorderRadius.circular(2))),
                      const SizedBox(width: 6),
                      const Text('Joriy qoldiq (Yetarli)', style: TextStyle(fontSize: 11.5, color: Color(0xFF64748B))),
                    ],
                  ),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(width: 10, height: 10, decoration: BoxDecoration(color: const Color(0xFFEF4444), borderRadius: BorderRadius.circular(2))),
                      const SizedBox(width: 6),
                      const Text('Joriy qoldiq (Defitsit)', style: TextStyle(fontSize: 11.5, color: Color(0xFF64748B))),
                    ],
                  ),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(width: 10, height: 10, decoration: BoxDecoration(color: const Color(0xFF94A3B8), borderRadius: BorderRadius.circular(2))),
                      const SizedBox(width: 6),
                      const Text('Xavfsiz chegara (min)', style: TextStyle(fontSize: 11.5, color: Color(0xFF64748B))),
                    ],
                  ),
                ],
              ),
            ],
          ),
          const SizedBox(height: 20),
          // Scrollable horizontal bar comparison
          SizedBox(
            height: 200,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(width: 20),
              itemBuilder: (context, idx) {
                final item = items[idx];
                final isDeficit = item.isDeficit;
                final diff = item.currentStock - item.minStockAlert;
                final maxVal = [item.currentStock, item.minStockAlert].reduce((a, b) => a > b ? a : b) * 1.3;
                final curHeight = maxVal > 0 ? (item.currentStock / maxVal) * 110 : 10.0;
                final minHeight = maxVal > 0 ? (item.minStockAlert / maxVal) * 110 : 10.0;

                return Container(
                  width: 90,
                  padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
                  decoration: BoxDecoration(
                    color: isDeficit ? const Color(0xFFFEF2F2).withOpacity(0.5) : const Color(0xFFF8FAFC),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: isDeficit ? const Color(0xFFFECACA) : Colors.grey.shade200),
                  ),
                  child: Column(
                    children: [
                      // Delta indicator
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: isDeficit ? const Color(0xFFFEE2E2) : const Color(0xFFDCFCE7),
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: Text(
                          diff > 0 ? '+${diff.toStringAsFixed(1)}' : diff.toStringAsFixed(1),
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.bold,
                            color: isDeficit ? const Color(0xFFB91C1C) : const Color(0xFF15803D),
                          ),
                        ),
                      ),
                      const Spacer(),
                      // Bars side-by-side
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          // Current stock bar
                          Column(
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: [
                              Text(
                                '${item.currentStock.toInt()}',
                                style: TextStyle(
                                  fontSize: 9,
                                  fontWeight: FontWeight.bold,
                                  color: isDeficit ? const Color(0xFFDC2626) : const Color(0xFF059669),
                                ),
                              ),
                              const SizedBox(height: 2),
                              Container(
                                width: 18,
                                height: curHeight.clamp(6.0, 110.0),
                                decoration: BoxDecoration(
                                  color: isDeficit ? const Color(0xFFEF4444) : const Color(0xFF10B981),
                                  borderRadius: const BorderRadius.vertical(top: Radius.circular(4)),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(width: 6),
                          // Min stock bar
                          Column(
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: [
                              Text(
                                '${item.minStockAlert.toInt()}',
                                style: const TextStyle(fontSize: 9, color: Color(0xFF64748B)),
                              ),
                              const SizedBox(height: 2),
                              Container(
                                width: 18,
                                height: minHeight.clamp(6.0, 110.0),
                                decoration: const BoxDecoration(
                                  color: Color(0xFF94A3B8),
                                  borderRadius: BorderRadius.vertical(top: Radius.circular(4)),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      // Item name
                      Text(
                        item.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                      ),
                      Text(
                        '(${item.unit})',
                        style: const TextStyle(fontSize: 9, color: Color(0xFF94A3B8)),
                      ),
                    ],
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

