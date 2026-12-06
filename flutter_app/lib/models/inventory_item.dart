// ==============================================================================
// OMBOR MAHSULOTI MODELI (InventoryItem)
// Firestore'dagi `inventory_items` kolleksiyasi bilan to'g'ridan-to'g'ri sinxronlanadi.
// Yaroqlilik muddati (FIFO), qadoq birliklari (quti/pachka) va defitsit chegarasini saqlaydi.
// ==============================================================================

class InventoryItem {
  final String id;
  final String name;
  final String category; // meat, grains, vegetables, dairy, spices, oil, packaging yoki custom
  final double currentStock;
  final double minThreshold;
  final String unit; // kg, g, l, ml, pcs, quti, pachka, other
  final String? customUnitLabel;
  final double? packSize;
  final String? packUnit;
  final double avgPurchasePrice;
  final String? lastReceivedAt;
  final String? expiryDate; // YYYY-MM-DD formatida yaroqlilik muddati
  final int? shelfLifeDays; // Necha kun saqlanishi
  final String? stockStatus; // fresh, use_soon, expired

  InventoryItem({
    required this.id,
    required this.name,
    required this.category,
    required this.currentStock,
    required this.minThreshold,
    required this.unit,
    this.customUnitLabel,
    this.packSize,
    this.packUnit,
    required this.avgPurchasePrice,
    this.lastReceivedAt,
    this.expiryDate,
    this.shelfLifeDays,
    this.stockStatus,
  });

  /// Web dashboard va grafik komponentlari bilan moslik uchun getter
  double get minStockAlert => minThreshold;

  /// Mahsulot minimal chegaradan kamayib ketganligini aniqlaydi
  bool get isDeficit => currentStock <= minThreshold;

  /// Birlik nomini o'zbek tilida chiroyli ko'rsatadi
  String get formattedUnit {
    switch (unit) {
      case 'l':
        return 'litr';
      case 'pcs':
        return 'dona';
      case 'other':
        return (customUnitLabel != null && customUnitLabel!.trim().isNotEmpty)
            ? customUnitLabel!.trim()
            : 'boshqa';
      default:
        return unit;
    }
  }

  /// Yaroqlilik muddatigacha qolgan kunlar soni (agar kiritilmagan bo'lsa null)
  int? get daysUntilExpiry {
    if (expiryDate == null || expiryDate!.length < 10) return null;
    final parsed = DateTime.tryParse(expiryDate!.substring(0, 10));
    if (parsed == null) return null;
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final exp = DateTime(parsed.year, parsed.month, parsed.day);
    return exp.difference(today).inDays;
  }

  /// Tezroq ishlatish kerakmi (muddati o'tgan yoki 3 kun ichida tugaydi)?
  bool get needsUrgentFifoUse {
    final days = daysUntilExpiry;
    return currentStock > 0 && days != null && days <= 3;
  }

  factory InventoryItem.fromMap(Map<String, dynamic> map, String docId) {
    return InventoryItem(
      id: docId,
      name: map['name'] ?? '',
      category: map['category'] ?? 'grains',
      currentStock: (map['current_stock'] as num?)?.toDouble() ?? 0.0,
      minThreshold: ((map['min_stock_alert'] ?? map['min_threshold']) as num?)?.toDouble() ?? 10.0,
      unit: map['unit'] ?? 'kg',
      customUnitLabel: map['custom_unit_label'],
      packSize: (map['pack_size'] as num?)?.toDouble(),
      packUnit: map['pack_unit'],
      avgPurchasePrice: (map['avg_purchase_price'] as num?)?.toDouble() ?? 0.0,
      lastReceivedAt: map['last_received_at'],
      expiryDate: map['expiry_date'],
      shelfLifeDays: (map['shelf_life_days'] as num?)?.toInt(),
      stockStatus: map['stock_status'],
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'name': name,
      'category': category,
      'current_stock': currentStock,
      'min_stock_alert': minThreshold,
      'min_threshold': minThreshold,
      'unit': unit,
      if (customUnitLabel != null) 'custom_unit_label': customUnitLabel,
      if (packSize != null) 'pack_size': packSize,
      if (packUnit != null) 'pack_unit': packUnit,
      'avg_purchase_price': avgPurchasePrice,
      if (lastReceivedAt != null) 'last_received_at': lastReceivedAt,
      if (expiryDate != null) 'expiry_date': expiryDate,
      if (shelfLifeDays != null) 'shelf_life_days': shelfLifeDays,
      if (stockStatus != null) 'stock_status': stockStatus,
    };
  }
}
