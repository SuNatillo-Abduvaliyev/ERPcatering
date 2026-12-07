import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseKollektivMenu,
  applyKollektivMenuToFoods,
  isKollektivMenuText,
  normalizeFoodName,
} from './menuParser';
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

  assert.equal(isKollektivMenuText(sampleMenu), true);
  const result = parseKollektivMenu(sampleMenu);

  assert.equal(result.success, true);
  assert.equal(result.soup_count, 50);
  assert.equal(result.discrepancies.length, 0);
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

test('isKollektivMenuText supports single-section, emoji-decorated headers and rejects customer orders', () => {
  assert.equal(
    isKollektivMenuText(`Setli:
Perzola 30
Dolma 40`),
    true
  );

  assert.equal(
    isKollektivMenuText(`📋 Bittali:
Bifshteks 25
Krilishki 35
Go'sht say 20`),
    true
  );

  assert.equal(
    isKollektivMenuText(`Itogo:
Perzola 50
Suyiq 20`),
    true
  );

  // Customer order that happens to say (Setli idishda) or include phone must NOT be classified as a menu
  assert.equal(
    isKollektivMenuText(`Zakaz 41 Moomkin✅mm
Kirilishki 6
Bifshteks 2
(Setli idishda)
901234567`),
    false
  );
});

test('parseKollektivMenu handles Itogo-only menus and real-world dishes/typos with canonical IDs', () => {
  assert.equal(normalizeFoodName('Перзола'), 'Перзола (Perzola)');
  assert.equal(normalizeFoodName('Gowtsay'), 'Go‘sht Say');
  assert.equal(normalizeFoodName('Gushtsa'), 'Go‘sht Say');
  assert.equal(normalizeFoodName('Bifwteks'), 'Бифштекс');
  assert.equal(normalizeFoodName('Kirilishki'), 'Крылышки');
  assert.equal(normalizeFoodName('Kriliwka'), 'Крылышки');
  assert.equal(normalizeFoodName('qanot'), 'Крылышки');

  const itogoOnly = parseKollektivMenu(`Itogo:
Perzola 40
Dolma 50
Bifshteks 30
Kirilishki 25
Go'sht say 15`);

  assert.equal(itogoOnly.success, true);
  assert.equal(itogoOnly.items.length, 5);

  const foods = applyKollektivMenuToFoods(itogoOnly, []);
  const perzola = foods.find((f) => f.id === 'food_perzola');
  assert.ok(perzola);
  assert.equal(perzola.single_planned_count, 40);

  const goshtSay = foods.find((f) => f.id === 'food_gosht_say');
  assert.ok(goshtSay);
  assert.equal(goshtSay.single_planned_count, 15);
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
  assert.equal(kotlet.set_sold_count, 0);
  assert.equal(kotlet.single_sold_count, 0);

  const soup = updated.find((f) => f.id === 'food_shurva');
  assert.ok(soup);
  assert.equal(soup.single_planned_count, 50);
});
