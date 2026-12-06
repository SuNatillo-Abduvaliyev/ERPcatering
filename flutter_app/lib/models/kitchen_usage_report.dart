// ==============================================================================
// OSHPAZ KUNLIK SARF HISOBOTI MODELI (KitchenUsageReport)
// Oshpaz ish yakunida pishirilgan taomlar + qo'shimcha mahsulotlar (yog', tuz,
// non, idish va h.k.) sarfini kiritib Menejerga tasdiqlashga yuboradi.
// Manager tasdiqlagach, ombordan faqat 1 marta (idempotent) kamaytiriladi.
// ==============================================================================

class KitchenUsageReportItem {
  final String ingredientId;
  final String ingredientName;
  final double plannedQuantity;
  final double actualQuantity;
  final String unit;
  final double varianceQuantity;
  final String? reason;

  KitchenUsageReportItem({
    required this.ingredientId,
    required this.ingredientName,
    required this.plannedQuantity,
    required this.actualQuantity,
    required this.unit,
    required this.varianceQuantity,
    this.reason,
  });

  factory KitchenUsageReportItem.fromMap(Map<String, dynamic> map) {
    return KitchenUsageReportItem(
      ingredientId: map['ingredient_id'] ?? '',
      ingredientName: map['ingredient_name'] ?? '',
      plannedQuantity: (map['planned_quantity'] as num?)?.toDouble() ?? 0.0,
      actualQuantity: (map['actual_quantity'] as num?)?.toDouble() ?? 0.0,
      unit: map['unit'] ?? 'kg',
      varianceQuantity: (map['variance_quantity'] as num?)?.toDouble() ?? 0.0,
      reason: map['reason'],
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'ingredient_id': ingredientId,
      'ingredient_name': ingredientName,
      'planned_quantity': plannedQuantity,
      'actual_quantity': actualQuantity,
      'unit': unit,
      'variance_quantity': varianceQuantity,
      if (reason != null) 'reason': reason,
    };
  }
}

class KitchenUsageReport {
  final String id;
  final String date;
  final String status; // 'pending_approval' | 'approved' | 'returned'
  final String idempotencyKey;
  final bool isStockDeducted;
  final String submittedByName;
  final String? managerComment;
  final double? totalCogsCost;
  final List<KitchenUsageReportItem> items;
  final String createdAt;
  final String updatedAt;

  KitchenUsageReport({
    required this.id,
    required this.date,
    required this.status,
    required this.idempotencyKey,
    required this.isStockDeducted,
    required this.submittedByName,
    this.managerComment,
    this.totalCogsCost,
    required this.items,
    required this.createdAt,
    required this.updatedAt,
  });

  factory KitchenUsageReport.fromMap(Map<String, dynamic> map, String docId) {
    return KitchenUsageReport(
      id: docId,
      date: map['date'] ?? '',
      status: map['status'] ?? 'pending_approval',
      idempotencyKey: map['idempotency_key'] ?? 'USAGE_$docId',
      isStockDeducted: map['is_stock_deducted'] == true,
      submittedByName: map['submitted_by_name'] ?? 'Bosh Oshpaz',
      managerComment: map['manager_comment'],
      totalCogsCost: (map['total_cogs_cost'] as num?)?.toDouble(),
      items: (map['items'] as List<dynamic>? ?? [])
          .map((e) => KitchenUsageReportItem.fromMap(e as Map<String, dynamic>))
          .toList(),
      createdAt: map['created_at'] ?? '',
      updatedAt: map['updated_at'] ?? '',
    );
  }
}
