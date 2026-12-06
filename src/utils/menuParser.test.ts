import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseKollektivMenu, applyKollektivMenuToFoods } from './menuParser';
import { FoodCalculatorItem } from '../types';

test('parseKollektivMenu correctly parses user Kollektiv menu format', () => {
  const sampleMenu = `Setli
Котлет 55
Куриный казан кебаб 70
Манти 180
Макарон 60

Suyiq 50

Bittali
Котлет 50
Куриный казан кебаб 30
Манти 200
Макарон 25

Itogo
Котлет 105
Куриный казан кебаб 100
Манти 380
Макарон 85

Suyiq 50`;

  const result = parseKollektivMenu(sampleMenu);

  assert.equal(result.success, true);
  assert.equal(result.soup_count, 50);
  assert.equal(result.discrepancies.length, 0); // All sums are exact!
  assert.equal(result.items.length, 4);

  const kotlet = result.items.find((i) => i.food_name === 'Котлет');
  assert.ok(kotlet);
  assert.equal(kotlet.set_count, 55);
  assert.equal(kotlet.single_count, 50);
  assert.equal(kotlet.itogo_count, 105);
  assert.equal(kotlet.is_valid_itogo, true);

  const manti = result.items.find((i) => i.food_name === 'Манти');
  assert.ok(manti);
  assert.equal(manti.set_count, 180);
  assert.equal(manti.single_count, 200);
  assert.equal(manti.itogo_count, 380);
  assert.equal(manti.is_valid_itogo, true);
});

test('applyKollektivMenuToFoods updates planned counts properly', () => {
  const currentFoods: FoodCalculatorItem[] = [
    {
      id: 'food_kotlet',
      food_name: 'Котлет',
      set_planned_count: 0,
      single_planned_count: 0,
      set_excess_count: 0,
      single_excess_count: 0,
      set_sold_count: 10,
      single_sold_count: 10,
      ishonch_given_count: 0,
      mahalla_given_count: 0,
      lavka_given_count: 0,
      replate_needed: 0,
      unit_price_set: 55000,
      unit_price_single: 45000,
      is_bitali_only: false,
    },
    {
      id: 'food_shurva',
      food_name: 'Suyuq Sho‘rva',
      set_planned_count: 0,
      single_planned_count: 0,
      set_excess_count: 0,
      single_excess_count: 0,
      set_sold_count: 0,
      single_sold_count: 0,
      ishonch_given_count: 0,
      mahalla_given_count: 0,
      lavka_given_count: 0,
      replate_needed: 0,
      unit_price_set: 0,
      unit_price_single: 32000,
      is_bitali_only: true,
    },
  ];

  const parsed = parseKollektivMenu(`Setli
Котлет 55
Suyiq 50
Bittali
Котлет 50
Itogo
Котлет 105`);

  const updated = applyKollektivMenuToFoods(parsed, currentFoods);

  const kotlet = updated.find((f) => f.food_name === 'Котлет');
  assert.ok(kotlet);
  assert.equal(kotlet.set_planned_count, 55);
  assert.equal(kotlet.single_planned_count, 50);
  assert.equal(kotlet.set_sold_count, 0); // resets sales for new day
  assert.equal(kotlet.single_sold_count, 0);

  const soup = updated.find((f) => f.id === 'food_shurva');
  assert.ok(soup);
  assert.equal(soup.single_planned_count, 50);
});
