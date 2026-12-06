// ==============================================================================
// AI PROGNOZ VA XARIDLAR REJASI EKRANI (AiForecastScreen)
// Buyurtmalar va ombor defitsitlari asosida ertangi ishlab chiqarish
// porsiyalarini va bozorlik xarid byudjetini avtomatik hisoblaydi.
// ==============================================================================
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';
import '../providers/catering_provider.dart';
import '../models/forecast.dart';

class AiForecastScreen extends StatelessWidget {
  const AiForecastScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<CateringProvider>();
    final NumberFormat currencyFormat = NumberFormat('#,###', 'uz_UZ');
    final forecast = provider.forecast;
    final purchasePlan = provider.purchasePlan;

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
                      'AI Prognoz va Xaridlar Rejasi',
                      style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Gemini 2.5 Flash tahlili, oshpaz buferi va avtomatik ingredientlar xarid kalkulyatsiyasi',
                      style: TextStyle(fontSize: 13, color: Colors.grey.shade600),
                    ),
                  ],
                ),
                ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFF4F46E5),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                  onPressed: provider.isLoading
                      ? null
                      : () => provider.generateNewAIPrediction(),
                  icon: provider.isLoading
                      ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                      : const Icon(Icons.auto_awesome, size: 18),
                  label: const Text('AI Prognozni Qayta Hisoblash', style: TextStyle(fontWeight: FontWeight.bold)),
                ),
              ],
            ),
            const SizedBox(height: 20),

            // AI Status & Factors Banner
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFFEEF2FF), Color(0xFFE0E7FF)],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: const Color(0xFFC7D2FE)),
              ),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: const Color(0xFF6366F1),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(Icons.psychology, color: Colors.white, size: 28),
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const Text(
                              'Gemini 2.5 Flash Talab Prognozi: ',
                              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Color(0xFF1E1B4B)),
                            ),
                            Text(
                              '${forecast.dayOfWeek}, ${forecast.date}',
                              style: const TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF4F46E5)),
                            ),
                            const SizedBox(width: 8),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                              decoration: BoxDecoration(
                                color: forecast.status == 'final_approved' ? const Color(0xFF10B981) : const Color(0xFFF59E0B),
                                borderRadius: BorderRadius.circular(6),
                              ),
                              child: Text(
                                forecast.status == 'final_approved' ? 'Tasdiqlangan' : 'Oshpaz ko‘rib chiqmoqda',
                                style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Colors.white),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Tahlil omillari: Dushanba kunlik korporativ tushliklar talabi (+33%), havo harorati (+22°C ochiq havo), o‘tgan 4 haftadagi doimiy mijozlar statistikasi.',
                          style: TextStyle(fontSize: 12.5, color: Colors.grey.shade800),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),

            // Planned Dishes Table & Chef Controls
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
                      const Text(
                        '1. Kunlik Ishlab Chiqarish Rejasi (Porsiyalar)',
                        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: Color(0xFF0F172A)),
                      ),
                      if (forecast.status != 'final_approved')
                        ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF10B981),
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                          ),
                          onPressed: () => provider.approveForecast('Oshpaz tomonidan porsiyalar tasdiqlandi'),
                          icon: const Icon(Icons.check, size: 16),
                          label: const Text('Bosh Oshpaz Sifatida Tasdiqlash', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                        ),
                    ],
                  ),
                  const SizedBox(height: 14),

                  Table(
                    columnWidths: const {
                      0: FlexColumnWidth(3),
                      1: FlexColumnWidth(2),
                      2: FlexColumnWidth(2),
                      3: FlexColumnWidth(2.5),
                    },
                    children: [
                      TableRow(
                        decoration: BoxDecoration(color: Colors.grey.shade50),
                        children: const [
                          Padding(padding: EdgeInsets.all(10), child: Text('Taom Nomi', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                          Padding(padding: EdgeInsets.all(10), child: Text('Buyurtma Porsiya', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                          Padding(padding: EdgeInsets.all(10), child: Text('AI Qo‘shimcha Bufer', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                          Padding(padding: EdgeInsets.all(10), child: Text('Yakuniy Reja (Oshpaz)', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                        ],
                      ),
                      ...forecast.plannedDishes.map((dish) {
                        return TableRow(
                          children: [
                            Padding(
                              padding: const EdgeInsets.all(10),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(dish.dishName, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                                  if (dish.reasoning != null)
                                    Text(dish.reasoning!, style: TextStyle(fontSize: 11, color: Colors.grey.shade600)),
                                ],
                              ),
                            ),
                            Padding(
                              padding: const EdgeInsets.all(10),
                              child: Text('${dish.confirmedOrderPortions} ta', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold)),
                            ),
                            Padding(
                              padding: const EdgeInsets.all(10),
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                decoration: BoxDecoration(color: const Color(0xFFEEF2FF), borderRadius: BorderRadius.circular(6)),
                                child: Text('+${dish.aiPredictedExtraPortions} ta', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF4F46E5))),
                              ),
                            ),
                            Padding(
                              padding: const EdgeInsets.all(10),
                              child: Row(
                                children: [
                                  IconButton(
                                    icon: const Icon(Icons.remove_circle_outline, size: 18),
                                    onPressed: () => provider.updateChefPortions(dish.dishId, dish.chefAdjustedPortions - 5),
                                  ),
                                  Text('${dish.chefAdjustedPortions} ta', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14, color: Color(0xFF0F172A))),
                                  IconButton(
                                    icon: const Icon(Icons.add_circle_outline, size: 18),
                                    onPressed: () => provider.updateChefPortions(dish.dishId, dish.chefAdjustedPortions + 5),
                                  ),
                                ],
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

            // Purchase Plan Table (Avtomatik Xaridlar Rejasi)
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
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            '2. Avtomatik Xaridlar Rejasi (Ingredientlar Byudjeti)',
                            style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: Color(0xFF0F172A)),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            'Prognoz porsiyalari uchun retseptlar asosida hisoblangan xomashyo defitsiti',
                            style: TextStyle(fontSize: 12, color: Colors.grey.shade600),
                          ),
                        ],
                      ),
                      if (purchasePlan.status != 'manager_approved')
                        ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF0F172A),
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                          ),
                          onPressed: () => provider.approvePurchasePlan(),
                          icon: const Icon(Icons.thumb_up_alt_outlined, size: 16),
                          label: const Text('Menejer Sifatida Tasdiqlash', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                        ),
                    ],
                  ),
                  const SizedBox(height: 14),

                  Table(
                    columnWidths: const {
                      0: FlexColumnWidth(3),
                      1: FlexColumnWidth(2),
                      2: FlexColumnWidth(2),
                      3: FlexColumnWidth(2),
                      4: FlexColumnWidth(2.5),
                    },
                    children: [
                      TableRow(
                        decoration: BoxDecoration(color: Colors.grey.shade50),
                        children: const [
                          Padding(padding: EdgeInsets.all(10), child: Text('Xomashyo', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                          Padding(padding: EdgeInsets.all(10), child: Text('Talab Miqdori', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                          Padding(padding: EdgeInsets.all(10), child: Text('Ombordagi Qoldiq', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                          Padding(padding: EdgeInsets.all(10), child: Text('Xarid Kerak (Defitsit)', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                          Padding(padding: EdgeInsets.all(10), child: Text('Taxminiy Xarajat', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12))),
                        ],
                      ),
                      ...purchasePlan.items.map((item) {
                        final hasDeficit = item.deficitToBuy > 0;
                        return TableRow(
                          children: [
                            Padding(padding: const EdgeInsets.all(10), child: Text(item.name, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13))),
                            Padding(padding: const EdgeInsets.all(10), child: Text('${item.neededForProduction} ${item.unit}', style: const TextStyle(fontSize: 12.5))),
                            Padding(padding: const EdgeInsets.all(10), child: Text('${item.currentInStock} ${item.unit}', style: const TextStyle(fontSize: 12.5))),
                            Padding(
                              padding: const EdgeInsets.all(10),
                              child: Text(
                                hasDeficit ? '${item.deficitToBuy} ${item.unit}' : 'Yetarli (0)',
                                style: TextStyle(
                                  fontWeight: FontWeight.bold,
                                  fontSize: 12.5,
                                  color: hasDeficit ? const Color(0xFFDC2626) : const Color(0xFF10B981),
                                ),
                              ),
                            ),
                            Padding(
                              padding: const EdgeInsets.all(10),
                              child: Text(
                                hasDeficit ? '${currencyFormat.format(item.estimatedTotalCost)} so‘m' : '0 so‘m',
                                style: TextStyle(
                                  fontWeight: FontWeight.bold,
                                  fontSize: 12.5,
                                  color: hasDeficit ? const Color(0xFF0F172A) : Colors.grey,
                                ),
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

                  // Total Purchase Plan Budget
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text('Jami Kutilayotgan Xarid Byudjeti:', style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
                      Text(
                        '${currencyFormat.format(purchasePlan.totalEstimatedBudget)} so‘m',
                        style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Color(0xFFE11D48)),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
