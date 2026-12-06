class OrderItem {
  final String dishId;
  final String dishName;
  final int portions;
  final double unitPrice;
  final double totalPrice;

  OrderItem({
    required this.dishId,
    required this.dishName,
    required this.portions,
    required this.unitPrice,
    required this.totalPrice,
  });

  factory OrderItem.fromMap(Map<String, dynamic> map) {
    return OrderItem(
      dishId: map['dish_id'] ?? '',
      dishName: map['dish_name'] ?? 'Noma’lum taom',
      portions: (map['portions'] as num?)?.toInt() ?? 1,
      unitPrice: (map['unit_price'] as num?)?.toDouble() ?? 0.0,
      totalPrice: (map['total_price'] as num?)?.toDouble() ?? 0.0,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'dish_id': dishId,
      'dish_name': dishName,
      'portions': portions,
      'unit_price': unitPrice,
      'total_price': totalPrice,
    };
  }
}

class ClientInfo {
  final String name;
  final String phone;
  final bool isCorporate;
  final String? companyName;

  ClientInfo({
    required this.name,
    required this.phone,
    this.isCorporate = false,
    this.companyName,
  });

  factory ClientInfo.fromMap(Map<String, dynamic> map) {
    return ClientInfo(
      name: map['name'] ?? 'Mijoz',
      phone: map['phone'] ?? '',
      isCorporate: map['is_corporate'] ?? false,
      companyName: map['company_name'],
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'name': name,
      'phone': phone,
      'is_corporate': isCorporate,
      if (companyName != null) 'company_name': companyName,
    };
  }
}

class PaymentInfo {
  final String method; // cash, card, transfer, debt
  final String status; // paid, partial, unpaid
  final double paidAmount;
  final double debtAmount;

  PaymentInfo({
    required this.method,
    required this.status,
    required this.paidAmount,
    required this.debtAmount,
  });

  factory PaymentInfo.fromMap(Map<String, dynamic> map) {
    return PaymentInfo(
      method: map['method'] ?? 'cash',
      status: map['status'] ?? 'unpaid',
      paidAmount: (map['paid_amount'] as num?)?.toDouble() ?? 0.0,
      debtAmount: (map['debt_amount'] as num?)?.toDouble() ?? 0.0,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'method': method,
      'status': status,
      'paid_amount': paidAmount,
      'debt_amount': debtAmount,
    };
  }
}

class CateringOrder {
  final String id;
  final String orderNumber;
  final String source; // telegram, instagram, phone, manual
  final ClientInfo client;
  final String eventDate;
  final String eventTime;
  final String deliveryType; // delivery, pickup
  final String deliveryAddress;
  final List<OrderItem> items;
  final int totalPortions;
  final double totalAmount;
  final double discountAmount;
  final double finalAmount;
  final PaymentInfo payment;
  final String status; // review_pending, confirmed, in_preparation, ready, delivered, cancelled
  final String? approvedBy;
  final String? chefConfirmedAt;
  final String? aiParsedRawMessage;
  final String createdAt;
  final String updatedAt;

  CateringOrder({
    required this.id,
    required this.orderNumber,
    required this.source,
    required this.client,
    required this.eventDate,
    required this.eventTime,
    required this.deliveryType,
    required this.deliveryAddress,
    required this.items,
    required this.totalPortions,
    required this.totalAmount,
    required this.discountAmount,
    required this.finalAmount,
    required this.payment,
    required this.status,
    this.approvedBy,
    this.chefConfirmedAt,
    this.aiParsedRawMessage,
    required this.createdAt,
    required this.updatedAt,
  });

  factory CateringOrder.fromMap(Map<String, dynamic> map, String docId) {
    return CateringOrder(
      id: docId,
      orderNumber: map['order_number'] ?? 'CAT-000',
      source: map['source'] ?? 'telegram',
      client: ClientInfo.fromMap(map['client'] ?? {}),
      eventDate: map['event_date'] ?? '',
      eventTime: map['event_time'] ?? '',
      deliveryType: map['delivery_type'] ?? 'delivery',
      deliveryAddress: map['delivery_address'] ?? 'Yetkazish manzili ko‘rsatilmagan',
      items: (map['items'] as List<dynamic>? ?? [])
          .map((item) => OrderItem.fromMap(item as Map<String, dynamic>))
          .toList(),
      totalPortions: (map['total_portions'] as num?)?.toInt() ?? 0,
      totalAmount: (map['total_amount'] as num?)?.toDouble() ?? 0.0,
      discountAmount: (map['discount_amount'] as num?)?.toDouble() ?? 0.0,
      finalAmount: (map['final_amount'] as num?)?.toDouble() ?? 0.0,
      payment: PaymentInfo.fromMap(map['payment'] ?? {}),
      status: map['status'] ?? 'review_pending',
      approvedBy: map['approved_by'],
      chefConfirmedAt: map['chef_confirmed_at'],
      aiParsedRawMessage: map['ai_parsed_raw_message'],
      createdAt: map['created_at'] ?? '',
      updatedAt: map['updated_at'] ?? '',
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'order_number': orderNumber,
      'source': source,
      'client': client.toMap(),
      'event_date': eventDate,
      'event_time': eventTime,
      'delivery_type': deliveryType,
      'delivery_address': deliveryAddress,
      'items': items.map((i) => i.toMap()).toList(),
      'total_portions': totalPortions,
      'total_amount': totalAmount,
      'discount_amount': discountAmount,
      'final_amount': finalAmount,
      'payment': payment.toMap(),
      'status': status,
      if (approvedBy != null) 'approved_by': approvedBy,
      if (chefConfirmedAt != null) 'chef_confirmed_at': chefConfirmedAt,
      if (aiParsedRawMessage != null) 'ai_parsed_raw_message': aiParsedRawMessage,
      'created_at': createdAt,
      'updated_at': updatedAt,
    };
  }

  CateringOrder copyWith({
    String? status,
    String? approvedBy,
    String? chefConfirmedAt,
    PaymentInfo? payment,
  }) {
    return CateringOrder(
      id: id,
      orderNumber: orderNumber,
      source: source,
      client: client,
      eventDate: eventDate,
      eventTime: eventTime,
      deliveryType: deliveryType,
      deliveryAddress: deliveryAddress,
      items: items,
      totalPortions: totalPortions,
      totalAmount: totalAmount,
      discountAmount: discountAmount,
      finalAmount: finalAmount,
      payment: payment ?? this.payment,
      status: status ?? this.status,
      approvedBy: approvedBy ?? this.approvedBy,
      chefConfirmedAt: chefConfirmedAt ?? this.chefConfirmedAt,
      aiParsedRawMessage: aiParsedRawMessage,
      createdAt: createdAt,
      updatedAt: DateTime.now().toIso8601String(),
    );
  }
}
