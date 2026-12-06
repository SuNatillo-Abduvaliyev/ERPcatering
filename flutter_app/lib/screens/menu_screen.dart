// ==============================================================================
// MENYU VA TEXNOLOGIK KARTALAR EKRANI (MenuRecipesScreen)
// - Bo'sh menyu yoki bo'sh ombor holatida crash bo'lmasdan qulay bo'sh holat ko'rsatadi
// - Oshpaz va Menejer uchun yangi taom qo'shish imkoniyati
// - Mobil va Desktop ekranlarda to'liq moslashuvchan texkarta ko'rinishi
// ==============================================================================

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';
import '../providers/catering_provider.dart';
import '../models/dish.dart';
import '../models/inventory_item.dart';

class MenuRecipesScreen extends StatefulWidget {
  const MenuRecipesScreen({super.key});

  @override
  State<MenuRecipesScreen> createState() => _MenuRecipesScreenState();
}

class _MenuRecipesScreenState extends State<MenuRecipesScreen> {
  String? _selectedDishId;
  int _targetCalculatorPortions = 100;

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<CateringProvider>();
    final NumberFormat currencyFormat = NumberFormat('#,###', 'uz_UZ');

    // Agar hali taomlar kiritilmagan bo'lsa, cheksiz loading o'rniga qulay bo'sh holat ko'rsatamiz
    if (provider.dishes.isEmpty) {
      return Scaffold(
        backgroundColor: const Color(0xFFF8FAFC),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Container(
              constraints: const BoxConstraints(maxWidth: 460),
              padding: const EdgeInsets.all(28),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: Colors.grey.shade200),
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.restaurant_menu_outlined, size: 52, color: Color(0xFF6366F1)),
                  const SizedBox(height: 14),
                  const Text(
                    'Hozircha taomlar va texkartalar bo‘sh',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Oshpaz yoki Menejer yangi taom yaratib, uning brutto/netto ingredientlari va idish turini belgilashi mumkin.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 12.5, color: Colors.grey.shade600),
                  ),
                  const SizedBox(height: 18),
                  ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF0F172A),
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                    ),
                    onPressed: () => _showNewDishDialog(context, provider),
                    icon: const Icon(Icons.add, size: 18),
                    label: const Text('Yangi Taom & Texkarta Qo‘shish'),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }

    final selectedDish = provider.dishes.firstWhere(
      (d) => d.id == _selectedDishId,
      orElse: () => provider.dishes.first,
    );
    final selectedRecipe = provider.recipes[selectedDish.recipeId] ??
        provider.recipes.values.where((r) => r.dishId == selectedDish.id).firstOrNull;

    // Ombor bo'sh bo'lganda ham xavfsiz dinamik tannarx hisob-kitobi (.first xatosiz)
    final invMap = <String, InventoryItem>{
      for (final item in provider.inventory) item.id: item,
    };

    double calculatedPortionCost = 0;
    if (selectedRecipe != null && selectedRecipe.basePortions > 0 && selectedRecipe.ingredients.isNotEmpty) {
      double totalBatchCost = 0;
      for (final ing in selectedRecipe.ingredients) {
        final invItem = invMap[ing.ingredientId];
        if (invItem == null) continue;
        double qty = ing.grossQuantity;
        if (ing.unit == 'g' && invItem.unit == 'kg') qty /= 1000.0;
        if (ing.unit == 'kg' && invItem.unit == 'g') qty *= 1000.0;
        if (ing.unit == 'ml' && invItem.unit == 'l') qty /= 1000.0;
        if (ing.unit == 'l' && invItem.unit == 'ml') qty *= 1000.0;
        totalBatchCost += qty * invItem.avgPurchasePrice;
      }
      calculatedPortionCost = totalBatchCost > 0
          ? totalBatchCost / selectedRecipe.basePortions
          : selectedDish.calculatedCostPrice;
    } else {
      calculatedPortionCost = selectedDish.calculatedCostPrice;
    }

    final marginAmount = selectedDish.salePrice - calculatedPortionCost;
    final marginPercent = selectedDish.salePrice > 0
        ? ((marginAmount / selectedDish.salePrice) * 100).round()
        : 0;

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Sarlavha va yangi taom qo'shish tugmasi
            Wrap(
              spacing: 12,
              runSpacing: 12,
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Menyu va Texnologik Kartalar',
                      style: TextStyle(fontSize: 21, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Rasmiy retseptlar, brutto/netto me’yorlari va dinamik tannarx hisob-kitobi',
                      style: TextStyle(fontSize: 12.5, color: Colors.grey.shade600),
                    ),
                  ],
                ),
                ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFF0F172A),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                  onPressed: () => _showNewDishDialog(context, provider),
                  icon: const Icon(Icons.add, size: 17),
                  label: const Text('Yangi Taom', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12.5)),
                ),
              ],
            ),
            const SizedBox(height: 18),

            LayoutBuilder(
              builder: (context, constraints) {
                final isWide = constraints.maxWidth > 900;
                final listWidget = Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'MAVJUD TAOMLAR (${provider.dishes.length})',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.bold,
                        letterSpacing: 1,
                        color: Colors.grey.shade500,
                      ),
                    ),
                    const SizedBox(height: 10),
                    ...provider.dishes.map((dish) {
                      final isSelected = dish.id == selectedDish.id;
                      return Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(
                            color: isSelected ? const Color(0xFF0F172A) : Colors.grey.shade200,
                            width: isSelected ? 2 : 1,
                          ),
                        ),
                        child: InkWell(
                          borderRadius: BorderRadius.circular(12),
                          onTap: () => setState(() => _selectedDishId = dish.id),
                          child: Padding(
                            padding: const EdgeInsets.all(14),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.between,
                                  children: [
                                    Expanded(
                                      child: Text(
                                        dish.name,
                                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13.5),
                                      ),
                                    ),
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFFF1F5F9),
                                        borderRadius: BorderRadius.circular(4),
                                      ),
                                      child: Text(
                                        dish.category,
                                        style: const TextStyle(fontSize: 10, color: Color(0xFF64748B)),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    Text('Sotish narxi:', style: TextStyle(fontSize: 11, color: Colors.grey.shade600)),
                                    Text(
                                      '${currencyFormat.format(dish.salePrice)} so‘m',
                                      style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: Color(0xFF0F172A)),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 4),
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    Text('Haqiqiy tannarx:', style: TextStyle(fontSize: 11, color: Colors.grey.shade600)),
                                    Text(
                                      '${currencyFormat.format(dish.calculatedCostPrice)} so‘m',
                                      style: TextStyle(fontSize: 12, color: Colors.grey.shade700),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ),
                      );
                    }),
                  ],
                );

                final detailWidget = _buildTechCardDetail(
                  selectedDish,
                  selectedRecipe,
                  calculatedPortionCost,
                  marginAmount,
                  marginPercent,
                  currencyFormat,
                  invMap,
                );

                if (isWide) {
                  return Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SizedBox(width: 320, child: listWidget),
                      const SizedBox(width: 20),
                      Expanded(child: detailWidget),
                    ],
                  );
                }

                // Mobil ekranlarda ro'yxat ostida texkarta ham to'liq ko'rinadi
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    listWidget,
                    const SizedBox(height: 16),
                    detailWidget,
                  ],
                );
              },
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildTechCardDetail(
    Dish dish,
    Recipe? recipe,
    double calculatedPortionCost,
    double marginAmount,
    int marginPercent,
    NumberFormat fmt,
    Map<String, InventoryItem> invMap,
  ) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: Colors.grey.shade200),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 8,
                alignment: WrapAlignment.spaceBetween,
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        dish.name,
                        style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Standart porsiya: ${dish.portionSize} g • Texkarta bazasi: ${recipe?.basePortions ?? 1} porsiya',
                        style: TextStyle(fontSize: 12, color: Colors.grey.shade600),
                      ),
                    ],
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF1F5F9),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      'Yangilangan: ${recipe?.updatedAt.isNotEmpty == true ? recipe!.updatedAt : "Bugun"}',
                      style: const TextStyle(fontSize: 11),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              const Divider(),
              const SizedBox(height: 10),
              Row(
                children: [
                  _buildMetricStripItem('Sotish Narxi', '${fmt.format(dish.salePrice)} so‘m', const Color(0xFF0F172A)),
                  _buildMetricStripItem('Tannarx', '${fmt.format(calculatedPortionCost)} so‘m', const Color(0xFFE11D48)),
                  _buildMetricStripItem('Foyda', '${fmt.format(marginAmount)} so‘m', const Color(0xFF10B981)),
                  _buildMetricStripItem('Marja %', '$marginPercent%', const Color(0xFF6366F1)),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),

        // Dinamik Porsiya Kalkulyatori
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: const Color(0xFFEEF2FF),
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: const Color(0xFFC7D2FE)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 8,
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.calculate_outlined, color: Color(0xFF4F46E5), size: 20),
                      SizedBox(width: 8),
                      Text(
                        'Dinamik Porsiya Kalkulyatori',
                        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14, color: Color(0xFF1E1B4B)),
                      ),
                    ],
                  ),
                  Wrap(
                    spacing: 6,
                    children: [50, 100, 200, 500].map((count) {
                      final isSelected = _targetCalculatorPortions == count;
                      return ChoiceChip(
                        label: Text('$count pors', style: TextStyle(fontSize: 11, color: isSelected ? Colors.white : Colors.black87)),
                        selected: isSelected,
                        selectedColor: const Color(0xFF4F46E5),
                        onSelected: (_) => setState(() => _targetCalculatorPortions = count),
                      );
                    }).toList(),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                '$_targetCalculatorPortions porsiya ${dish.name} uchun talab qilinadigan umumiy xomashyolar:',
                style: const TextStyle(fontSize: 12, color: Color(0xFF4338CA)),
              ),
              const SizedBox(height: 12),
              if (recipe != null && recipe.ingredients.isNotEmpty)
                Wrap(
                  spacing: 10,
                  runSpacing: 8,
                  children: recipe.ingredients.map((ing) {
                    final multiplier = _targetCalculatorPortions / recipe.basePortions;
                    final totalGross = (ing.grossQuantity * multiplier).toStringAsFixed(2);
                    return Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: const Color(0xFFC7D2FE)),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(ing.ingredientName, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                          const SizedBox(width: 6),
                          Text(
                            '$totalGross ${ing.unit}',
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF4F46E5)),
                          ),
                        ],
                      ),
                    );
                  }).toList(),
                )
              else
                const Text('Bu taom uchun hali ingredientlar qo‘shilmagan.', style: TextStyle(fontSize: 12, color: Color(0xFF4338CA))),
            ],
          ),
        ),
        const SizedBox(height: 16),

        // Retsept Tarkibi Jadvali
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: Colors.grey.shade200),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Retsept Tarkibi (${recipe?.basePortions ?? 1} porsiya bazasi)',
                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Color(0xFF0F172A)),
              ),
              const SizedBox(height: 14),
              if (recipe == null || recipe.ingredients.isEmpty)
                const Text('Ushbu taom uchun texnologik karta tarkibi hali kiritilmagan.')
              else ...[
                Table(
                  columnWidths: const {
                    0: FlexColumnWidth(3),
                    1: FlexColumnWidth(1.5),
                    2: FlexColumnWidth(1.5),
                    3: FlexColumnWidth(1.5),
                    4: FlexColumnWidth(2),
                  },
                  children: [
                    TableRow(
                      decoration: BoxDecoration(color: Colors.grey.shade50),
                      children: const [
                        Padding(padding: EdgeInsets.all(8), child: Text('Xomashyo', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                        Padding(padding: EdgeInsets.all(8), child: Text('Brutto', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                        Padding(padding: EdgeInsets.all(8), child: Text('Chiqindi %', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                        Padding(padding: EdgeInsets.all(8), child: Text('Netto', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                        Padding(padding: EdgeInsets.all(8), child: Text('Ombor narxi', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                      ],
                    ),
                    ...recipe.ingredients.map((ing) {
                      final invItem = invMap[ing.ingredientId];
                      return TableRow(
                        children: [
                          Padding(padding: const EdgeInsets.all(8), child: Text(ing.ingredientName, style: const TextStyle(fontSize: 12))),
                          Padding(padding: const EdgeInsets.all(8), child: Text('${ing.grossQuantity} ${ing.unit}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold))),
                          Padding(padding: const EdgeInsets.all(8), child: Text('${ing.wastePercentage}%', style: TextStyle(fontSize: 12, color: Colors.orange.shade800))),
                          Padding(padding: const EdgeInsets.all(8), child: Text('${ing.netQuantity} ${ing.unit}', style: const TextStyle(fontSize: 12))),
                          Padding(
                            padding: const EdgeInsets.all(8),
                            child: Text(
                              invItem != null ? '${fmt.format(invItem.avgPurchasePrice)} so‘m' : 'Omborda yo‘q',
                              style: TextStyle(fontSize: 12, color: invItem != null ? Colors.black87 : Colors.grey),
                            ),
                          ),
                        ],
                      );
                    }),
                  ],
                ),
                const SizedBox(height: 16),
                const Divider(),
                const SizedBox(height: 8),
                const Text('Tayyorlash Ko‘rsatmasi:', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                const SizedBox(height: 4),
                Text(
                  recipe.preparationInstructions.isNotEmpty ? recipe.preparationInstructions : 'Ko‘rsatma kiritilmagan',
                  style: TextStyle(fontSize: 12.5, color: Colors.grey.shade700),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildMetricStripItem(String title, String value, Color color) {
    return Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: TextStyle(fontSize: 11, color: Colors.grey.shade500)),
          const SizedBox(height: 3),
          Text(value, style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: color)),
        ],
      ),
    );
  }

  /// Oshpaz / Menejer yangi taom yaratishi uchun dialog
  void _showNewDishDialog(BuildContext context, CateringProvider provider) {
    final nameCtrl = TextEditingController();
    final priceCtrl = TextEditingController(text: '35000');
    final portionCtrl = TextEditingController(text: '400');

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Yangi Taom Qo‘shish'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: nameCtrl,
              decoration: const InputDecoration(labelText: 'Taom nomi (masalan: Kiyevskiy) *', border: OutlineInputBorder(), isDense: true),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: priceCtrl,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Sotish narxi (so‘m) *', border: OutlineInputBorder(), isDense: true),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: portionCtrl,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Porsiya vazni (gramm)', border: OutlineInputBorder(), isDense: true),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Bekor qilish')),
          ElevatedButton(
            onPressed: () {
              final name = nameCtrl.text.trim();
              final price = double.tryParse(priceCtrl.text.trim()) ?? 0;
              final grams = int.tryParse(portionCtrl.text.trim()) ?? 350;
              if (name.isEmpty || price <= 0) return;

              final now = DateTime.now();
              final dishId = 'dish_${now.millisecondsSinceEpoch}';
              final recId = 'rec_${now.millisecondsSinceEpoch}';
              final dateStr = now.toIso8601String().substring(0, 16);

              final dish = Dish(
                id: dishId,
                name: name,
                category: 'hot_dish',
                portionSize: grams,
                salePrice: price,
                calculatedCostPrice: 0,
                recipeId: recId,
                createdAt: dateStr,
                updatedAt: dateStr,
              );
              final recipe = Recipe(
                id: recId,
                dishId: dishId,
                basePortions: 1,
                ingredients: [],
                preparationInstructions: 'Oshpaz tomonidan kiritiladi',
                lastUpdatedBy: provider.currentUserName,
                updatedAt: dateStr,
              );
              provider.addDishWithRecipe(dish, recipe);
              setState(() => _selectedDishId = dishId);
              Navigator.pop(ctx);
            },
            child: const Text('Saqlash'),
          ),
        ],
      ),
    );
  }
}
