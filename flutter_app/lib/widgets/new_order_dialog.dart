import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';
import '../providers/catering_provider.dart';
import '../models/order.dart';

class NewOrderDialog extends StatefulWidget {
  const NewOrderDialog({super.key});

  @override
  State<NewOrderDialog> createState() => _NewOrderDialogState();
}

class _NewOrderDialogState extends State<NewOrderDialog> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _phoneController = TextEditingController(text: '+998 ');
  final _companyController = TextEditingController();
  final _addressController = TextEditingController();
  final _timeController = TextEditingController(text: '13:00');
  DateTime _selectedDate = DateTime.now();

  bool _isCorporate = false;
  String _deliveryType = 'delivery';
  String _paymentMethod = 'cash';
  String _paymentStatus = 'unpaid';

  final List<OrderItem> _selectedItems = [];
  String? _currentDishId;
  int _currentPortions = 20;

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<CateringProvider>();
    final NumberFormat currencyFormat = NumberFormat('#,###', 'uz_UZ');

    double totalAmount = _selectedItems.fold(0.0, (sum, i) => sum + i.totalPrice);
    int totalPortions = _selectedItems.fold(0, (sum, i) => sum + i.portions);

    return Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 650, maxHeight: 720),
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Header
                Row(
                  mainAxisAlignment: MainAxisAlignment.between,
                  children: [
                    const Row(
                      children: [
                        Icon(Icons.add_shopping_cart, color: Color(0xFFE11D48)),
                        SizedBox(width: 8),
                        Text(
                          'Yangi Buyurtma Qabul Qilish',
                          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18, color: Color(0xFF0F172A)),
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
                Expanded(
                  child: SingleChildScrollView(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // Client Info Section
                        const Text('1. Mijoz Ma’lumotlari', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: TextFormField(
                                controller: _nameController,
                                decoration: const InputDecoration(
                                  labelText: 'Mijoz ismi *',
                                  border: OutlineInputBorder(),
                                  isDense: true,
                                ),
                                validator: (val) => val == null || val.isEmpty ? 'Ism kiritilishi shart' : null,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: TextFormField(
                                controller: _phoneController,
                                decoration: const InputDecoration(
                                  labelText: 'Telefon raqami *',
                                  border: OutlineInputBorder(),
                                  isDense: true,
                                ),
                                validator: (val) => val == null || val.length < 9 ? 'Telefon to‘liq emas' : null,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Checkbox(
                              value: _isCorporate,
                              onChanged: (val) => setState(() => _isCorporate = val ?? false),
                            ),
                            const Text('Korporativ / Yuridik shaxs'),
                            if (_isCorporate) ...[
                              const SizedBox(width: 12),
                              Expanded(
                                child: TextFormField(
                                  controller: _companyController,
                                  decoration: const InputDecoration(
                                    labelText: 'Kompaniya nomi',
                                    border: OutlineInputBorder(),
                                    isDense: true,
                                  ),
                                ),
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 16),

                        // Delivery & Timing
                        const Text('2. Yetkazish va Vaqt', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: TextFormField(
                                controller: _addressController,
                                decoration: const InputDecoration(
                                  labelText: 'Yetkazish manzili',
                                  border: OutlineInputBorder(),
                                  isDense: true,
                                  prefixIcon: Icon(Icons.location_on_outlined, size: 18),
                                ),
                              ),
                            ),
                            const SizedBox(width: 12),
                            SizedBox(
                              width: 110,
                              child: TextFormField(
                                controller: _timeController,
                                decoration: const InputDecoration(
                                  labelText: 'Vaqti (HH:mm)',
                                  border: OutlineInputBorder(),
                                  isDense: true,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 16),

                        // Dishes Section
                        const Text('3. Buyurtma Qilingan Taomlar', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                        const SizedBox(height: 10),
                        // Taomlar ro'yxati bo'sh bo'lganda foydalanuvchiga xavfsiz ogohlantirish chiqaramiz
                        if (provider.dishes.isEmpty)
                          Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: const Color(0xFFFFFBEB),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: const Color(0xFFFDE68A)),
                            ),
                            child: const Text(
                              'Hozircha menyuda taomlar mavjud emas. Avval «Menyu & Retseptlar» bo‘limida taom yarating.',
                              style: TextStyle(fontSize: 12.5, color: Color(0xFF92400E)),
                            ),
                          )
                        else
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF8FAFC),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: Colors.grey.shade300),
                            ),
                            child: Row(
                              children: [
                                Expanded(
                                  flex: 3,
                                  child: DropdownButtonFormField<String>(
                                    value: _currentDishId ?? provider.dishes.first.id,
                                    isDense: true,
                                    decoration: const InputDecoration(
                                      labelText: 'Taom tanlang',
                                      border: OutlineInputBorder(),
                                    ),
                                    items: provider.dishes.map((dish) {
                                      return DropdownMenuItem(
                                        value: dish.id,
                                        child: Text(
                                          '${dish.name} (${currencyFormat.format(dish.salePrice)} so‘m)',
                                          style: const TextStyle(fontSize: 12.5),
                                        ),
                                      );
                                    }).toList(),
                                    onChanged: (val) => setState(() => _currentDishId = val),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                SizedBox(
                                  width: 85,
                                  child: TextFormField(
                                    initialValue: '$_currentPortions',
                                    keyboardType: TextInputType.number,
                                    decoration: const InputDecoration(
                                      labelText: 'Porsiya',
                                      border: OutlineInputBorder(),
                                      isDense: true,
                                    ),
                                    onChanged: (val) => _currentPortions = int.tryParse(val) ?? 1,
                                  ),
                                ),
                                const SizedBox(width: 10),
                                ElevatedButton(
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: const Color(0xFF0F172A),
                                    foregroundColor: Colors.white,
                                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                                  ),
                                  onPressed: () {
                                    if (provider.dishes.isEmpty) return;
                                    final dishId = _currentDishId ?? provider.dishes.first.id;
                                    final dish = provider.dishes.firstWhere(
                                      (d) => d.id == dishId,
                                      orElse: () => provider.dishes.first,
                                    );
                                    setState(() {
                                      _selectedItems.add(
                                        OrderItem(
                                          dishId: dish.id,
                                          dishName: dish.name,
                                          portions: _currentPortions > 0 ? _currentPortions : 1,
                                          unitPrice: dish.salePrice,
                                          totalPrice: dish.salePrice * (_currentPortions > 0 ? _currentPortions : 1),
                                        ),
                                      );
                                    });
                                  },
                                  child: const Text('+ Qo‘shish'),
                                ),
                              ],
                            ),
                          ),
                        const SizedBox(height: 10),

                        // Added items list
                        if (_selectedItems.isNotEmpty)
                          Container(
                            decoration: BoxDecoration(
                              border: Border.all(color: Colors.grey.shade200),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: ListView.separated(
                              shrinkWrap: true,
                              physics: const NeverScrollableScrollPhysics(),
                              itemCount: _selectedItems.length,
                              separatorBuilder: (_, __) => const Divider(height: 1),
                              itemBuilder: (context, index) {
                                final item = _selectedItems[index];
                                return ListTile(
                                  dense: true,
                                  title: Text(item.dishName, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                                  subtitle: Text('${item.portions} porsiya × ${currencyFormat.format(item.unitPrice)} so‘m'),
                                  trailing: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Text(
                                        '${currencyFormat.format(item.totalPrice)} so‘m',
                                        style: const TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                                      ),
                                      IconButton(
                                        icon: const Icon(Icons.delete_outline, size: 18, color: Colors.red),
                                        onPressed: () => setState(() => _selectedItems.removeAt(index)),
                                      ),
                                    ],
                                  ),
                                );
                              },
                            ),
                          ),
                        const SizedBox(height: 16),

                        // Payment section
                        const Text('4. To‘lov Holati', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: DropdownButtonFormField<String>(
                                value: _paymentMethod,
                                decoration: const InputDecoration(labelText: 'To‘lov usuli', border: OutlineInputBorder(), isDense: true),
                                items: const [
                                  DropdownMenuItem(value: 'cash', child: Text('Naqd pul')),
                                  DropdownMenuItem(value: 'card', child: Text('Payme / Click (Karta)')),
                                  DropdownMenuItem(value: 'bank_transfer', child: Text('Bank o‘tkazmasi')),
                                  DropdownMenuItem(value: 'debt', child: Text('Nasiya / Qarz')),
                                ],
                                onChanged: (val) => setState(() => _paymentMethod = val ?? 'cash'),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: DropdownButtonFormField<String>(
                                value: _paymentStatus,
                                decoration: const InputDecoration(labelText: 'To‘lov holati', border: OutlineInputBorder(), isDense: true),
                                items: const [
                                  DropdownMenuItem(value: 'unpaid', child: Text('To‘lanmagan')),
                                  DropdownMenuItem(value: 'partial', child: Text('Qisman to‘langan')),
                                  DropdownMenuItem(value: 'paid', child: Text('To‘liq to‘langan')),
                                ],
                                onChanged: (val) => setState(() => _paymentStatus = val ?? 'unpaid'),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
                const Divider(),

                // Bottom total & Submit
                Row(
                  mainAxisAlignment: MainAxisAlignment.between,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Umumiy Qiymat:', style: TextStyle(fontSize: 12, color: Colors.grey)),
                        Text(
                          '${currencyFormat.format(totalAmount)} so‘m ($totalPortions porsiya)',
                          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Color(0xFFE11D48)),
                        ),
                      ],
                    ),
                    Row(
                      children: [
                        TextButton(
                          onPressed: () => Navigator.of(context).pop(),
                          child: const Text('Bekor qilish'),
                        ),
                        const SizedBox(width: 10),
                        ElevatedButton(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFFE11D48),
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                          ),
                          onPressed: () {
                            if (!_formKey.currentState!.validate()) return;
                            if (_selectedItems.isEmpty) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(content: Text('Kamida bitta taom qo‘shing')),
                              );
                              return;
                            }

                            final double paid = _paymentStatus == 'paid'
                                ? totalAmount
                                : (_paymentStatus == 'partial' ? totalAmount / 2 : 0);
                            final double debt = totalAmount - paid;

                            final newOrder = CateringOrder(
                              id: 'ord_${DateTime.now().millisecondsSinceEpoch}',
                              orderNumber: 'ORD-APP-${DateTime.now().millisecondsSinceEpoch.toString().substring(7)}',
                              source: 'phone',
                              client: ClientInfo(
                                name: _nameController.text.trim(),
                                phone: _phoneController.text.trim(),
                                isCorporate: _isCorporate,
                                companyName: _companyController.text.trim().isNotEmpty ? _companyController.text.trim() : null,
                              ),
                              eventDate: DateFormat('yyyy-MM-dd').format(_selectedDate),
                              eventTime: _timeController.text.trim(),
                              deliveryType: _deliveryType,
                              deliveryAddress: _addressController.text.trim().isNotEmpty
                                  ? _addressController.text.trim()
                                  : 'Oshxona olib ketish',
                              items: List.from(_selectedItems),
                              totalPortions: totalPortions,
                              totalAmount: totalAmount,
                              discountAmount: 0,
                              finalAmount: totalAmount,
                              payment: PaymentInfo(
                                method: _paymentMethod,
                                status: _paymentStatus,
                                paidAmount: paid,
                                debtAmount: debt,
                              ),
                              status: 'confirmed',
                              approvedBy: provider.currentUserName,
                              createdAt: DateFormat('yyyy-MM-dd HH:mm').format(DateTime.now()),
                            );

                            provider.createOrder(newOrder);
                            Navigator.of(context).pop();
                          },
                          child: const Text('Buyurtmani Saqlash', style: TextStyle(fontWeight: FontWeight.bold)),
                        ),
                      ],
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
