// ==============================================================================
// TELEGRAM GURUH BUYURTMALARI MODELI (GroupOrder)
// `group_orders` kolleksiyasi: Osiyo Catering (setli/bittali) va Ishonchli Taom
// (bittali) Telegram guruhlaridan tushgan zakazlar va ularning to'lov holati.
// ==============================================================================

class GroupOrderDishItem {
  final String dishName;
  final int quantity;
  final String? containerType; // 'setli' | 'bittali'
  final double pricePerPortion;

  GroupOrderDishItem({
    required this.dishName,
    required this.quantity,
    this.containerType,
    this.pricePerPortion = 0.0,
  });

  factory GroupOrderDishItem.fromMap(Map<String, dynamic> map) {
    return GroupOrderDishItem(
      dishName: map['dishName'] ?? map['dish_name'] ?? 'Taom',
      quantity: (map['quantity'] as num?)?.toInt() ?? 0,
      containerType: map['containerType'] ?? map['container_type'],
      pricePerPortion: (map['pricePerPortion'] ?? map['unit_price'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

class GroupOrder {
  final String id;
  final String orderNumber;
  final String branch; // 'osiyo' | 'ishonchli'
  final String groupTitle;
  final String? clientPhone;
  final String? clientUsername; // Telegram @username — Admin hisobda ko'rishi uchun
  final String paymentStatus; // 'pending' | 'paid_cash' | 'paid_card' | 'debt'
  final double paidAmount;
  final double debtAmount;
  final String? debtNote;
  final int totalQuantity;
  final double totalAmount;
  final String status; // 'new' | 'confirmed' | 'delivered' | 'cancelled'
  final List<GroupOrderDishItem> items;
  final String createdAt;

  GroupOrder({
    required this.id,
    required this.orderNumber,
    required this.branch,
    required this.groupTitle,
    this.clientPhone,
    this.clientUsername,
    required this.paymentStatus,
    this.paidAmount = 0.0,
    this.debtAmount = 0.0,
    this.debtNote,
    required this.totalQuantity,
    required this.totalAmount,
    required this.status,
    required this.items,
    required this.createdAt,
  });

  /// Admin tomonidan to'lov holati belgilanganmi yoki hali "Kutilmoqda" mi?
  bool get isPaymentPending => paymentStatus == 'pending' && status != 'cancelled';

  factory GroupOrder.fromMap(Map<String, dynamic> map, String docId) {
    // Eski yozuvlarda paymentStatus bo'lmasa isDebt/debtSettled dan hisoblaymiz
    String resolvedPayStatus = map['paymentStatus'] ?? '';
    if (resolvedPayStatus.isEmpty) {
      final isDebt = map['isDebt'] == true;
      final debtSettled = map['debtSettled'] == true;
      if (isDebt && !debtSettled) {
        resolvedPayStatus = 'debt';
      } else if (isDebt && debtSettled) {
        resolvedPayStatus = 'paid_cash';
      } else {
        resolvedPayStatus = 'pending';
      }
    }

    return GroupOrder(
      id: docId,
      orderNumber: map['orderNumber'] ?? map['order_number'] ?? docId,
      branch: map['branch'] ?? 'osiyo',
      groupTitle: map['groupTitle'] ?? 'Telegram Guruh',
      clientPhone: map['clientPhone'],
      clientUsername: map['clientUsername'],
      paymentStatus: resolvedPayStatus,
      paidAmount: (map['paidAmount'] as num?)?.toDouble() ?? 0.0,
      debtAmount: (map['debtAmount'] as num?)?.toDouble() ?? 0.0,
      debtNote: map['debtNote'],
      totalQuantity: (map['totalQuantity'] as num?)?.toInt() ?? 0,
      totalAmount: (map['totalAmount'] as num?)?.toDouble() ?? 0.0,
      status: map['status'] ?? 'new',
      items: (map['items'] as List<dynamic>? ?? [])
          .map((e) => GroupOrderDishItem.fromMap(e as Map<String, dynamic>))
          .toList(),
      createdAt: map['createdAt'] ?? '',
    );
  }
}
