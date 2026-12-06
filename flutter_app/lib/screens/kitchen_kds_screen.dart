// ==============================================================================
// OSHXONA KDS EKRANI (KitchenKdsScreen)
// Tasdiqlangan buyurtmalarni qozon/oshxona ekranida real-vaqtda ko'rsatadi.
// Oshpaz "Pishirishni boshlash" va "Tayyor bo'ldi" tugmalarini bosganda
// retsept bo'yicha ombordan xomashyolar avtomatik hisobdan chiqariladi.
// ==============================================================================
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../providers/catering_provider.dart';
import '../models/order.dart';

class KitchenKdsScreen extends StatelessWidget {
  const KitchenKdsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<CateringProvider>();
    final activeOrders = provider.kitchenOrders;

    return Scaffold(
      backgroundColor: const Color(0xFF0F172A), // Dark mode for kitchen screens
      appBar: AppBar(
        title: const Row(
          children: [
            Icon(Icons.soup_kitchen_rounded, color: Color(0xFFF97316)),
            SizedBox(width: 8),
            Text(
              'Oshxona KDS (Kitchen Display)',
              style: TextStyle(fontWeight: FontWeight.bold, color: Colors.white),
            ),
          ],
        ),
        backgroundColor: const Color(0xFF1E293B),
        elevation: 0,
        actions: [
          Container(
            margin: const EdgeInsets.only(right: 16),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(
              color: const Color(0xFFF97316).withOpacity(0.2),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: const Color(0xFFF97316)),
            ),
            child: Row(
              children: [
                const Icon(Icons.flash_on, size: 14, color: Color(0xFFF97316)),
                const SizedBox(width: 4),
                Text(
                  'Faol: ${activeOrders.length}',
                  style: const TextStyle(
                    color: Color(0xFFF97316),
                    fontWeight: FontWeight.bold,
                    fontSize: 12,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
      body: activeOrders.isEmpty
          ? Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(Icons.check_circle_outline, size: 72, color: Colors.grey.shade700),
                  const SizedBox(height: 16),
                  const Text(
                    'Hozirda barcha taomlar pishirilgan!',
                    style: TextStyle(color: Colors.white70, fontSize: 18),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Yangi buyurtmalar tasdiqlanganda bu yerda paydo bo‘ladi.',
                    style: TextStyle(color: Colors.grey.shade500, fontSize: 13),
                  ),
                ],
              ),
            )
          : ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: activeOrders.length,
              itemBuilder: (context, i) {
                final order = activeOrders[i];
                final isPrep = order.status == 'in_preparation';

                return Container(
                  margin: const EdgeInsets.only(bottom: 16),
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: const Color(0xFF1E293B),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: isPrep ? const Color(0xFFF97316) : Colors.grey.shade800,
                      width: isPrep ? 2 : 1,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Row(
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                                decoration: BoxDecoration(
                                  color: const Color(0xFF334155),
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: Text(
                                  order.orderNumber,
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Text(
                                '${order.eventTime} ga topshirish',
                                style: const TextStyle(
                                  color: Color(0xFFFCD34D),
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            decoration: BoxDecoration(
                              color: isPrep ? const Color(0xFFEA580C) : const Color(0xFF2563EB),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Text(
                              isPrep ? 'Qozonda pishmoqda' : 'Navbatda',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 12,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                      Text(
                        order.client.name,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      const SizedBox(height: 10),
                      // Food list
                      ...order.items.map(
                        (item) => Container(
                          margin: const EdgeInsets.symmetric(vertical: 4),
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: const Color(0xFF0F172A),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                item.dishName,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 15,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFE11D48),
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: Text(
                                  '${item.portions} porsiya',
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),
                      // Action buttons
                      if (!isPrep)
                        SizedBox(
                          width: double.infinity,
                          child: ElevatedButton.icon(
                            onPressed: () => provider.startPreparation(order),
                            icon: const Icon(Icons.soup_kitchen),
                            label: const Text('Pishirishni boshlash'),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: const Color(0xFFF97316),
                              foregroundColor: Colors.white,
                              padding: const EdgeInsets.symmetric(vertical: 14),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(10),
                              ),
                            ),
                          ),
                        )
                      else
                        SizedBox(
                          width: double.infinity,
                          child: ElevatedButton.icon(
                            onPressed: () => provider.markOrderReadyAndDeductStock(order),
                            icon: const Icon(Icons.check_circle),
                            label: const Text('Tayyor bo‘ldi (Ombor sarfini hisobdan chiqarish)'),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: const Color(0xFF10B981),
                              foregroundColor: Colors.white,
                              padding: const EdgeInsets.symmetric(vertical: 14),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(10),
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                );
              },
            ),
    );
  }
}
