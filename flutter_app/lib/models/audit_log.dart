class AuditLog {
  final String id;
  final String module; // orders, inventory, recipes, finance, ai
  final String action;
  final String performedById;
  final String performedByName;
  final String performedByRole;
  final String? idempotencyKey;
  final String details;
  final String? oldValue;
  final String? newValue;
  final String timestamp;

  AuditLog({
    required this.id,
    required this.module,
    required this.action,
    required this.performedById,
    required this.performedByName,
    required this.performedByRole,
    this.idempotencyKey,
    required this.details,
    this.oldValue,
    this.newValue,
    required this.timestamp,
  });

  factory AuditLog.fromMap(Map<String, dynamic> map, String docId) {
    return AuditLog(
      id: docId,
      module: map['module'] ?? 'orders',
      action: map['action'] ?? '',
      performedById: map['performed_by_id'] ?? '',
      performedByName: map['performed_by_name'] ?? 'Tizim',
      performedByRole: map['performed_by_role'] ?? 'admin',
      idempotencyKey: map['idempotency_key'],
      details: map['details'] ?? '',
      oldValue: map['old_value'],
      newValue: map['new_value'],
      timestamp: map['timestamp'] ?? '',
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'module': module,
      'action': action,
      'performed_by_id': performedById,
      'performed_by_name': performedByName,
      'performed_by_role': performedByRole,
      if (idempotencyKey != null) 'idempotency_key': idempotencyKey,
      'details': details,
      if (oldValue != null) 'old_value': oldValue,
      if (newValue != null) 'new_value': newValue,
      'timestamp': timestamp,
    };
  }
}
