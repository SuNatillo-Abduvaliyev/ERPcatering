import { FoodCalculatorItem } from '../types';
import { getTashkentDateKey } from './tashkentTime';

export interface ParsedMenuItem {
  food_name: string;
  set_count: number;
  single_count: number;
  itogo_count: number;
  is_valid_itogo: boolean;
  is_soup?: boolean;
}

export interface ParsedDailyMenuResult {
  success: boolean;
  dateKey: string;
  soup_count: number;
  items: ParsedMenuItem[];
  discrepancies: string[];
  summaryText: string;
  rawText: string;
}

function hasWholeWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^a-zA-Z\\u0400-\\u04FF0-9])${escaped}(?:$|[^a-zA-Z\\u0400-\\u04FF0-9])`, 'i').test(text);
}

/**
 * Standardize dish names for Central Kitchen (Osiyo Catering & Ishonchli Taom)
 */
export function normalizeFoodName(raw: string): string {
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();

  if (lower.includes('киев') || lower.includes('kiev') || lower.includes('kvesk')) return 'Киевский котлет';
  if (lower.includes('котлет') || lower.includes('kotlet') || lower.includes('katlet')) return 'Котлет';
  if (lower.includes('куриный') || lower.includes('торт') || (lower.includes('казан') && lower.includes('кебаб'))) {
    return 'Куриный казан кебаб';
  }
  if (lower.includes('qozon') || lower.includes('козон') || lower.includes('казан кебаб') || lower.includes('kavob') || lower.includes('kabob')) {
    return 'Qozon Kabob';
  }
  if (lower.includes('курица с гриб') || lower.includes('kuritsa s grib') || lower.includes('gribami') || lower.includes('qo‘ziqorin') || lower.includes("qo'ziqorin")) {
    return 'Курица с грибами';
  }
  if (lower.includes('нагет') || lower.includes('наггет') || lower.includes('naget') || lower.includes('nugget')) return 'Нагетс';
  if (lower.includes('крылыш') || lower.includes('крилиш') || lower.includes('krilish') || lower.includes('kryl')) return 'Крылышки';
  if (lower.includes('бифштек') || lower.includes('bifshtek') || lower.includes('bifstek')) return 'Бифштекс';
  if (lower.includes('манти') || lower.includes('manti')) return 'Манти';
  if (lower.includes('макарон') || lower.includes('makaron') || lower.includes('spagetti') || lower.includes('спагетти')) return 'Макарон';
  if (lower.includes('moshkichiri') || lower.includes('mowkichiri') || lower.includes('mochkichiri') || lower.includes('мошкичири') || hasWholeWord(lower, 'mosh') || hasWholeWord(lower, 'мош')) {
    return 'Moshkichiri';
  }
  if (hasWholeWord(lower, 'ош') || hasWholeWord(lower, 'osh') || lower.includes('плов') || lower.includes('plov') || lower.includes('palov')) {
    return 'Ош (Плов)';
  }
  if (lower.includes('лангет') || lower.includes('langet')) return 'Лангет';
  if (hasWholeWord(lower, 'ток') || hasWholeWord(lower, 'tok') || lower.includes('долма') || lower.includes('dolma')) return 'Ток (Долма)';
  if (lower.includes('халим') || lower.includes('halim') || lower.includes('xalim')) return 'Халим';
  if (lower.includes('жаркоп') || lower.includes('jarkop') || lower.includes('jarkob')) return 'Жаркоп';
  if (lower.includes('лагмон') || lower.includes('лағмон') || lower.includes('лагман') || lower.includes('lagmon') || lower.includes("lag'mon") || lower.includes('lag‘mon')) return 'Лагмон';
  if (lower.includes('kfc') || lower.includes('kfs') || lower.includes('кфс')) return 'Кфс (KFC)';
  if (lower.includes('shashlik') || lower.includes('wawlik') || lower.includes('шашлык') || lower.includes('шашлик')) return 'Tovuq Shashlik';
  if (lower.includes('balero') || lower.includes('baliro') || lower.includes('балеро')) return 'Kuritsa Balero';
  if (lower.includes('teftel') || lower.includes('тефтел')) return 'Teftel';
  if (hasWholeWord(lower, 'say') || hasWholeWord(lower, 'sai') || hasWholeWord(lower, 'сай')) return 'Say';
  if (lower.includes('суйик') || lower.includes('суюк') || lower.includes('суюқ') || lower.includes('suyuq') || lower.includes('suyiq') || lower.includes('shorva') || lower.includes('шорва') || lower.includes('шурва')) return 'Suyuq Sho‘rva';

  return trimmed;
}

/**
 * Parse Kollektiv Daily Menu Text
 * Handles:
 * Setli
 * [Dishes...]
 * Suyiq [count]
 * Bittali
 * [Dishes...]
 * Itogo
 * [Dishes...]
 */
export function parseKollektivMenu(rawText: string): ParsedDailyMenuResult {
  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  let currentSection: 'unknown' | 'setli' | 'bittali' | 'itogo' = 'unknown';

  const setMap: Record<string, number> = {};
  const bittaliMap: Record<string, number> = {};
  const itogoMap: Record<string, number> = {};
  let soupCount = 0;

  for (const line of lines) {
    const lower = line.toLowerCase();

    // Check Section Headers
    if (lower.startsWith('setli') || lower.startsWith('сетли') || lower.startsWith('set')) {
      currentSection = 'setli';
      continue;
    }
    if (lower.startsWith('bittali') || lower.startsWith('биттали') || lower.startsWith('bitali') || lower.startsWith('битали') || lower.startsWith('bitta')) {
      currentSection = 'bittali';
      continue;
    }
    if (lower.startsWith('itogo') || lower.startsWith('итог') || lower.startsWith('jami')) {
      currentSection = 'itogo';
      continue;
    }

    // Check for Suyuq (Soup)
    if (lower.includes('suyiq') || lower.includes('suyuq') || lower.includes('суйик') || lower.includes('суюқ') || lower.includes('суюк') || lower.includes('shorva') || lower.includes('sho‘rva') || lower.includes("sho'rva") || lower.includes('шорва') || lower.includes('шурва')) {
      const match = line.match(/(\d+)/);
      if (match) {
        soupCount = parseInt(match[1], 10);
      }
      continue;
    }

    // Extract Dish Name and Quantity: e.g. "Котлет 55", "Kveskiy: 100 ta", "Say - 120"
    const match = line.match(/^(.*?)[\s:\-–—]+(\d+)\s*(?:ta|та|dona|дона|шт|porsiya|порция)?\.?\s*[^\wа-яё]*$/i);
    if (match) {
      const rawDishName = match[1].replace(/[:\-–—]+$/, '').trim();
      const count = parseInt(match[2], 10);
      const normalizedName = normalizeFoodName(rawDishName);

      if (rawDishName && currentSection === 'setli') {
        setMap[normalizedName] = (setMap[normalizedName] || 0) + count;
      } else if (rawDishName && currentSection === 'bittali') {
        bittaliMap[normalizedName] = (bittaliMap[normalizedName] || 0) + count;
      } else if (rawDishName && currentSection === 'itogo') {
        itogoMap[normalizedName] = (itogoMap[normalizedName] || 0) + count;
      }
    }
  }

  // Combine unique dish names
  const allDishNames = Array.from(
    new Set([...Object.keys(setMap), ...Object.keys(bittaliMap), ...Object.keys(itogoMap)])
  );

  const items: ParsedMenuItem[] = [];
  const discrepancies: string[] = [];

  for (const name of allDishNames) {
    const setC = setMap[name] || 0;
    const bitC = bittaliMap[name] || 0;
    const itogoC = itogoMap[name] || (setC + bitC);
    const sum = setC + bitC;
    const isValid = sum === itogoC;

    if (!isValid && itogoMap[name] !== undefined) {
      discrepancies.push(
        `⚠️ ${name}: Set (${setC}) + Bitali (${bitC}) = ${sum} dona, lekin Itogo ${itogoC} ta yozilgan (farq: ${itogoC - sum} ta)`
      );
    }

    items.push({
      food_name: name,
      set_count: setC,
      single_count: bitC,
      itogo_count: itogoC,
      is_valid_itogo: isValid,
    });
  }

  // Build clean summary
  let summary = `📋 <b>Kollektiv Menyusi Muvaffaqiyatli Qabul Qilindi!</b>\n\n`;
  summary += `🍱 <b>Setli Idishlar (Osiyo Catering):</b>\n`;
  for (const it of items.filter((x) => x.set_count > 0)) {
    summary += `• ${it.food_name}: <b>${it.set_count} ta</b>\n`;
  }

  if (soupCount > 0) {
    summary += `🍲 Suyuq Sho‘rva: <b>${soupCount} ta</b> (Faqat Osiyo)\n`;
  }

  summary += `\n📦 <b>Bittali Idishlar (Osiyo & Ishonchli Taom):</b>\n`;
  for (const it of items.filter((x) => x.single_count > 0)) {
    summary += `• ${it.food_name}: <b>${it.single_count} ta</b>\n`;
  }

  summary += `\n🎯 <b>Jami Pishiriladigan (Itogo):</b>\n`;
  for (const it of items) {
    summary += `• ${it.food_name}: <b>${it.itogo_count} ta</b> ${it.is_valid_itogo ? '✓' : '⚠️'}\n`;
  }

  if (discrepancies.length > 0) {
    summary += `\n❗ <b>Hisobdagi tafovutlar:</b>\n` + discrepancies.join('\n');
  }

  return {
    success: items.length > 0,
    dateKey: getTashkentDateKey(),
    soup_count: soupCount,
    items,
    discrepancies,
    summaryText: summary,
    rawText,
  };
}

/**
 * Sync parsed Kollektiv menu with current food calculator items
 */
export function applyKollektivMenuToFoods(
  parsed: ParsedDailyMenuResult,
  currentFoods: FoodCalculatorItem[]
): FoodCalculatorItem[] {
  const updatedFoods = currentFoods.map(f => ({ ...f }));

  // 1. Reset planned counts for all existing foods so phantom dishes from previous days do not linger
  for (const f of updatedFoods) {
    f.set_planned_count = 0;
    f.single_planned_count = 0;
    f.set_sold_count = 0;
    f.single_sold_count = 0;
    f.replate_needed = 0;
    f.ishonch_given_count = 0;
    f.mahalla_given_count = 0;
    f.lavka_given_count = 0;
  }

  // 2. Update or create soup if present
  if (parsed.soup_count > 0) {
    let soupFood = updatedFoods.find((f) => f.id === 'food_shurva');
    if (soupFood) {
      soupFood.single_planned_count = parsed.soup_count;
      soupFood.single_sold_count = 0;
    } else {
      updatedFoods.push({
        id: 'food_shurva',
        food_name: 'Suyuq Sho‘rva',
        set_planned_count: 0,
        single_planned_count: parsed.soup_count,
        set_excess_count: 0,
        single_excess_count: 0,
        set_sold_count: 0,
        single_sold_count: 0,
        ishonch_given_count: 0,
        mahalla_given_count: 0,
        lavka_given_count: 0,
        replate_needed: 0,
        unit_price_set: 0,
        unit_price_single: 30000,
        is_bitali_only: true,
      });
    }
  }

  // 3. Update or add items from parsed Kollektiv menu
  for (const item of parsed.items) {
    let existing = updatedFoods.find(
      (f) =>
        f.food_name.toLowerCase() === item.food_name.toLowerCase() ||
        normalizeFoodName(f.food_name).toLowerCase() === item.food_name.toLowerCase()
    );

    if (existing) {
      existing.set_planned_count = item.set_count;
      existing.single_planned_count = item.single_count;
      existing.is_bitali_only = item.set_count === 0;
    } else {
      // Add new food item from menu
      const newId = `food_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      updatedFoods.push({
        id: newId,
        food_name: item.food_name,
        set_planned_count: item.set_count,
        single_planned_count: item.single_count,
        set_excess_count: 0,
        single_excess_count: 0,
        set_sold_count: 0,
        single_sold_count: 0,
        ishonch_given_count: 0,
        mahalla_given_count: 0,
        lavka_given_count: 0,
        replate_needed: 0,
        unit_price_set: 55000,
        unit_price_single: 45000,
        is_bitali_only: item.set_count === 0,
      });
    }
  }

  return updatedFoods;
}
