import React, { useState, useMemo, useEffect } from 'react';
import {
  Dish,
  Recipe,
  RecipeIngredient,
  InventoryItem,
  UserRole,
  MeasurementUnit,
  CustomInventoryCategory,
} from '../../types';
import {
  Plus,
  Calculator,
  Scale,
  Pencil,
  Trash2,
  Save,
  X,
  CheckCircle2,
  PackagePlus,
} from 'lucide-react';
import {
  calculateDishPortionCost,
  calculateIngredientLineCost,
  calculateIngredientUsage,
  calculateWastePercentage,
  formatMeasurementUnit,
} from '../../utils/calculator';

const DEFAULT_INVENTORY_CATEGORIES = [
  { id: 'meat', label: 'Go‘sht' },
  { id: 'grains', label: 'Don & Guruch' },
  { id: 'vegetables', label: 'Sabzavot' },
  { id: 'oil', label: 'Yog‘lar' },
  { id: 'spices', label: 'Ziravor' },
  { id: 'dairy', label: 'Sut mahsulotlari' },
  { id: 'packaging', label: 'Qadoqlash' },
];

const CREATE_NEW_PRODUCT_VALUE = '__CREATE_NEW_PRODUCT__';

interface MenuRecipesViewProps {
  dishes: Dish[];
  recipes: Record<string, Recipe>;
  inventory: InventoryItem[];
  customCategories?: CustomInventoryCategory[];
  currentRole: UserRole;
  onUpdateRecipe: (recipe: Recipe) => void;
  onAddNewDish: (dish: Dish, recipe: Recipe) => void;
  onSaveInventoryItem?: (item: InventoryItem, isNew: boolean) => Promise<void> | void;
}

function getDefaultRecipeUnit(invUnit: MeasurementUnit): MeasurementUnit {
  if (invUnit === 'kg') return 'g';
  if (invUnit === 'l') return 'ml';
  return invUnit;
}

export const MenuRecipesView: React.FC<MenuRecipesViewProps> = ({
  dishes,
  recipes,
  inventory,
  customCategories = [],
  currentRole,
  onUpdateRecipe,
  onAddNewDish,
  onSaveInventoryItem,
}) => {
  const [selectedDishId, setSelectedDishId] = useState<string>(dishes[0]?.id || '');
  const [portionCalculatorTarget, setPortionCalculatorTarget] = useState<number>(100);
  const [isEditingRecipe, setIsEditingRecipe] = useState(false);

  // Recipe edit draft state
  const [draftBasePortions, setDraftBasePortions] = useState<number>(1);
  const [draftInstructions, setDraftInstructions] = useState<string>('');
  const [draftChefNotes, setDraftChefNotes] = useState<string>('');
  const [draftIngredients, setDraftIngredients] = useState<RecipeIngredient[]>([]);

  // New dish creation modal state
  const [isNewDishModalOpen, setIsNewDishModalOpen] = useState(false);
  const [newDishName, setNewDishName] = useState('');
  const [newDishCategory, setNewDishCategory] = useState<Dish['category']>('hot_dish');
  const [newDishPortionSize, setNewDishPortionSize] = useState<number>(300);
  const [newDishSalePrice, setNewDishSalePrice] = useState<number>(45000);
  const [newDishBasePortions, setNewDishBasePortions] = useState<number>(1);
  const [newDishInstructions, setNewDishInstructions] = useState('');
  const [newDishChefNotes, setNewDishChefNotes] = useState('');
  const [newDishIngredients, setNewDishIngredients] = useState<RecipeIngredient[]>([]);

  // Custom ingredient / product inline creator inside New Dish modal
  const [showNewProductBox, setShowNewProductBox] = useState(false);
  const [targetIngredientRowIdx, setTargetIngredientRowIdx] = useState<number | null>(null);
  const [customProdName, setCustomProdName] = useState('');
  const [customProdCategory, setCustomProdCategory] = useState('vegetables');
  const [customProdUnit, setCustomProdUnit] = useState<MeasurementUnit>('kg');
  const [customProdUnitLabel, setCustomProdUnitLabel] = useState('');
  const [customProdPrice, setCustomProdPrice] = useState<number>(0);

  const isChefOnly = currentRole === 'head_chef';

  const allCategoryOptions = useMemo(() => {
    const customOpts = customCategories
      .filter((c) => c.is_active)
      .map((c) => ({ id: c.name.toLowerCase().replace(/\s+/g, '_'), label: c.name }));
    const merged = [...DEFAULT_INVENTORY_CATEGORIES];
    for (const opt of customOpts) {
      if (!merged.some((m) => m.id === opt.id || m.label.toLowerCase() === opt.label.toLowerCase())) {
        merged.push(opt);
      }
    }
    return merged;
  }, [customCategories]);

  useEffect(() => {
    if (!selectedDishId && dishes.length > 0) {
      setSelectedDishId(dishes[0].id);
    }
  }, [dishes, selectedDishId]);

  const selectedDish = dishes.find((d) => d.id === selectedDishId) || dishes[0];
  const selectedRecipe = selectedDish ? recipes[selectedDish.recipe_id] : null;

  // Inventory lookup map for live cost & pack conversion calculation
  const inventoryMap = useMemo(() => {
    return inventory.reduce((acc, item) => {
      acc[item.id] = {
        avg_purchase_price: item.avg_purchase_price,
        unit: item.unit,
        pack_size: item.pack_size,
        pack_unit: item.pack_unit,
        custom_unit_label: item.custom_unit_label,
      };
      return acc;
    }, {} as Record<string, { avg_purchase_price: number; unit: MeasurementUnit; pack_size?: number; pack_unit?: MeasurementUnit; custom_unit_label?: string }>);
  }, [inventory]);

  const dynamicCost = selectedRecipe ? calculateDishPortionCost(selectedRecipe, inventoryMap) : 0;
  const marginAmount = selectedDish ? selectedDish.sale_price - dynamicCost : 0;
  const marginPercent =
    selectedDish && selectedDish.sale_price > 0
      ? Math.round((marginAmount / selectedDish.sale_price) * 100)
      : 0;

  const startEditingRecipe = () => {
    if (!selectedRecipe) return;
    setDraftBasePortions(selectedRecipe.base_portions || 1);
    setDraftInstructions(selectedRecipe.preparation_instructions || '');
    setDraftChefNotes(selectedRecipe.chef_notes || '');
    setDraftIngredients(selectedRecipe.ingredients.map((i) => ({ ...i })));
    setIsEditingRecipe(true);
  };

  const addDraftIngredientRow = (targetList: 'edit' | 'new') => {
    const firstInv = inventory[0];
    if (!firstInv) return;
    const row: RecipeIngredient = {
      ingredient_id: firstInv.id,
      ingredient_name: firstInv.name,
      gross_quantity: 100,
      net_quantity: 100,
      unit: getDefaultRecipeUnit(firstInv.unit),
      waste_percentage: 0,
    };
    if (targetList === 'edit') {
      setDraftIngredients((prev) => [...prev, row]);
    } else {
      setNewDishIngredients((prev) => [...prev, row]);
    }
  };

  const updateIngredientRow = (
    targetList: 'edit' | 'new',
    idx: number,
    patch: Partial<RecipeIngredient>
  ) => {
    const updater = (prev: RecipeIngredient[]) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const merged = { ...row, ...patch };
        if (patch.ingredient_id) {
          const inv = inventory.find((item) => item.id === patch.ingredient_id);
          if (inv) {
            merged.ingredient_name = inv.name;
            if (!patch.unit) {
              merged.unit = getDefaultRecipeUnit(inv.unit);
            }
          }
        }
        if (patch.gross_quantity !== undefined && patch.net_quantity === undefined) {
          // keep net <= gross cleanly when gross increases/decreases if previously equal
          if (row.gross_quantity === row.net_quantity) {
            merged.net_quantity = merged.gross_quantity;
          }
        }
        merged.waste_percentage = calculateWastePercentage(merged.gross_quantity, merged.net_quantity);
        return merged;
      });

    if (targetList === 'edit') setDraftIngredients(updater);
    else setNewDishIngredients(updater);
  };

  const removeIngredientRow = (targetList: 'edit' | 'new', idx: number) => {
    if (targetList === 'edit') {
      setDraftIngredients((prev) => prev.filter((_, i) => i !== idx));
    } else {
      setNewDishIngredients((prev) => prev.filter((_, i) => i !== idx));
    }
  };

  const handleSaveRecipeChanges = () => {
    if (!selectedRecipe) return;
    const validIngredients = draftIngredients.filter((ing) => ing.ingredient_id && ing.gross_quantity > 0);
    const updatedRecipe: Recipe = {
      ...selectedRecipe,
      base_portions: Math.max(1, draftBasePortions),
      ingredients: validIngredients,
      preparation_instructions: draftInstructions.trim() || 'Texnologiya kiritilmagan',
      chef_notes: draftChefNotes.trim() || undefined,
      version: (selectedRecipe.version || 1) + 1,
      last_updated_by: currentRole === 'head_chef' ? 'Bosh Oshpaz' : 'Menejer',
      updated_at: new Date().toISOString().replace('T', ' ').slice(0, 16),
    };
    onUpdateRecipe(updatedRecipe);
    setIsEditingRecipe(false);
  };

  const openNewDishModal = () => {
    const firstInv = inventory[0];
    setNewDishName('');
    setNewDishCategory('hot_dish');
    setNewDishPortionSize(300);
    setNewDishSalePrice(45000);
    setNewDishBasePortions(1);
    setNewDishInstructions('');
    setNewDishChefNotes('');
    setShowNewProductBox(false);
    setTargetIngredientRowIdx(null);
    setCustomProdName('');
    setCustomProdCategory(allCategoryOptions[0]?.id || 'vegetables');
    setCustomProdUnit('kg');
    setCustomProdUnitLabel('');
    setCustomProdPrice(0);
    setNewDishIngredients(
      firstInv
        ? [
            {
              ingredient_id: firstInv.id,
              ingredient_name: firstInv.name,
              gross_quantity: 150,
              net_quantity: 150,
              unit: getDefaultRecipeUnit(firstInv.unit),
              waste_percentage: 0,
            },
          ]
        : []
    );
    setIsNewDishModalOpen(true);
  };

  const openInlineNewProductCreator = (rowIdx: number | null) => {
    setTargetIngredientRowIdx(rowIdx);
    setCustomProdName('');
    setCustomProdCategory(allCategoryOptions[0]?.id || 'vegetables');
    setCustomProdUnit('kg');
    setCustomProdUnitLabel('');
    setCustomProdPrice(0);
    setShowNewProductBox(true);
  };

  const handleCreateCustomProduct = async () => {
    const trimmedName = customProdName.trim();
    if (!trimmedName || !onSaveInventoryItem) return;

    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 16);
    const newItem: InventoryItem = {
      id: `inv_${Date.now()}`,
      name: trimmedName,
      category: customProdCategory,
      current_stock: 0,
      unit: customProdUnit,
      custom_unit_label:
        customProdUnit === 'other' ? customProdUnitLabel.trim() || 'birlik' : undefined,
      min_stock_alert: 5,
      avg_purchase_price: isChefOnly ? 0 : Math.max(0, customProdPrice),
      last_received_at: nowStr,
    };

    await onSaveInventoryItem(newItem, true);

    const recipeUnit = getDefaultRecipeUnit(newItem.unit);
    if (
      targetIngredientRowIdx !== null &&
      targetIngredientRowIdx >= 0 &&
      targetIngredientRowIdx < newDishIngredients.length
    ) {
      setNewDishIngredients((prev) =>
        prev.map((row, i) =>
          i === targetIngredientRowIdx
            ? {
                ...row,
                ingredient_id: newItem.id,
                ingredient_name: newItem.name,
                unit: recipeUnit,
              }
            : row
        )
      );
    } else {
      setNewDishIngredients((prev) => [
        ...prev,
        {
          ingredient_id: newItem.id,
          ingredient_name: newItem.name,
          gross_quantity: 100,
          net_quantity: 100,
          unit: recipeUnit,
          waste_percentage: 0,
        },
      ]);
    }

    setShowNewProductBox(false);
    setTargetIngredientRowIdx(null);
    setCustomProdName('');
    setCustomProdUnitLabel('');
    setCustomProdPrice(0);
  };

  const handleCreateNewDishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDishName.trim()) return;
    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 16);
    const dishId = `dish_${Date.now()}`;
    const recipeId = `rec_${Date.now()}`;
    const validIngredients = newDishIngredients.filter((ing) => ing.ingredient_id && ing.gross_quantity > 0);

    const newRecipe: Recipe = {
      id: recipeId,
      dish_id: dishId,
      base_portions: Math.max(1, newDishBasePortions),
      ingredients: validIngredients,
      preparation_instructions: newDishInstructions.trim() || 'Standart tayyorlash tartibi',
      chef_notes: newDishChefNotes.trim() || undefined,
      version: 1,
      last_updated_by: currentRole === 'head_chef' ? 'Bosh Oshpaz' : 'Menejer',
      updated_at: nowStr,
    };

    const computedCost = calculateDishPortionCost(newRecipe, inventoryMap);
    const newDish: Dish = {
      id: dishId,
      name: newDishName.trim(),
      category: newDishCategory,
      portion_size: Math.max(50, newDishPortionSize),
      sale_price: isChefOnly ? 0 : Math.max(0, newDishSalePrice),
      calculated_cost_price: computedCost,
      is_active: true,
      recipe_id: recipeId,
      created_at: nowStr,
      updated_at: nowStr,
    };

    onAddNewDish(newDish, newRecipe);
    setSelectedDishId(dishId);
    setIsNewDishModalOpen(false);
    setIsEditingRecipe(false);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Taom Retseptlari & Tex-kartalar
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Taomlar retsepti, ingredient me’yorlari va porsiya kalkulyatori
          </p>
        </div>

        <button
          type="button"
          onClick={openNewDishModal}
          className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Yangi Taom & Tex-karta</span>
        </button>
      </div>

      {/* Main Grid: Left Dishes List, Right Tech Card Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* Left: Dishes List (4 cols) */}
        <div className="lg:col-span-4 space-y-3">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
            Mavjud Taomlar ({dishes.length})
          </div>

          <div className="space-y-2 max-h-[260px] lg:max-h-none overflow-y-auto pr-1 lg:pr-0">
            {dishes.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400 bg-white border border-dashed border-slate-200 rounded-xl">
                Hozircha taomlar kiritilmagan. «Yangi Taom & Tex-karta» tugmasini bosing.
              </div>
            ) : (
            dishes.map((dish) => {
              const isSelected = dish.id === selectedDish?.id;
              const recipe = recipes[dish.recipe_id];
              const cost = recipe ? calculateDishPortionCost(recipe, inventoryMap) : dish.calculated_cost_price;

              return (
                <div
                  key={dish.id}
                  onClick={() => {
                    setSelectedDishId(dish.id);
                    setIsEditingRecipe(false);
                  }}
                  className={`p-4 rounded-xl border cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-white border-slate-900 shadow-sm ring-1 ring-slate-900'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 text-sm">{dish.name}</span>
                    <span className="text-[11px] font-mono text-slate-400 capitalize">{dish.category}</span>
                  </div>

                  {isChefOnly ? (
                    <div className="flex items-center justify-between mt-3 text-xs text-slate-500">
                      <span>Porsiya vazni: <strong className="text-slate-800 font-mono">{dish.portion_size} g</strong></span>
                      <span>
                        Ingredient: <strong className="text-slate-800 font-mono">{recipe?.ingredients.length || 0} ta</strong>
                      </span>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between mt-3 text-xs">
                        <span className="text-slate-500">Sotish narxi:</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {dish.sale_price.toLocaleString('uz-UZ')} so‘m
                        </span>
                      </div>

                      <div className="flex items-center justify-between mt-1 text-xs">
                        <span className="text-slate-500">Haqiqiy tannarx:</span>
                        <span className="font-mono tabular-nums text-slate-600 font-medium">
                          {cost.toLocaleString('uz-UZ')} so‘m
                        </span>
                      </div>
                    </>
                  )}
                </div>
              );
            })
            )}
          </div>
        </div>

        {/* Right: Tech Card & Calculator (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {selectedDish && selectedRecipe ? (
            <>
              {/* Card Summary Top Strip */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-xl font-bold text-slate-900">{selectedDish.name}</h2>
                      <span className="text-xs text-slate-400 font-mono">
                        v{selectedRecipe.version || 1}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Standart porsiya: <strong className="text-slate-800 font-mono tabular-nums">{selectedDish.portion_size} g</strong> ·{' '}
                      Tex-karta asosi: <strong className="text-slate-800 font-mono tabular-nums">{selectedRecipe.base_portions} porsiya</strong>
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    {!isChefOnly && (
                      <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center sm:gap-4 bg-slate-50 p-3 rounded-lg border border-slate-100">
                        <div>
                          <div className="text-[10px] text-slate-400 uppercase font-medium">Tannarx</div>
                          <div className="text-xs sm:text-sm font-bold text-slate-900 font-mono tabular-nums">
                            {dynamicCost.toLocaleString('uz-UZ')}
                          </div>
                        </div>
                        <div className="sm:border-l sm:border-slate-200 sm:pl-4">
                          <div className="text-[10px] text-slate-400 uppercase font-medium">Sotish</div>
                          <div className="text-xs sm:text-sm font-bold text-slate-900 font-mono tabular-nums">
                            {selectedDish.sale_price.toLocaleString('uz-UZ')}
                          </div>
                        </div>
                        <div className="sm:border-l sm:border-slate-200 sm:pl-4">
                          <div className="text-[10px] text-slate-400 uppercase font-medium">Marja</div>
                          <div className="text-xs sm:text-sm font-bold text-emerald-600 font-mono tabular-nums">
                            {marginPercent}%
                          </div>
                        </div>
                      </div>
                    )}

                    {!isEditingRecipe ? (
                      <button
                        type="button"
                        onClick={startEditingRecipe}
                        className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Tex-kartani Tahrirlash</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsEditingRecipe(false)}
                          className="px-3 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
                        >
                          Bekor qilish
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveRecipeChanges}
                          className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Saqlash</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Edit Mode vs View Mode */}
                {isEditingRecipe ? (
                  <div className="mt-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <div className="text-xs text-slate-600">
                        Tex-karta hisoblanadigan porsiyalar soni:
                      </div>
                      <input
                        type="number"
                        min="1"
                        value={draftBasePortions}
                        onChange={(e) => setDraftBasePortions(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-24 px-3 py-1.5 text-xs font-mono font-bold border border-slate-300 rounded-lg bg-white text-slate-900 text-center"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-slate-900">
                          Ingredientlar Tarkibi ({draftIngredients.length} ta)
                        </h3>
                        <button
                          type="button"
                          onClick={() => addDraftIngredientRow('edit')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Ingredient qo‘shish</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {draftIngredients.map((ing, idx) => (
                          <div
                            key={`${ing.ingredient_id}_${idx}`}
                            className="grid grid-cols-12 gap-2 items-center p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                          >
                            <div className="col-span-12 sm:col-span-4">
                              <select
                                value={ing.ingredient_id}
                                onChange={(e) =>
                                  updateIngredientRow('edit', idx, { ingredient_id: e.target.value })
                                }
                                className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white text-slate-900"
                              >
                                {inventory.map((inv) => (
                                  <option key={inv.id} value={inv.id}>
                                    {inv.name} (Ombor: {formatMeasurementUnit(inv.unit, inv.custom_unit_label)})
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="col-span-4 sm:col-span-2">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={ing.gross_quantity || ''}
                                onChange={(e) =>
                                  updateIngredientRow('edit', idx, {
                                    gross_quantity: parseFloat(e.target.value) || 0,
                                  })
                                }
                                placeholder="Brutto"
                                title="Brutto miqdor"
                                className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white font-mono text-slate-900"
                              />
                            </div>
                            <div className="col-span-4 sm:col-span-2">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={ing.net_quantity || ''}
                                onChange={(e) =>
                                  updateIngredientRow('edit', idx, {
                                    net_quantity: parseFloat(e.target.value) || 0,
                                  })
                                }
                                placeholder="Netto"
                                title="Netto miqdor"
                                className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white font-mono text-slate-900"
                              />
                            </div>
                            <div className="col-span-3 sm:col-span-3">
                              <select
                                value={ing.unit}
                                onChange={(e) =>
                                  updateIngredientRow('edit', idx, {
                                    unit: e.target.value as MeasurementUnit,
                                  })
                                }
                                className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white text-slate-900"
                              >
                                <option value="g">gramm (g)</option>
                                <option value="kg">kg</option>
                                <option value="ml">ml</option>
                                <option value="l">litr (l)</option>
                                <option value="pcs">dona (pcs)</option>
                                <option value="quti">quti</option>
                                <option value="pachka">pachka</option>
                              </select>
                            </div>
                            <div className="col-span-1 text-right">
                              <button
                                type="button"
                                onClick={() => removeIngredientRow('edit', idx)}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md"
                                title="O‘chirish"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">
                          Tayyorlash texnologiyasi
                        </label>
                        <textarea
                          rows={3}
                          value={draftInstructions}
                          onChange={(e) => setDraftInstructions(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">
                          Bosh Oshpaz eslatmasi
                        </label>
                        <textarea
                          rows={3}
                          value={draftChefNotes}
                          onChange={(e) => setDraftChefNotes(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Ingredients Table */}
                    <div className="mt-6">
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                          <Scale className="w-4 h-4 text-slate-500" />
                          <span>{selectedRecipe.base_portions} Porsiya Uchun Ingredientlar Me’yori</span>
                        </h3>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 text-slate-400 font-medium">
                              <th className="pb-2.5 font-medium">Xomashyo nomi</th>
                              <th className="pb-2.5 font-medium text-right">Brutto (sarf)</th>
                              <th className="pb-2.5 font-medium text-right">Netto (tayyor)</th>
                              <th className="pb-2.5 font-medium text-right">Chiqindi %</th>
                              {!isChefOnly && (
                                <>
                                  <th className="pb-2.5 font-medium text-right">Ombor narxi</th>
                                  <th className="pb-2.5 font-medium text-right">Jami summa</th>
                                </>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {selectedRecipe.ingredients.map((ing, idx) => {
                              const inv = inventoryMap[ing.ingredient_id];
                              const price = inv ? inv.avg_purchase_price : 0;
                              const totalCost = calculateIngredientLineCost(ing.gross_quantity, ing.unit, inv);
                              const uLabel = formatMeasurementUnit(ing.unit);
                              const invUnitLabel = inv
                                ? formatMeasurementUnit(inv.unit, inv.custom_unit_label)
                                : uLabel;

                              return (
                                <tr key={`${ing.ingredient_id}_${idx}`} className="hover:bg-slate-50/60">
                                  <td className="py-2.5 font-medium text-slate-900">{ing.ingredient_name}</td>
                                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-800">
                                    {ing.gross_quantity} {uLabel}
                                  </td>
                                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-500">
                                    {ing.net_quantity} {uLabel}
                                  </td>
                                  <td className="py-2.5 text-right font-mono tabular-nums text-amber-700">
                                    {ing.waste_percentage}%
                                  </td>
                                  {!isChefOnly && (
                                    <>
                                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-500">
                                        {price.toLocaleString('uz-UZ')} so‘m/{invUnitLabel}
                                      </td>
                                      <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                                        {Math.round(totalCost).toLocaleString('uz-UZ')} so‘m
                                      </td>
                                    </>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Instructions & Notes */}
                    <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="p-3 bg-slate-50 rounded-lg">
                        <span className="font-semibold text-slate-900 block mb-1">Tayyorlash Texnologiyasi:</span>
                        <p className="text-slate-600 leading-relaxed">{selectedRecipe.preparation_instructions}</p>
                      </div>
                      <div className="p-3 bg-amber-50/50 rounded-lg border border-amber-100">
                        <span className="font-semibold text-amber-900 block mb-1">Bosh Oshpaz Eslatmasi:</span>
                        <p className="text-amber-800 leading-relaxed">{selectedRecipe.chef_notes || 'Eslatmalar yo‘q'}</p>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Dynamic Portion Calculator for Catering */}
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-indigo-600" />
                      <span>Catering Porsiyalar Bo‘yicha Sarf Kalkulyatori</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Porsiya sonini kiriting va oshxona uchun kerakli xomashyo sarfini darhol hisoblang:
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <label htmlFor="portion-input" className="text-xs text-slate-600 font-medium">Porsiya soni:</label>
                    <input
                      id="portion-input"
                      type="number"
                      min="1"
                      value={portionCalculatorTarget}
                      onChange={(e) => setPortionCalculatorTarget(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-24 px-3 py-1.5 text-xs font-mono font-bold border border-slate-300 rounded-lg text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-slate-900 text-center"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-2">
                  {selectedRecipe.ingredients.map((ing, idx) => {
                    const scaledGross = calculateIngredientUsage(
                      ing.gross_quantity,
                      selectedRecipe.base_portions,
                      portionCalculatorTarget
                    );
                    const uLabel = formatMeasurementUnit(ing.unit);

                    return (
                      <div key={`${ing.ingredient_id}_${idx}`} className="p-3 bg-slate-50 border border-slate-100 rounded-lg">
                        <div className="text-[11px] text-slate-500 font-medium truncate">{ing.ingredient_name}</div>
                        <div className="text-base font-bold text-slate-900 font-mono tabular-nums mt-1">
                          {scaledGross} <span className="text-xs font-normal text-slate-500">{uLabel}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          1 porsiyaga: {(ing.gross_quantity / selectedRecipe.base_portions).toFixed(3)} {uLabel}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-400 text-xs">
              Ko‘rish uchun chap tarafdan taomni tanlang yoki yangi taom yarating.
            </div>
          )}
        </div>
      </div>

      {/* YANGI TAOM & TEX-KARTA YARATISH MODALI (2.1) */}
      {isNewDishModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h2 className="text-base font-bold text-slate-900">
                Yangi Taom va Tex-Karta
              </h2>
              <button
                type="button"
                onClick={() => setIsNewDishModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNewDishSubmit} className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Taom nomi *</label>
                  <input
                    type="text"
                    required
                    value={newDishName}
                    onChange={(e) => setNewDishName(e.target.value)}
                    placeholder="Masalan: Kiyevskiy kotlet"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Toifa</label>
                  <select
                    value={newDishCategory}
                    onChange={(e) => setNewDishCategory(e.target.value as Dish['category'])}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-900"
                  >
                    <option value="hot_dish">Issiq taom</option>
                    <option value="soup">Suyuq taom / Sho‘rva</option>
                    <option value="salad">Salat</option>
                    <option value="dessert">Shirinlik</option>
                    <option value="beverage">Ichimlik</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Porsiya vazni (g/ml)</label>
                  <input
                    type="number"
                    min="50"
                    value={newDishPortionSize}
                    onChange={(e) => setNewDishPortionSize(parseInt(e.target.value) || 300)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Tex-karta porsiyasi</label>
                  <input
                    type="number"
                    min="1"
                    value={newDishBasePortions}
                    onChange={(e) => setNewDishBasePortions(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-slate-900"
                  />
                </div>
                {!isChefOnly && (
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Sotish narxi (so‘m)</label>
                    <input
                      type="number"
                      min="0"
                      step="500"
                      value={newDishSalePrice}
                      onChange={(e) => setNewDishSalePrice(parseInt(e.target.value) || 0)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-slate-900"
                    />
                  </div>
                )}
              </div>

              {/* Dynamic unlimited ingredients builder */}
              <div className="space-y-2 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-semibold text-slate-800">
                    Ingredientlar ({newDishIngredients.length} ta) — Ombordagi yoki yangi mahsulotlar
                  </label>
                  <div className="flex items-center gap-2">
                    {onSaveInventoryItem && (
                      <button
                        type="button"
                        onClick={() =>
                          showNewProductBox
                            ? setShowNewProductBox(false)
                            : openInlineNewProductCreator(null)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        <span>{showNewProductBox ? 'Yopish' : 'Yangi mahsulot'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (inventory.length === 0 && onSaveInventoryItem) {
                          openInlineNewProductCreator(null);
                        } else {
                          addDraftIngredientRow('new');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ingredient qo‘shish</span>
                    </button>
                  </div>
                </div>

                {newDishIngredients.length === 0 ? (
                  <div className="p-4 text-center text-slate-400 border border-dashed border-slate-200 rounded-lg">
                    «Ingredient qo‘shish» yoki «Yangi mahsulot» tugmasi orqali mahsulotlarni qo‘shing.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {newDishIngredients.map((ing, idx) => (
                      <div
                        key={`new_${idx}`}
                        className="grid grid-cols-12 gap-2 items-center p-2 bg-slate-50 border border-slate-200 rounded-lg"
                      >
                        <div className="col-span-12 sm:col-span-4">
                          <select
                            aria-label={`Ingredient ${idx + 1} mahsuloti`}
                            value={ing.ingredient_id}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === CREATE_NEW_PRODUCT_VALUE) {
                                openInlineNewProductCreator(idx);
                                return;
                              }
                              updateIngredientRow('new', idx, { ingredient_id: val });
                            }}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded bg-white text-slate-900"
                          >
                            {inventory.map((inv) => (
                              <option key={inv.id} value={inv.id}>
                                {inv.name} ({formatMeasurementUnit(inv.unit, inv.custom_unit_label)})
                              </option>
                            ))}
                            {onSaveInventoryItem && (
                              <option value={CREATE_NEW_PRODUCT_VALUE}>
                                + Yangi mahsulot qo‘shish...
                              </option>
                            )}
                          </select>
                        </div>
                        <div className="col-span-4 sm:col-span-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={ing.gross_quantity || ''}
                            onChange={(e) =>
                              updateIngredientRow('new', idx, {
                                gross_quantity: parseFloat(e.target.value) || 0,
                              })
                            }
                            placeholder="Brutto"
                            className="w-full px-2 py-1.5 border border-slate-200 rounded bg-white font-mono text-slate-900"
                          />
                        </div>
                        <div className="col-span-4 sm:col-span-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={ing.net_quantity || ''}
                            onChange={(e) =>
                              updateIngredientRow('new', idx, {
                                net_quantity: parseFloat(e.target.value) || 0,
                              })
                            }
                            placeholder="Netto"
                            className="w-full px-2 py-1.5 border border-slate-200 rounded bg-white font-mono text-slate-900"
                          />
                        </div>
                        <div className="col-span-3 sm:col-span-3">
                          <select
                            value={ing.unit}
                            onChange={(e) =>
                              updateIngredientRow('new', idx, {
                                unit: e.target.value as MeasurementUnit,
                              })
                            }
                            className="w-full px-2 py-1.5 border border-slate-200 rounded bg-white text-slate-900"
                          >
                            <option value="g">gramm (g)</option>
                            <option value="kg">kg</option>
                            <option value="ml">ml</option>
                            <option value="l">litr (l)</option>
                            <option value="pcs">dona (pcs)</option>
                            <option value="quti">quti</option>
                            <option value="pachka">pachka</option>
                            <option value="other">boshqa</option>
                          </select>
                        </div>
                        <div className="col-span-1 text-right">
                          <button
                            type="button"
                            onClick={() => removeIngredientRow('new', idx)}
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {showNewProductBox && onSaveInventoryItem && (
                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-emerald-900">
                        Tex-karta va Ombor uchun yangi mahsulot qo‘shish
                        {targetIngredientRowIdx !== null ? ` (${targetIngredientRowIdx + 1}-qatorga biriktiriladi)` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewProductBox(false);
                          setTargetIngredientRowIdx(null);
                        }}
                        className="text-emerald-700 hover:text-emerald-900 p-0.5"
                        aria-label="Yangi mahsulot formasini yopish"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        aria-label="Yangi mahsulot nomi"
                        value={customProdName}
                        onChange={(e) => setCustomProdName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            e.stopPropagation();
                            handleCreateCustomProduct();
                          }
                        }}
                        placeholder="Masalan: Sarimsoq piyoz, Tuxum, Shivit..."
                        className="sm:col-span-1 px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-900 text-xs"
                      />
                      <select
                        aria-label="Mahsulot kategoriyasi"
                        value={customProdCategory}
                        onChange={(e) => setCustomProdCategory(e.target.value)}
                        className="px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-900 text-xs"
                      >
                        {allCategoryOptions.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Mahsulot o‘lchov birligi"
                        value={customProdUnit}
                        onChange={(e) => setCustomProdUnit(e.target.value as MeasurementUnit)}
                        className="px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-900 text-xs"
                      >
                        <option value="kg">kg (kilogramm)</option>
                        <option value="g">gramm (g)</option>
                        <option value="l">litr (l)</option>
                        <option value="ml">ml</option>
                        <option value="pcs">dona (pcs)</option>
                        <option value="quti">quti</option>
                        <option value="pachka">pachka</option>
                        <option value="other">boshqa birlik</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {customProdUnit === 'other' && (
                        <input
                          type="text"
                          aria-label="Maxsus birlik nomi"
                          value={customProdUnitLabel}
                          onChange={(e) => setCustomProdUnitLabel(e.target.value)}
                          placeholder="Birlik nomi (masalan: bog‘lam, banka)"
                          className="px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-900 text-xs"
                        />
                      )}
                      <input
                        type="number"
                        min="0"
                        step="any"
                        aria-label="Xarid narxi"
                        value={customProdPrice || ''}
                        onChange={(e) => setCustomProdPrice(parseInt(e.target.value) || 0)}
                        placeholder="Xarid narxi (so‘m/birlik, ixtiyoriy)"
                        className="px-2.5 py-1.5 border border-emerald-200 rounded-lg bg-white text-slate-900 font-mono text-xs"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewProductBox(false);
                          setTargetIngredientRowIdx(null);
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                      >
                        Bekor
                      </button>
                      <button
                        type="button"
                        disabled={!customProdName.trim()}
                        onClick={handleCreateCustomProduct}
                        className="px-3 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg"
                      >
                        Mahsulotni saqlash va tanlash
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Tayyorlash texnologiyasi</label>
                  <textarea
                    rows={2}
                    value={newDishInstructions}
                    onChange={(e) => setNewDishInstructions(e.target.value)}
                    placeholder="Taom tayyorlash bosqichlari..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Oshpaz eslatmasi</label>
                  <textarea
                    rows={2}
                    value={newDishChefNotes}
                    onChange={(e) => setNewDishChefNotes(e.target.value)}
                    placeholder="Masalan: Issiq holda beriladi..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewDishModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Taom va Tex-kartani Saqlash</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
