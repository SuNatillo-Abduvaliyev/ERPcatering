class RecipeIngredient {
  final String ingredientId;
  final String ingredientName;
  final double grossQuantity; // Brutto
  final double netQuantity; // Netto
  final String unit;
  final double wastePercentage;

  RecipeIngredient({
    required this.ingredientId,
    required this.ingredientName,
    required this.grossQuantity,
    required this.netQuantity,
    required this.unit,
    required this.wastePercentage,
  });

  factory RecipeIngredient.fromMap(Map<String, dynamic> map) {
    return RecipeIngredient(
      ingredientId: map['ingredient_id'] ?? map['item_id'] ?? '',
      ingredientName: map['ingredient_name'] ?? map['item_name'] ?? '',
      grossQuantity: (map['gross_quantity'] ?? map['gross_weight'] as num?)?.toDouble() ?? 0.0,
      netQuantity: (map['net_quantity'] ?? map['net_weight'] as num?)?.toDouble() ?? 0.0,
      unit: map['unit'] ?? 'kg',
      wastePercentage: (map['waste_percentage'] as num?)?.toDouble() ?? 0.0,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'ingredient_id': ingredientId,
      'ingredient_name': ingredientName,
      'gross_quantity': grossQuantity,
      'net_quantity': netQuantity,
      'unit': unit,
      'waste_percentage': wastePercentage,
    };
  }
}

class Recipe {
  final String id;
  final String dishId;
  final int basePortions;
  final List<RecipeIngredient> ingredients;
  final String preparationInstructions;
  final String? chefNotes;
  final String lastUpdatedBy;
  final String updatedAt;

  Recipe({
    required this.id,
    required this.dishId,
    required this.basePortions,
    required this.ingredients,
    required this.preparationInstructions,
    this.chefNotes,
    required this.lastUpdatedBy,
    required this.updatedAt,
  });

  factory Recipe.fromMap(Map<String, dynamic> map, String docId) {
    return Recipe(
      id: docId,
      dishId: map['dish_id'] ?? '',
      basePortions: (map['base_portions'] as num?)?.toInt() ?? 100,
      ingredients: (map['ingredients'] as List<dynamic>? ?? [])
          .map((e) => RecipeIngredient.fromMap(e as Map<String, dynamic>))
          .toList(),
      preparationInstructions: map['preparation_instructions'] ?? '',
      chefNotes: map['chef_notes'],
      lastUpdatedBy: map['last_updated_by'] ?? 'Bosh Oshpaz',
      updatedAt: map['updated_at'] ?? '',
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'dish_id': dishId,
      'base_portions': basePortions,
      'ingredients': ingredients.map((e) => e.toMap()).toList(),
      'preparation_instructions': preparationInstructions,
      if (chefNotes != null) 'chef_notes': chefNotes,
      'last_updated_by': lastUpdatedBy,
      'updated_at': updatedAt,
    };
  }
}

class Dish {
  final String id;
  final String name;
  final String category; // hot_dish, soup, salad, dessert, beverage
  final int portionSize; // in grams
  final double salePrice; // so'm
  final double calculatedCostPrice; // so'm
  final bool isActive;
  final String recipeId;
  final String createdAt;
  final String updatedAt;

  Dish({
    required this.id,
    required this.name,
    required this.category,
    required this.portionSize,
    required this.salePrice,
    required this.calculatedCostPrice,
    this.isActive = true,
    required this.recipeId,
    this.createdAt = '',
    this.updatedAt = '',
  });

  double get marginAmount => salePrice - calculatedCostPrice;
  double get marginPercentage =>
      salePrice > 0 ? ((salePrice - calculatedCostPrice) / salePrice) * 100 : 0.0;

  factory Dish.fromMap(Map<String, dynamic> map, String docId) {
    return Dish(
      id: docId,
      name: map['name'] ?? '',
      category: map['category'] ?? 'hot_dish',
      portionSize: (map['portion_size'] ?? map['portion_weight_grams'] as num?)?.toInt() ?? 350,
      salePrice: (map['sale_price'] ?? map['selling_price'] as num?)?.toDouble() ?? 0.0,
      calculatedCostPrice: (map['calculated_cost_price'] ?? map['food_cost'] as num?)?.toDouble() ?? 0.0,
      isActive: map['is_active'] ?? map['is_available'] ?? true,
      recipeId: map['recipe_id'] ?? 'rec_$docId',
      createdAt: map['created_at'] ?? '',
      updatedAt: map['updated_at'] ?? '',
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'name': name,
      'category': category,
      'portion_size': portionSize,
      'sale_price': salePrice,
      'calculated_cost_price': calculatedCostPrice,
      'is_active': isActive,
      'recipe_id': recipeId,
      'created_at': createdAt,
      'updated_at': updatedAt,
    };
  }
}
