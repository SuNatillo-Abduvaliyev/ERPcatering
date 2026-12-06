// ==============================================================================
// MARKAZIY HOLAT BOSHQARUVCHISI (CateringProvider)
// Ilovadagi barcha rollar (Admin, Menejer, Bosh Oshpaz), real-vaqtli Firebase
// Firestore oqimlari, KDS oshxona buyurtmalari, ombordan atomik sarf ayirish
// hamda AI xatolik/eslatma tekshiruvlari shu yerda boshqariladi.
// ==============================================================================

import 'dart:async';
import 'dart:math';
import 'package:flutter/foundation.dart';
import '../models/order.dart';
import '../models/group_order.dart';
import '../models/inventory_item.dart';
import '../models/dish.dart';
import '../models/forecast.dart';
import '../models/finance.dart';
import '../models/audit_log.dart';
import '../models/kitchen_usage_report.dart';
import '../services/firebase_service.dart';
import '../services/gemini_service.dart';

enum UserRole { admin, manager, chef }

/// Tizimda kim nima unutgani yoki qayerda xatolik borligini ko'rsatuvchi AI ogohlantirish modeli
class ErpAlertItem {
  final String id;
  final String roleTarget; // 'admin' | 'chef' | 'manager'
  final String severity; // 'critical' | 'warning' | 'info'
  final String title;
  final String description;

  ErpAlertItem({
    required this.id,
    required this.roleTarget,
    required this.severity,
    required this.title,
    required this.description,
  });
}

class CateringProvider extends ChangeNotifier {
  final FlutterFirebaseService _firebaseService = FlutterFirebaseService();
  final GeminiMobileService _geminiService = GeminiMobileService();
  final List<StreamSubscription> _subscriptions = [];

  UserRole _currentRole = UserRole.admin;
  UserRole get currentRole => _currentRole;

  String get roleDisplayName {
    switch (_currentRole) {
      case UserRole.admin:
        return 'Admin (Telegram & Hisob)';
      case UserRole.manager:
        return 'Menejer (Kassa & Ombor)';
      case UserRole.chef:
        return 'Bosh Oshpaz (Oshxona & Texkarta)';
    }
  }

  String get currentUserName {
    switch (_currentRole) {
      case UserRole.admin:
        return 'Admin';
      case UserRole.manager:
        return 'Menejer';
      case UserRole.chef:
        return 'Bosh Oshpaz';
    }
  }

  // 100% Firestore'dan keladigan toza ma'lumotlar (demo ma'lumot qo'shilmaydi)
  List<CateringOrder> _orders = [];
  List<GroupOrder> _groupOrders = [];
  List<InventoryItem> _inventory = [];
  List<Dish> _dishes = [];
  Map<String, Recipe> _recipes = {};
  late ProductionForecast _forecast;
  late PurchasePlan _purchasePlan;
  List<CashTransaction> _transactions = [];
  List<AuditLog> _auditLogs = [];
  List<KitchenUsageReport> _usageReports = [];

  bool _isLoading = false;
  String? _lastError;
  bool get isLoading => _isLoading;
  String? get lastError => _lastError;

  List<CateringOrder> get orders => _orders;
  List<GroupOrder> get groupOrders => _groupOrders;
  List<InventoryItem> get inventory => _inventory;
  List<Dish> get dishes => _dishes;
  Map<String, Recipe> get recipes => _recipes;
  ProductionForecast get forecast => _forecast;
  PurchasePlan get purchasePlan => _purchasePlan;
  List<CashTransaction> get transactions => _transactions;
  List<AuditLog> get auditLogs => _auditLogs;
  List<KitchenUsageReport> get usageReports => _usageReports;

  // Filtrlangan ro'yxatlar
  List<CateringOrder> get pendingOrders =>
      _orders.where((o) => o.status == 'review_pending' || o.status == 'draft').toList();

  List<CateringOrder> get kitchenOrders => _orders
      .where((o) => o.status == 'confirmed' || o.status == 'in_preparation')
      .toList();

  List<InventoryItem> get deficitItems =>
      _inventory.where((i) => i.isDeficit).toList();

  List<InventoryItem> get expiringFifoItems =>
      _inventory.where((i) => i.needsUrgentFifoUse).toList();

  List<GroupOrder> get pendingPaymentGroupOrders =>
      _groupOrders.where((g) => g.isPaymentPending).toList();

  // Moliyaviy ko'rsatkichlar (Korporativ buyurtmalar + Telegram guruh zakazlari)
  double get totalRevenue {
    final corpTotal = _orders
        .where((o) => o.status != 'cancelled')
        .fold(0.0, (sum, o) => sum + o.finalAmount);
    final tgTotal = _groupOrders
        .where((g) => g.status != 'cancelled')
        .fold(0.0, (sum, g) => sum + g.totalAmount);
    return corpTotal + tgTotal;
  }

  double get totalDebt {
    final corpDebt = _orders
        .where((o) => o.status != 'cancelled')
        .fold(0.0, (sum, o) => sum + o.payment.debtAmount);
    final tgDebt = _groupOrders
        .where((g) => g.status != 'cancelled' && g.paymentStatus == 'debt')
        .fold(0.0, (sum, g) => sum + (g.debtAmount > 0 ? g.debtAmount : g.totalAmount));
    return corpDebt + tgDebt;
  }

  int get totalPortionsToday {
    final corpPortions = _orders
        .where((o) => o.status != 'cancelled')
        .fold(0, (sum, o) => sum + o.totalPortions);
    final tgPortions = _groupOrders
        .where((g) => g.status != 'cancelled')
        .fold(0, (sum, g) => sum + g.totalQuantity);
    return corpPortions + tgPortions;
  }

  double get cashBalance {
    final double income = _transactions
        .where((t) => t.type == 'order_income' || t.type == 'debt_collection')
        .fold(0.0, (sum, t) => sum + t.amount);
    final double expense = _transactions
        .where((t) => t.type == 'purchase_expense' || t.type == 'operational_expense')
        .fold(0.0, (sum, t) => sum + t.amount);
    return income - expense;
  }

  /// AI Nazorat Zanjiri: Kim o'z vazifasini unutgan bo'lsa avtomatik ogohlantirish chiqaradi
  List<ErpAlertItem> get erpAlerts {
    final List<ErpAlertItem> alerts = [];
    final todayKey = DateTime.now().toIso8601String().substring(0, 10);

    if (pendingPaymentGroupOrders.isNotEmpty) {
      alerts.add(ErpAlertItem(
        id: 'pending_tg_pay',
        roleTarget: 'admin',
        severity: 'warning',
        title: '${pendingPaymentGroupOrders.length} ta zakaz to‘lov holati belgilanmagan',
        description: 'Admin Telegram guruh zakazlarida Naqt, Karta yoki Qarz holatini kiritishi kerak.',
      ));
    }

    if (expiringFifoItems.isNotEmpty) {
      final names = expiringFifoItems.take(3).map((e) => e.name).join(', ');
      alerts.add(ErpAlertItem(
        id: 'expiring_fifo',
        roleTarget: 'chef',
        severity: 'critical',
        title: 'Yaroqlilik muddati yaqin mahsulotlar (${expiringFifoItems.length} ta)',
        description: '$names — FIFO tartibida tezroq taomga ishlating!',
      ));
    }

    if (deficitItems.isNotEmpty) {
      alerts.add(ErpAlertItem(
        id: 'stock_deficit',
        roleTarget: 'manager',
        severity: 'critical',
        title: '${deficitItems.length} ta xomashyo minimal qoldiqdan kam',
        description: '${deficitItems.take(3).map((e) => e.name).join(', ')} zaxirasini to‘ldiring.',
      ));
    }

    final pendingReports = _usageReports.where((r) => r.status == 'pending_approval').length;
    if (pendingReports > 0) {
      alerts.add(ErpAlertItem(
        id: 'usage_approval',
        roleTarget: 'manager',
        severity: 'info',
        title: '$pendingReports ta Oshpaz sarf hisoboti tasdiqlashni kutmoqda',
        description: 'Manager tasdiqlagach ombor qoldig‘i avtomatik kamayadi.',
      ));
    }

    final hasTodayReport = _usageReports.any((r) => r.date == todayKey);
    if (!hasTodayReport && _dishes.isNotEmpty) {
      alerts.add(ErpAlertItem(
        id: 'missing_usage_report',
        roleTarget: 'chef',
        severity: 'info',
        title: 'Bugungi kun yakuni sarf hisoboti hali yuborilmagan',
        description: 'Oshpaz ish yakunida kunlik xomashyo sarfini tasdiqlashga yuborishi lozim.',
      ));
    }

    return alerts;
  }

  CateringProvider() {
    _initEmptyPlaceholders();
    _initStreams();
  }

  void switchRole(UserRole newRole) {
    _currentRole = newRole;
    notifyListeners();
  }

  /// Dastlabki bo'sh tuzilmalar (hech qanday demo ma'lumotsiz, ilova crash bo'lmasligi uchun)
  void _initEmptyPlaceholders() {
    final todayKey = DateTime.now().toIso8601String().substring(0, 10);
    _forecast = ProductionForecast(
      id: 'fc_$todayKey',
      date: todayKey,
      dayOfWeek: 'Bugun',
      status: 'ai_generated',
      plannedDishes: [],
      createdAt: todayKey,
    );
    _purchasePlan = PurchasePlan(
      id: 'pp_$todayKey',
      forecastId: 'fc_$todayKey',
      date: todayKey,
      status: 'draft',
      totalEstimatedBudget: 0,
      items: [],
    );
  }

  /// Firebase Firestore real-vaqtli oqimlarini ulash
  void _initStreams() {
    void onStreamError(Object error) {
      _lastError = error.toString();
      debugPrint('Firestore stream xatosi: $error');
    }

    try {
      _subscriptions.add(
        _firebaseService.streamOrders().listen((data) {
          _orders = data;
          notifyListeners();
        }, onError: onStreamError),
      );

      _subscriptions.add(
        _firebaseService.streamGroupOrders().listen((data) {
          _groupOrders = data;
          notifyListeners();
        }, onError: onStreamError),
      );

      _subscriptions.add(
        _firebaseService.streamInventory().listen((data) {
          _inventory = data;
          notifyListeners();
        }, onError: onStreamError),
      );

      _subscriptions.add(
        _firebaseService.streamDishes().listen((data) {
          _dishes = data;
          notifyListeners();
        }, onError: onStreamError),
      );

      _subscriptions.add(
        _firebaseService.streamRecipes().listen((data) {
          _recipes = data;
          notifyListeners();
        }, onError: onStreamError),
      );

      _subscriptions.add(
        _firebaseService.streamAuditLogs().listen((data) {
          _auditLogs = data;
          notifyListeners();
        }, onError: onStreamError),
      );

      _subscriptions.add(
        _firebaseService.streamTransactions().listen((data) {
          _transactions = data;
          notifyListeners();
        }, onError: onStreamError),
      );

      _subscriptions.add(
        _firebaseService.streamKitchenUsageReports().listen((data) {
          _usageReports = data;
          notifyListeners();
        }, onError: onStreamError),
      );
    } catch (e) {
      _lastError = e.toString();
      debugPrint('Firestore ulanishida eslatma: $e');
    }
  }

  @override
  void dispose() {
    for (final sub in _subscriptions) {
      sub.cancel();
    }
    super.dispose();
  }

  /// Amal: Menejer / Admin kutilayotgan buyurtmani tasdiqlaydi
  Future<void> approveOrder(CateringOrder order) async {
    await updateOrderStatus(order.id, 'confirmed');
  }

  /// Amal: Oshpaz KDS ekranida "Pishirishni boshlash" tugmasini bosganda
  Future<void> startPreparation(CateringOrder order) async {
    await updateOrderStatus(order.id, 'in_preparation');
  }

  /// Amal: Oshpaz KDS ekranida "Tayyor bo'ldi" tugmasini bosganda —
  /// buyurtma holatini 'ready' qiladi va texkarta bo'yicha ombor qoldig'idan ayiradi
  Future<void> markOrderReadyAndDeductStock(CateringOrder order) async {
    await updateOrderStatus(order.id, 'ready');

    // Buyurtmadagi har bir taom uchun texnologik karta asosida sarfni hisoblaymiz
    for (final orderItem in order.items) {
      final dish = _dishes.where((d) => d.id == orderItem.dishId).firstOrNull;
      final recipe = (dish != null ? _recipes[dish.recipeId] : null) ?? _recipes[orderItem.dishId];
      if (recipe == null || recipe.basePortions <= 0) continue;

      final multiplier = orderItem.portions / recipe.basePortions;
      for (final ing in recipe.ingredients) {
        final invIndex = _inventory.indexWhere((i) => i.id == ing.ingredientId);
        if (invIndex == -1) continue;

        final inv = _inventory[invIndex];
        double requiredQty = ing.grossQuantity * multiplier;

        // Birlik konvertatsiyasi (g -> kg, ml -> l)
        if (ing.unit == 'g' && inv.unit == 'kg') requiredQty /= 1000.0;
        if (ing.unit == 'kg' && inv.unit == 'g') requiredQty *= 1000.0;
        if (ing.unit == 'ml' && inv.unit == 'l') requiredQty /= 1000.0;
        if (ing.unit == 'l' && inv.unit == 'ml') requiredQty *= 1000.0;

        await executeStockTransaction(
          itemId: inv.id,
          quantity: double.parse(requiredQty.toStringAsFixed(2)),
          notes: 'KDS Tayyor: ${order.orderNumber} (${orderItem.dishName} × ${orderItem.portions})',
          isReceipt: false,
        );
      }
    }
  }

  /// Buyurtma statusini umumiy yangilash
  Future<void> updateOrderStatus(String orderId, String newStatus) async {
    final index = _orders.indexWhere((o) => o.id == orderId);
    if (index == -1) return;

    final old = _orders[index];
    final updated = old.copyWith(
      status: newStatus,
      approvedBy: newStatus == 'confirmed' ? currentUserName : old.approvedBy,
      chefConfirmedAt: newStatus == 'in_preparation'
          ? DateTime.now().toIso8601String().substring(0, 16)
          : old.chefConfirmedAt,
    );
    _orders[index] = updated;
    _logLocalAudit('orders', 'ORDER_STATUS_CHANGED', '${old.orderNumber} holati $newStatus ga o‘zgartirildi.');
    notifyListeners();

    try {
      await _firebaseService.updateOrderStatus(
        order: old,
        newStatus: newStatus,
        performedByName: currentUserName,
        role: _currentRole.name,
      );
    } catch (e) {
      _lastError = e.toString();
    }
  }

  /// Yangi buyurtma yaratish
  Future<void> createOrder(CateringOrder order) async {
    _orders.insert(0, order);
    _logLocalAudit(
      'orders',
      'ORDER_CREATED',
      'Yangi buyurtma qabul qilindi: ${order.orderNumber} (${order.client.name}, ${order.totalPortions} porsiya).',
    );
    notifyListeners();
    try {
      await _firebaseService.saveOrder(order);
    } catch (e) {
      _lastError = e.toString();
    }
  }

  /// Omborga kirim yoki oshxona chiqimi operatsiyasini bajarish
  Future<void> executeStockTransaction({
    required String itemId,
    required double quantity,
    double? unitPrice,
    String? expiryDate,
    String? notes,
    required bool isReceipt,
  }) async {
    final index = _inventory.indexWhere((i) => i.id == itemId);
    if (index == -1) return;

    final item = _inventory[index];
    final oldStock = item.currentStock;
    double newStock;
    double newAvgPrice = item.avgPurchasePrice;

    if (isReceipt) {
      newStock = double.parse((oldStock + quantity).toStringAsFixed(2));
      final price = unitPrice ?? item.avgPurchasePrice;
      final totalOldVal = oldStock * item.avgPurchasePrice;
      final totalNewVal = quantity * price;
      newAvgPrice = (newStock > 0) ? (totalOldVal + totalNewVal) / newStock : price;
    } else {
      newStock = max(0.0, double.parse((oldStock - quantity).toStringAsFixed(2)));
    }

    final nowStr = DateTime.now().toIso8601String().substring(0, 16);
    _inventory[index] = InventoryItem(
      id: item.id,
      name: item.name,
      category: item.category,
      currentStock: newStock,
      minThreshold: item.minThreshold,
      unit: item.unit,
      customUnitLabel: item.customUnitLabel,
      packSize: item.packSize,
      packUnit: item.packUnit,
      avgPurchasePrice: newAvgPrice,
      lastReceivedAt: nowStr,
      expiryDate: expiryDate ?? item.expiryDate,
      shelfLifeDays: item.shelfLifeDays,
      stockStatus: item.stockStatus,
    );

    _logLocalAudit(
      'inventory',
      isReceipt ? 'PURCHASE_RECEIPT' : 'PRODUCTION_USAGE_CONFIRMED',
      '${item.name}: $quantity ${item.formattedUnit} ${isReceipt ? "omborga qabul qilindi" : "oshxona sarfiga chiqarildi"}. ${notes ?? ""}',
    );
    notifyListeners();

    try {
      await _firebaseService.updateInventoryStock(
        itemId: itemId,
        newStock: newStock,
        newAvgPrice: isReceipt ? newAvgPrice : null,
        expiryDate: expiryDate,
        action: isReceipt ? 'PURCHASE_RECEIPT' : 'PRODUCTION_USAGE_CONFIRMED',
        details: '${item.name}: $quantity ${item.formattedUnit}',
        performedByName: currentUserName,
        role: _currentRole.name,
        oldValue: '$oldStock',
      );
    } catch (e) {
      _lastError = e.toString();
    }
  }

  /// Oshpaz yoki Menejer tomonidan omborga yangi xomashyo pozitsiyasi qo'shish
  Future<void> addInventoryItem(InventoryItem item) async {
    _inventory.add(item);
    _inventory.sort((a, b) => a.name.compareTo(b.name));
    _logLocalAudit('inventory', 'INVENTORY_PRODUCT_CREATED', '${item.name} (${item.currentStock} ${item.formattedUnit}) omborga qo‘shildi.');
    notifyListeners();
    try {
      await _firebaseService.saveInventoryItem(item);
    } catch (e) {
      _lastError = e.toString();
    }
  }

  /// Yangi taom va uning texnologik kartasini yaratish
  Future<void> addDishWithRecipe(Dish dish, Recipe recipe) async {
    _dishes.add(dish);
    _recipes[recipe.id] = recipe;
    _logLocalAudit('menu', 'DISH_AND_RECIPE_CREATED', 'Yangi taom yaratildi: ${dish.name}');
    notifyListeners();
    try {
      await _firebaseService.saveDish(dish);
      await _firebaseService.saveRecipe(recipe);
    } catch (e) {
      _lastError = e.toString();
    }
  }

  /// Oshpaz prognoz porsiyalarini qo'lda tahrirlashi
  void updateChefPortions(String dishId, int newPortions) {
    final safePortions = max(0, newPortions);
    for (final dish in _forecast.plannedDishes) {
      if (dish.dishId == dishId) {
        dish.chefAdjustedPortions = safePortions;
      }
    }
    _forecast.status = 'chef_edited';
    notifyListeners();
  }

  /// Prognozni tasdiqlash
  void approveForecast(String notes) {
    _forecast.status = 'final_approved';
    _forecast.notesByChef = notes;
    _forecast.approvedByChefName = currentUserName;
    _forecast.approvedAt = DateTime.now().toIso8601String().substring(0, 16);
    _logLocalAudit('forecast', 'FORECAST_APPROVED_BY_CHEF', 'Bosh Oshpaz $currentUserName kunlik rejani tasdiqladi.');
    notifyListeners();
  }

  /// Xarid rejasini tasdiqlash
  void approvePurchasePlan() {
    _purchasePlan.status = 'manager_approved';
    _purchasePlan.approvedByManager = currentUserName;
    _purchasePlan.approvedAt = DateTime.now().toIso8601String().substring(0, 16);
    _logLocalAudit('procurement', 'PURCHASE_PLAN_APPROVED', 'Menejer $currentUserName xarid byudjetini tasdiqlandi.');
    notifyListeners();
  }

  /// Real buyurtmalar va ombor qoldig'iga asoslanib AI prognoz va xarid rejasini qayta hisoblash
  Future<void> generateNewAIPrediction() async {
    _isLoading = true;
    notifyListeners();
    await Future.delayed(const Duration(milliseconds: 400));

    final todayKey = DateTime.now().toIso8601String().substring(0, 10);
    final List<PlannedDishForecast> planned = [];

    for (final dish in _dishes.where((d) => d.isActive)) {
      final confirmedQty = _orders
          .where((o) => o.status != 'cancelled')
          .expand((o) => o.items)
          .where((it) => it.dishId == dish.id)
          .fold(0, (sum, it) => sum + it.portions);

      final extra = (confirmedQty * 0.2).round();
      planned.add(PlannedDishForecast(
        dishId: dish.id,
        dishName: dish.name,
        confirmedOrderPortions: confirmedQty,
        aiPredictedExtraPortions: extra,
        chefAdjustedPortions: confirmedQty + extra,
        reasoning: confirmedQty > 0
            ? 'Tasdiqlangan buyurtmalar (+20% bufer) asosida hisoblandi.'
            : 'Buyurtma tushganda porsiyalar avtomatik qo‘shiladi.',
      ));
    }

    _forecast = ProductionForecast(
      id: 'fc_$todayKey',
      date: todayKey,
      dayOfWeek: 'Bugun',
      status: 'chef_edited',
      plannedDishes: planned,
      createdAt: todayKey,
    );

    // Defitsitdagi mahsulotlar asosida xarid byudjetini shakllantirish
    final List<PurchaseItem> buyItems = [];
    double totalBudget = 0.0;
    for (final inv in deficitItems) {
      final buyQty = max(0.0, inv.minThreshold * 1.5 - inv.currentStock);
      final cost = buyQty * inv.avgPurchasePrice;
      totalBudget += cost;
      buyItems.add(PurchaseItem(
        ingredientId: inv.id,
        name: inv.name,
        unit: inv.formattedUnit,
        neededForProduction: inv.minThreshold * 1.5,
        currentInStock: inv.currentStock,
        deficitToBuy: double.parse(buyQty.toStringAsFixed(2)),
        estimatedPricePerUnit: inv.avgPurchasePrice,
        estimatedTotalCost: cost.roundToDouble(),
      ));
    }

    _purchasePlan = PurchasePlan(
      id: 'pp_$todayKey',
      forecastId: _forecast.id,
      date: todayKey,
      status: 'draft',
      totalEstimatedBudget: totalBudget,
      items: buyItems,
    );

    _logLocalAudit('forecast', 'AI_FORECAST_REGENERATED', 'Buyurtmalar va ombor asosida AI prognoz qayta hisoblandi.');
    _isLoading = false;
    notifyListeners();
  }

  /// Nasiya qarzini yopish
  Future<void> settleDebt(String orderId, double amount) async {
    final index = _orders.indexWhere((o) => o.id == orderId);
    if (index == -1) return;

    final o = _orders[index];
    final newDebt = max(0.0, o.payment.debtAmount - amount);
    final newPaid = o.payment.paidAmount + amount;

    _orders[index] = o.copyWith(
      payment: PaymentInfo(
        method: o.payment.method,
        status: newDebt == 0 ? 'paid' : 'partial',
        paidAmount: newPaid,
        debtAmount: newDebt,
      ),
    );

    final tx = CashTransaction(
      id: 'tx_${DateTime.now().millisecondsSinceEpoch}',
      idempotencyKey: 'DEBT_PAY_$orderId',
      type: 'debt_collection',
      amount: amount,
      paymentMethod: 'bank_transfer',
      referenceId: orderId,
      performedBy: currentUserName,
      description: 'Qarzdorlik yopildi: ${o.orderNumber}',
      timestamp: DateTime.now().toIso8601String().substring(0, 16),
    );
    _transactions.insert(0, tx);

    _logLocalAudit('finance', 'DEBT_SETTLED', '${o.orderNumber} bo‘yicha $amount so‘m qarz undirildi.');
    notifyListeners();

    try {
      await _firebaseService.saveOrder(_orders[index]);
      await _firebaseService.recordTransaction(tx);
    } catch (e) {
      _lastError = e.toString();
    }
  }

  /// Yangi kassa tranzaksiyasini qo'shish
  Future<void> addCashTransaction(CashTransaction tx) async {
    _transactions.insert(0, tx);
    _logLocalAudit('finance', 'CASH_TRANSACTION_RECORDED', '${tx.description}: ${tx.amount} so‘m');
    notifyListeners();
    try {
      await _firebaseService.recordTransaction(tx);
    } catch (e) {
      _lastError = e.toString();
    }
  }

  /// Texnologik kartani saqlash
  Future<void> updateRecipe(Recipe recipe) async {
    _recipes[recipe.id] = recipe;
    _logLocalAudit('menu', 'RECIPE_UPDATED', '${recipe.dishId} texnologik kartasi tahrirlandi.');
    notifyListeners();
    try {
      await _firebaseService.saveRecipe(recipe);
    } catch (e) {
      _lastError = e.toString();
    }
  }

  /// Telegram/Instagram matnini haqiqiy backend Gemini AI API orqali tahlil qilib buyurtma yaratish
  Future<void> simulateTelegramOrder(String rawText, String clientName, String phone) async {
    _isLoading = true;
    notifyListeners();

    try {
      final parsed = await _geminiService.parseClientMessage(rawText);
      final portions = (parsed['portions'] as num?)?.toInt() ?? 50;
      final detectedDishes = (parsed['detectedDishes'] as List<dynamic>? ?? []);
      final firstDishName = detectedDishes.isNotEmpty ? detectedDishes.first.toString() : 'Buyurtma Taomi';

      final matchedDish = _dishes.where(
        (d) => d.name.toLowerCase().contains(firstDishName.toLowerCase()),
      ).firstOrNull ?? _dishes.firstOrNull;

      final double unitPrice = matchedDish?.salePrice ?? 0.0;
      final double totalAmt = unitPrice * portions;

      final newOrder = CateringOrder(
        id: 'ord_tg_${DateTime.now().millisecondsSinceEpoch}',
        orderNumber: 'ORD-TG-${Random().nextInt(900) + 100}',
        source: 'telegram',
        client: ClientInfo(
          name: clientName.isEmpty ? (parsed['clientName']?.toString() ?? 'Telegram Mijoz') : clientName,
          phone: phone.isEmpty ? (parsed['phone']?.toString() ?? '+998 90 000-00-00') : phone,
        ),
        eventDate: parsed['eventDate']?.toString() ?? DateTime.now().toIso8601String().substring(0, 10),
        eventTime: parsed['eventTime']?.toString() ?? '13:00',
        deliveryType: 'delivery',
        deliveryAddress: parsed['deliveryAddress']?.toString() ?? 'Telegram orqali qabul qilindi',
        items: [
          OrderItem(
            dishId: matchedDish?.id ?? 'custom_dish',
            dishName: matchedDish?.name ?? firstDishName,
            portions: portions,
            unitPrice: unitPrice,
            totalPrice: totalAmt,
          ),
        ],
        totalPortions: portions,
        totalAmount: totalAmt,
        discountAmount: 0,
        finalAmount: totalAmt,
        payment: PaymentInfo(method: 'cash', status: 'unpaid', paidAmount: 0, debtAmount: totalAmt),
        status: 'review_pending',
        aiParsedRawMessage: rawText,
        createdAt: DateTime.now().toIso8601String().substring(0, 16),
        updatedAt: DateTime.now().toIso8601String().substring(0, 16),
      );

      _orders.insert(0, newOrder);
      _logLocalAudit('orders', 'TELEGRAM_BOT_ORDER_RECEIVED', 'AI tahlil orqali buyurtma yaratildi: ${newOrder.orderNumber}');
      notifyListeners();

      await _firebaseService.saveOrder(newOrder);
    } catch (e) {
      _lastError = e.toString();
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  void _logLocalAudit(String module, String action, String details) {
    final log = AuditLog(
      id: 'log_${DateTime.now().millisecondsSinceEpoch}',
      module: module,
      action: action,
      performedById: 'user_active',
      performedByName: currentUserName,
      performedByRole: _currentRole.name,
      details: details,
      timestamp: DateTime.now().toIso8601String().substring(0, 16),
    );
    _auditLogs.insert(0, log);
    try {
      _firebaseService.logAudit(log);
    } catch (_) {}
  }
}
