// ==============================================================================
// FIREBASE CLOUD FIRESTORE SERVISI (FlutterFirebaseService)
// Barcha real-vaqtli oqimlar (Stream) va atomik yozishlar shu fayl orqali
// maxsus databaseId (`ai-studio-34bb5cd3-b215-44b9-b576-9411cedc5972`) bilan ishlaydi.
// ==============================================================================

import 'package:cloud_firestore/cloud_firestore.dart';
import '../config/firebase_options.dart';
import '../models/order.dart';
import '../models/group_order.dart';
import '../models/inventory_item.dart';
import '../models/dish.dart';
import '../models/finance.dart';
import '../models/audit_log.dart';
import '../models/kitchen_usage_report.dart';

class FlutterFirebaseService {
  final FirebaseFirestore _firestore;

  FlutterFirebaseService({FirebaseFirestore? firestore})
      : _firestore = firestore ??
            FirebaseFirestore.instanceFor(
              app: FirebaseFirestore.instance.app,
              databaseId: DefaultFirebaseOptions.databaseId,
            );

  /// 1. Korporativ va qo'lda kiritilgan buyurtmalar oqimi
  Stream<List<CateringOrder>> streamOrders() {
    return _firestore.collection('orders').snapshots().map((snapshot) {
      final list = snapshot.docs
          .map((doc) => CateringOrder.fromMap(doc.data(), doc.id))
          .toList();
      list.sort((a, b) => b.createdAt.compareTo(a.createdAt));
      return list;
    });
  }

  /// 2. Telegram guruh buyurtmalari oqimi (OsiyoCatering va IshonchliTaom)
  Stream<List<GroupOrder>> streamGroupOrders() {
    return _firestore.collection('group_orders').snapshots().map((snapshot) {
      final list = snapshot.docs
          .map((doc) => GroupOrder.fromMap(doc.data(), doc.id))
          .toList();
      list.sort((a, b) => b.createdAt.compareTo(a.createdAt));
      return list;
    });
  }

  /// 3. Ombor xomashyolari oqimi
  Stream<List<InventoryItem>> streamInventory() {
    return _firestore.collection('inventory_items').snapshots().map((snapshot) {
      final list = snapshot.docs
          .map((doc) => InventoryItem.fromMap(doc.data(), doc.id))
          .toList();
      list.sort((a, b) => a.name.compareTo(b.name));
      return list;
    });
  }

  /// 4. Taomlar menyusi oqimi
  Stream<List<Dish>> streamDishes() {
    return _firestore.collection('dishes').snapshots().map((snapshot) {
      return snapshot.docs
          .map((doc) => Dish.fromMap(doc.data(), doc.id))
          .toList();
    });
  }

  /// 5. Texnologik kartalar (retseptlar) oqimi
  Stream<Map<String, Recipe>> streamRecipes() {
    return _firestore.collection('recipes').snapshots().map((snapshot) {
      final Map<String, Recipe> map = {};
      for (final doc in snapshot.docs) {
        map[doc.id] = Recipe.fromMap(doc.data(), doc.id);
      }
      return map;
    });
  }

  /// 6. Audit jurnali oqimi
  Stream<List<AuditLog>> streamAuditLogs() {
    return _firestore.collection('audit_logs').snapshots().map((snapshot) {
      final list = snapshot.docs
          .map((doc) => AuditLog.fromMap(doc.data(), doc.id))
          .toList();
      list.sort((a, b) => b.timestamp.compareTo(a.timestamp));
      return list;
    });
  }

  /// 7. Kassa tranzaksiyalari oqimi
  Stream<List<CashTransaction>> streamTransactions() {
    return _firestore.collection('cash_transactions').snapshots().map((snapshot) {
      final list = snapshot.docs
          .map((doc) => CashTransaction.fromMap(doc.data(), doc.id))
          .toList();
      list.sort((a, b) => b.timestamp.compareTo(a.timestamp));
      return list;
    });
  }

  /// 8. Oshpaz kunlik sarf hisobotlari oqimi
  Stream<List<KitchenUsageReport>> streamKitchenUsageReports() {
    return _firestore.collection('kitchen_usage_reports').snapshots().map((snapshot) {
      final list = snapshot.docs
          .map((doc) => KitchenUsageReport.fromMap(doc.data(), doc.id))
          .toList();
      list.sort((a, b) => b.date.compareTo(a.date));
      return list;
    });
  }

  /// Buyurtmani saqlash yoki yangilash
  Future<void> saveOrder(CateringOrder order) async {
    await _firestore
        .collection('orders')
        .doc(order.id)
        .set(order.toMap(), SetOptions(merge: true));
  }

  /// Buyurtma statusini yangilash va o'zgarmas Audit jurnaliga yozish
  Future<void> updateOrderStatus({
    required CateringOrder order,
    required String newStatus,
    required String performedByName,
    required String role,
  }) async {
    final batch = _firestore.batch();
    final orderRef = _firestore.collection('orders').doc(order.id);
    final nowIso = DateTime.now().toIso8601String().substring(0, 16);

    final Map<String, dynamic> updateData = {
      'status': newStatus,
      'updated_at': nowIso,
    };

    if (newStatus == 'confirmed') {
      updateData['approved_by'] = performedByName;
    } else if (newStatus == 'in_preparation') {
      updateData['chef_confirmed_at'] = nowIso;
    }

    batch.set(orderRef, updateData, SetOptions(merge: true));

    final logRef = _firestore.collection('audit_logs').doc();
    final audit = AuditLog(
      id: logRef.id,
      module: 'orders',
      action: 'STATUS_CHANGED_TO_${newStatus.toUpperCase()}',
      performedById: 'user_mobile',
      performedByName: performedByName,
      performedByRole: role,
      idempotencyKey: 'APP_STATUS_${order.id}_$newStatus',
      details: '${order.orderNumber} holati $newStatus ga o‘zgartirildi',
      oldValue: order.status,
      newValue: newStatus,
      timestamp: nowIso,
    );
    batch.set(logRef, audit.toMap());

    await batch.commit();
  }

  /// Ombor qoldig'ini va o'rtacha xarid narxini atomik yangilash
  Future<void> updateInventoryStock({
    required String itemId,
    required double newStock,
    double? newAvgPrice,
    String? expiryDate,
    required String action,
    required String details,
    required String performedByName,
    required String role,
    String? oldValue,
  }) async {
    final batch = _firestore.batch();
    final itemRef = _firestore.collection('inventory_items').doc(itemId);
    final nowIso = DateTime.now().toIso8601String().substring(0, 16);

    final Map<String, dynamic> updateData = {
      'current_stock': newStock,
      'last_received_at': nowIso,
    };
    if (newAvgPrice != null) {
      updateData['avg_purchase_price'] = newAvgPrice;
    }
    if (expiryDate != null && expiryDate.isNotEmpty) {
      updateData['expiry_date'] = expiryDate;
    }

    batch.set(itemRef, updateData, SetOptions(merge: true));

    final logRef = _firestore.collection('audit_logs').doc();
    final audit = AuditLog(
      id: logRef.id,
      module: 'inventory',
      action: action,
      performedById: 'user_mobile',
      performedByName: performedByName,
      performedByRole: role,
      details: details,
      oldValue: oldValue,
      newValue: '$newStock',
      timestamp: nowIso,
    );
    batch.set(logRef, audit.toMap());

    await batch.commit();
  }

  /// Yangi ombor xomashyosini saqlash
  Future<void> saveInventoryItem(InventoryItem item) async {
    await _firestore
        .collection('inventory_items')
        .doc(item.id)
        .set(item.toMap(), SetOptions(merge: true));
  }

  /// Yangi taomni saqlash
  Future<void> saveDish(Dish dish) async {
    await _firestore
        .collection('dishes')
        .doc(dish.id)
        .set(dish.toMap(), SetOptions(merge: true));
  }

  /// Kassa tranzaksiyasini yozish
  Future<void> recordTransaction(CashTransaction tx) async {
    await _firestore
        .collection('cash_transactions')
        .doc(tx.id)
        .set(tx.toMap(), SetOptions(merge: true));
  }

  /// Texnologik kartani saqlash
  Future<void> saveRecipe(Recipe recipe) async {
    await _firestore
        .collection('recipes')
        .doc(recipe.id)
        .set(recipe.toMap(), SetOptions(merge: true));
  }

  /// Telegram guruh zakazi to'lov holatini yangilash (Admin / Manager)
  Future<void> updateGroupOrderPaymentStatus({
    required String orderId,
    required String paymentStatus,
    double? amount,
    String? note,
    required String updatedBy,
  }) async {
    final nowIso = DateTime.now().toIso8601String();
    await _firestore.collection('group_orders').doc(orderId).set({
      'paymentStatus': paymentStatus,
      if (amount != null) 'paidAmount': amount,
      'paymentUpdatedAt': nowIso,
      'paymentUpdatedBy': updatedBy,
      'isDebt': paymentStatus == 'debt',
      'debtSettled': paymentStatus == 'paid_cash' || paymentStatus == 'paid_card',
      if (paymentStatus == 'debt' && amount != null) 'debtAmount': amount,
      if (note != null) 'debtNote': note,
    }, SetOptions(merge: true));
  }

  /// Oshpaz sarf hisobotini Manager tomonidan tasdiqlash va ombordan 1 marta ayirish
  Future<bool> approveKitchenUsageReportAndDeductStock({
    required KitchenUsageReport report,
    required List<InventoryItem> inventory,
    required String reviewerName,
  }) async {
    if (report.isStockDeducted || report.status == 'approved') {
      return false; // Idempotentlik: allaqachon ayirilgan hisobotni ikkinchi marta ayirmaymiz
    }

    final batch = _firestore.batch();
    final nowIso = DateTime.now().toIso8601String().substring(0, 16);
    final invMap = {for (final item in inventory) item.id: item};

    double totalCogs = 0.0;
    for (final used in report.items) {
      if (used.actualQuantity <= 0) continue;
      final inv = invMap[used.ingredientId];
      if (inv == null) continue;
      final nextStock = (inv.currentStock - used.actualQuantity).clamp(0.0, double.infinity);
      totalCogs += used.actualQuantity * inv.avgPurchasePrice;
      batch.set(
        _firestore.collection('inventory_items').doc(inv.id),
        {'current_stock': double.parse(nextStock.toStringAsFixed(2))},
        SetOptions(merge: true),
      );
    }

    batch.set(
      _firestore.collection('kitchen_usage_reports').doc(report.id),
      {
        'status': 'approved',
        'is_stock_deducted': true,
        'total_cogs_cost': totalCogs.round(),
        'reviewed_by_name': reviewerName,
        'reviewed_at': nowIso,
        'updated_at': nowIso,
      },
      SetOptions(merge: true),
    );

    await batch.commit();
    return true;
  }

  /// Audit jurnaliga yozuv qo'shish
  Future<void> logAudit(AuditLog log) async {
    await _firestore
        .collection('audit_logs')
        .doc(log.id)
        .set(log.toMap(), SetOptions(merge: true));
  }
}
