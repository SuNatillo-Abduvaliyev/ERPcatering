class CashTransaction {
  final String id;
  final String idempotencyKey;
  final String type; // order_income, purchase_expense, operational_expense, debt_collection
  final double amount;
  final String paymentMethod; // cash, card, bank_transfer
  final String? referenceId;
  final String performedBy;
  final String description;
  final String timestamp;

  CashTransaction({
    required this.id,
    required this.idempotencyKey,
    required this.type,
    required this.amount,
    required this.paymentMethod,
    this.referenceId,
    required this.performedBy,
    required this.description,
    required this.timestamp,
  });

  factory CashTransaction.fromMap(Map<String, dynamic> map, String docId) {
    return CashTransaction(
      id: docId,
      idempotencyKey: map['idempotency_key'] ?? '',
      type: map['type'] ?? 'order_income',
      amount: (map['amount'] as num?)?.toDouble() ?? 0.0,
      paymentMethod: map['payment_method'] ?? 'cash',
      referenceId: map['reference_id'],
      performedBy: map['performed_by'] ?? 'Kassir',
      description: map['description'] ?? '',
      timestamp: map['timestamp'] ?? '',
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'idempotency_key': idempotencyKey,
      'type': type,
      'amount': amount,
      'payment_method': paymentMethod,
      if (referenceId != null) 'reference_id': referenceId,
      'performed_by': performedBy,
      'description': description,
      'timestamp': timestamp,
    };
  }
}
