// ==============================================================================
// OMBOR KIRIM / CHIQIM MODALI (StockTransactionDialog)
// Ombor bo'sh bo'lganda ilova to'xtab qolmasligi uchun xavfsiz tekshiruvlar
// va FIFO yaroqlilik muddatini kiritish maydoni qo'shilgan.
// ==============================================================================

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../providers/catering_provider.dart';

class StockTransactionDialog extends StatefulWidget {
  final bool isReceipt;
  final String? initialItemId;

  const StockTransactionDialog({
    super.key,
    required this.isReceipt,
    this.initialItemId,
  });

  @override
  State<StockTransactionDialog> createState() => _StockTransactionDialogState();
}

class _StockTransactionDialogState extends State<StockTransactionDialog> {
  final _formKey = GlobalKey<FormState>();
  String? _selectedItemId;
  final _qtyController = TextEditingController(text: '10');
  final _priceController = TextEditingController();
  final _expiryController = TextEditingController();
  final _notesController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _selectedItemId = widget.initialItemId;
  }

  @override
  void dispose() {
    _qtyController.dispose();
    _priceController.dispose();
    _expiryController.dispose();
    _notesController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<CateringProvider>();
    final isReceipt = widget.isReceipt;

    // Agar omborda hali hech qanday xomashyo bo'lmasa crash o'rniga tushunarli xabar ko'rsatamiz
    if (provider.inventory.isEmpty) {
      return AlertDialog(
        title: const Text('Ombor bo‘sh'),
        content: const Text(
          'Hozircha omborda mahsulotlar mavjud emas. Avval «Ombor & Xomashyo» bo‘limida kamida bitta mahsulot yarating.',
        ),
        actions: [
          ElevatedButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Tushunarli'),
          ),
        ],
      );
    }

    final selectedItem = provider.inventory.firstWhere(
      (i) => i.id == (_selectedItemId ?? provider.inventory.first.id),
      orElse: () => provider.inventory.first,
    );

    if (_priceController.text.isEmpty && isReceipt) {
      _priceController.text = selectedItem.avgPurchasePrice.toStringAsFixed(0);
    }

    return Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 500),
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Form(
            key: _formKey,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          Icon(
                            isReceipt ? Icons.add_box_outlined : Icons.remove_circle_outline,
                            color: isReceipt ? const Color(0xFF10B981) : const Color(0xFFEF4444),
                          ),
                          const SizedBox(width: 8),
                          Text(
                            isReceipt ? 'Omborga Kirim Qilish' : 'Oshxona Chiqimi (Sarf)',
                            style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 17, color: Color(0xFF0F172A)),
                          ),
                        ],
                      ),
                      IconButton(
                        icon: const Icon(Icons.close),
                        onPressed: () => Navigator.of(context).pop(),
                      ),
                    ],
                  ),
                  const Divider(),
                  const SizedBox(height: 10),

                  DropdownButtonFormField<String>(
                    value: selectedItem.id,
                    decoration: const InputDecoration(
                      labelText: 'Xomashyo turi *',
                      border: OutlineInputBorder(),
                      isDense: true,
                    ),
                    items: provider.inventory.map((item) {
                      return DropdownMenuItem(
                        value: item.id,
                        child: Text(
                          '${item.name} (${item.currentStock} ${item.formattedUnit} qoldiq)',
                          style: const TextStyle(fontSize: 13),
                        ),
                      );
                    }).toList(),
                    onChanged: (val) {
                      setState(() {
                        _selectedItemId = val;
                        final item = provider.inventory.firstWhere((i) => i.id == val);
                        _priceController.text = item.avgPurchasePrice.toStringAsFixed(0);
                      });
                    },
                  ),
                  const SizedBox(height: 14),

                  Row(
                    children: [
                      Expanded(
                        flex: 2,
                        child: TextFormField(
                          controller: _qtyController,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: InputDecoration(
                            labelText: 'Miqdor (${selectedItem.formattedUnit}) *',
                            border: const OutlineInputBorder(),
                            isDense: true,
                          ),
                          validator: (val) {
                            final numVal = double.tryParse(val ?? '');
                            if (numVal == null || numVal <= 0) return 'Noto‘g‘ri miqdor';
                            if (!isReceipt && numVal > selectedItem.currentStock) {
                              return 'Omborda yetarli emas';
                            }
                            return null;
                          },
                        ),
                      ),
                      if (isReceipt) ...[
                        const SizedBox(width: 12),
                        Expanded(
                          flex: 3,
                          child: TextFormField(
                            controller: _priceController,
                            keyboardType: const TextInputType.numberWithOptions(decimal: true),
                            decoration: InputDecoration(
                              labelText: 'Narxi (so‘m/${selectedItem.formattedUnit})',
                              border: const OutlineInputBorder(),
                              isDense: true,
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),

                  if (isReceipt) ...[
                    const SizedBox(height: 14),
                    TextFormField(
                      controller: _expiryController,
                      decoration: const InputDecoration(
                        labelText: 'Yaroqlilik muddati (YYYY-MM-DD, ixtiyoriy)',
                        hintText: 'Masalan: 2026-12-30',
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                    ),
                  ],

                  const SizedBox(height: 14),
                  TextFormField(
                    controller: _notesController,
                    decoration: InputDecoration(
                      labelText: isReceipt ? 'Yetkazib beruvchi / Izoh' : 'Qaysi taom/marosim uchun sarflandi',
                      border: const OutlineInputBorder(),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 20),

                  Row(
                    mainAxisAlignment: MainAxisAlignment.end,
                    children: [
                      TextButton(
                        onPressed: () => Navigator.of(context).pop(),
                        child: const Text('Bekor qilish'),
                      ),
                      const SizedBox(width: 10),
                      ElevatedButton(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: isReceipt ? const Color(0xFF10B981) : const Color(0xFFEF4444),
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                        ),
                        onPressed: () {
                          if (!_formKey.currentState!.validate()) return;
                          final qty = double.parse(_qtyController.text.trim());
                          final price = double.tryParse(_priceController.text.trim());
                          final exp = _expiryController.text.trim();

                          provider.executeStockTransaction(
                            itemId: selectedItem.id,
                            quantity: qty,
                            unitPrice: price,
                            expiryDate: exp.isNotEmpty ? exp : null,
                            notes: _notesController.text.trim(),
                            isReceipt: isReceipt,
                          );

                          Navigator.of(context).pop();
                        },
                        child: Text(
                          isReceipt ? 'Kirimni Tasdiqlash' : 'Chiqimni Tasdiqlash',
                          style: const TextStyle(fontWeight: FontWeight.bold),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
