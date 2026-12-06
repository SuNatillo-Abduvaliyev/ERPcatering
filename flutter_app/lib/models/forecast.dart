class PlannedDishForecast {
  final String dishId;
  final String dishName;
  final int confirmedOrderPortions;
  final int aiPredictedExtraPortions;
  int chefAdjustedPortions;
  final String? reasoning;

  PlannedDishForecast({
    required this.dishId,
    required this.dishName,
    required this.confirmedOrderPortions,
    required this.aiPredictedExtraPortions,
    required this.chefAdjustedPortions,
    this.reasoning,
  });

  factory PlannedDishForecast.fromMap(Map<String, dynamic> map) {
    return PlannedDishForecast(
      dishId: map['dish_id'] ?? '',
      dishName: map['dish_name'] ?? '',
      confirmedOrderPortions: (map['confirmed_order_portions'] as num?)?.toInt() ?? 0,
      aiPredictedExtraPortions: (map['ai_predicted_extra_portions'] as num?)?.toInt() ?? 0,
      chefAdjustedPortions: (map['chef_adjusted_portions'] as num?)?.toInt() ?? 0,
      reasoning: map['reasoning'],
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'dish_id': dishId,
      'dish_name': dishName,
      'confirmed_order_portions': confirmedOrderPortions,
      'ai_predicted_extra_portions': aiPredictedExtraPortions,
      'chef_adjusted_portions': chefAdjustedPortions,
      if (reasoning != null) 'reasoning': reasoning,
    };
  }
}

class ProductionForecast {
  final String id;
  final String date;
  final String dayOfWeek;
  String status; // ai_generated, chef_edited, final_approved
  final List<PlannedDishForecast> plannedDishes;
  String? notesByChef;
  String? approvedByChefName;
  String? approvedAt;
  final String createdAt;

  ProductionForecast({
    required this.id,
    required this.date,
    required this.dayOfWeek,
    required this.status,
    required this.plannedDishes,
    this.notesByChef,
    this.approvedByChefName,
    this.approvedAt,
    required this.createdAt,
  });

  factory ProductionForecast.fromMap(Map<String, dynamic> map, String docId) {
    return ProductionForecast(
      id: docId,
      date: map['date'] ?? '',
      dayOfWeek: map['day_of_week'] ?? 'Bugun',
      status: map['status'] ?? 'ai_generated',
      plannedDishes: (map['planned_dishes'] as List<dynamic>? ?? [])
          .map((e) => PlannedDishForecast.fromMap(e as Map<String, dynamic>))
          .toList(),
      notesByChef: map['notes_by_chef'],
      approvedByChefName: map['approved_by_chef_name'],
      approvedAt: map['approved_at'],
      createdAt: map['created_at'] ?? '',
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'date': date,
      'day_of_week': dayOfWeek,
      'status': status,
      'planned_dishes': plannedDishes.map((e) => e.toMap()).toList(),
      if (notesByChef != null) 'notes_by_chef': notesByChef,
      if (approvedByChefName != null) 'approved_by_chef_name': approvedByChefName,
      if (approvedAt != null) 'approved_at': approvedAt,
      'created_at': createdAt,
    };
  }
}

class PurchaseItem {
  final String ingredientId;
  final String name;
  final String unit;
  final double neededForProduction;
  final double currentInStock;
  final double deficitToBuy;
  final double estimatedPricePerUnit;
  final double estimatedTotalCost;
  bool isPurchased;

  PurchaseItem({
    required this.ingredientId,
    required this.name,
    required this.unit,
    required this.neededForProduction,
    required this.currentInStock,
    required this.deficitToBuy,
    required this.estimatedPricePerUnit,
    required this.estimatedTotalCost,
    this.isPurchased = false,
  });

  factory PurchaseItem.fromMap(Map<String, dynamic> map) {
    return PurchaseItem(
      ingredientId: map['ingredient_id'] ?? '',
      name: map['name'] ?? '',
      unit: map['unit'] ?? 'kg',
      neededForProduction: (map['needed_for_production'] as num?)?.toDouble() ?? 0.0,
      currentInStock: (map['current_in_stock'] as num?)?.toDouble() ?? 0.0,
      deficitToBuy: (map['deficit_to_buy'] as num?)?.toDouble() ?? 0.0,
      estimatedPricePerUnit: (map['estimated_price_per_unit'] as num?)?.toDouble() ?? 0.0,
      estimatedTotalCost: (map['estimated_total_cost'] as num?)?.toDouble() ?? 0.0,
      isPurchased: map['is_purchased'] ?? false,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'ingredient_id': ingredientId,
      'name': name,
      'unit': unit,
      'needed_for_production': neededForProduction,
      'current_in_stock': currentInStock,
      'deficit_to_buy': deficitToBuy,
      'estimated_price_per_unit': estimatedPricePerUnit,
      'estimated_total_cost': estimatedTotalCost,
      'is_purchased': isPurchased,
    };
  }
}

class PurchasePlan {
  final String id;
  final String forecastId;
  final String date;
  String status; // draft, manager_approved, purchased_and_received
  final List<PurchaseItem> items;
  final double totalEstimatedBudget;
  String? approvedByManager;
  String? approvedAt;

  PurchasePlan({
    required this.id,
    required this.forecastId,
    required this.date,
    required this.status,
    required this.items,
    required this.totalEstimatedBudget,
    this.approvedByManager,
    this.approvedAt,
  });

  factory PurchasePlan.fromMap(Map<String, dynamic> map, String docId) {
    return PurchasePlan(
      id: docId,
      forecastId: map['forecast_id'] ?? '',
      date: map['date'] ?? '',
      status: map['status'] ?? 'draft',
      items: (map['items'] as List<dynamic>? ?? [])
          .map((e) => PurchaseItem.fromMap(e as Map<String, dynamic>))
          .toList(),
      totalEstimatedBudget: (map['total_estimated_budget'] as num?)?.toDouble() ?? 0.0,
      approvedByManager: map['approved_by_manager'],
      approvedAt: map['approved_at'],
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'forecast_id': forecastId,
      'date': date,
      'status': status,
      'items': items.map((e) => e.toMap()).toList(),
      if (approvedByManager != null) 'approved_by_manager': approvedByManager,
      if (approvedAt != null) 'approved_at': approvedAt,
      'total_estimated_budget': totalEstimatedBudget,
    };
  }
}
