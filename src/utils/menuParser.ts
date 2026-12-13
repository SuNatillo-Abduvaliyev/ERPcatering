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

function stripDecorations(str: string): string {
  return str
    .replace(/[0-9#*]\uFE0F?\u20E3/gu, ' ')
    .replace(/[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u200D\uFE0F\u20E3✅✔️❤️❌⛔️🙅‍♀️🙅‍♂️]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Standardize dish names for Central Kitchen (Osiyo Catering & Ishonchli Taom)
 */
export function normalizeFoodName(raw: string): string {
  const trimmed = stripDecorations(raw);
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
  if (lower.includes('перзол') || lower.includes('perzol') || lower.includes('parzol') || lower.includes('перцол') || lower.includes('пирзол')) {
    return 'Перзола (Perzola)';
  }
  if (lower.includes('нагет') || lower.includes('наггет') || lower.includes('naget') || lower.includes('nugget')) return 'Нагетс';
  if (
    lower.includes('крылыш') ||
    lower.includes('крилиш') ||
    lower.includes('krilish') ||
    lower.includes('kirilish') ||
    lower.includes('kriliw') ||
    lower.includes('kiriliw') ||
    lower.includes('krylish') ||
    lower.includes('kryl') ||
    lower.includes('qanotcha') ||
    hasWholeWord(lower, 'qanot')
  ) {
    return 'Крылышки';
  }
  if (
    lower.includes('бифштек') ||
    lower.includes('bifshtek') ||
    lower.includes('bifstek') ||
    lower.includes('bifwtek') ||
    lower.includes('biwtek') ||
    hasWholeWord(lower, 'bish') ||
    hasWholeWord(lower, 'biw')
  ) {
    return 'Бифштекс';
  }
  if (lower.includes('манти') || lower.includes('manti')) return 'Манти';
  if (lower.includes('макарон') || lower.includes('makaron') || lower.includes('spagetti') || lower.includes('spaghetti') || lower.includes('спагетти')) return 'Макарон';
  if (lower.includes('moshkichiri') || lower.includes('mowkichiri') || lower.includes('mochkichiri') || lower.includes('мошкичири') || hasWholeWord(lower, 'mosh') || hasWholeWord(lower, 'мош')) {
    return 'Moshkichiri';
  }
  if (
    lower.includes('норин') ||
    lower.includes('norin') ||
    lower.includes('норын') ||
    lower.includes('noryn') ||
    hasWholeWord(lower, 'нарин') ||
    hasWholeWord(lower, 'narin')
  ) {
    return 'Норин';
  }
  if (
    lower.includes('аччик') ||
    lower.includes('аччиқ') ||
    lower.includes('ачиқ') ||
    lower.includes('ачик') ||
    lower.includes('achchiq') ||
    lower.includes('achik') ||
    lower.includes('achiq') ||
    lower.includes('achhiq')
  ) {
    return 'Аччик ош';
  }
  if (
    hasWholeWord(lower, 'ош') ||
    hasWholeWord(lower, 'osh') ||
    hasWholeWord(lower, 'ow') ||
    hasWholeWord(lower, 'плов') ||
    hasWholeWord(lower, 'plov') ||
    hasWholeWord(lower, 'palov')
  ) {
    return 'Ош (Плов)';
  }
  if (lower.includes('лангет') || lower.includes('langet')) return 'Лангет';
  if (hasWholeWord(lower, 'ток') || hasWholeWord(lower, 'tok') || lower.includes('долма') || lower.includes('dolma')) return 'Ток (Долма)';
  if (lower.includes('халим') || lower.includes('halim') || lower.includes('xalim')) return 'Халим';
  if (lower.includes('жаркоп') || lower.includes('жаркоб') || lower.includes('jarkop') || lower.includes('jarkob')) return 'Жаркоп';
  if (lower.includes('лагмон') || lower.includes('лағмон') || lower.includes('лагман') || lower.includes('lagmon') || lower.includes("lag'mon") || lower.includes('lag‘mon')) return 'Лагмон';
  if (lower.includes('kfc') || lower.includes('kfs') || lower.includes('кфс')) return 'Кфс (KFC)';
  if (lower.includes('shashlik') || lower.includes('wawlik') || lower.includes('шашлык') || lower.includes('шашлик')) return 'Tovuq Shashlik';
  if (lower.includes('balero') || lower.includes('baliro') || lower.includes('балеро')) return 'Kuritsa Balero';
  if (lower.includes('teftel') || lower.includes('тефтел')) return 'Teftel';
  if (
    lower.includes('gowtsay') ||
    lower.includes('goshtsay') ||
    lower.includes("go'sht say") ||
    lower.includes('go‘sht say') ||
    lower.includes('gosht say') ||
    lower.includes('gushtsay') ||
    lower.includes('gushtsa') ||
    lower.includes('gowsay') ||
    lower.includes('гуштсай') ||
    lower.includes('гушт сай') ||
    lower.includes('гўшт сай')
  ) {
    return 'Go‘sht Say';
  }
  if (hasWholeWord(lower, 'say') || hasWholeWord(lower, 'sai') || hasWholeWord(lower, 'сай')) return 'Say';
  if (lower.includes('суйик') || lower.includes('суюк') || lower.includes('суюқ') || lower.includes('suyuq') || lower.includes('suyiq') || lower.includes('suyuk') || lower.includes('suyik') || lower.includes('shorva') || lower.includes('шорва') || lower.includes('шурва')) return 'Suyuq Sho‘rva';

  return trimmed;
}

const CANONICAL_MENU_ID_BY_NAME: Record<string, string> = {
  'Киевский котлет': 'food_kievskiy',
  'Котлет': 'food_kotlet',
  'Куриный казан кебаб': 'food_kuriniy_kebab',
  'Qozon Kabob': 'food_qozon_kabob',
  'Курица с грибами': 'food_kuritsa_gribami',
  'Перзола (Perzola)': 'food_perzola',
  'Нагетс': 'food_nagets',
  'Крылышки': 'food_krilishki',
  'Бифштекс': 'food_bifshteks',
  'Манти': 'food_manti',
  'Макарон': 'food_spagetti',
  'Moshkichiri': 'food_moshkichiri',
  'Норин': 'food_norin',
  'Аччик ош': 'food_achchiq_osh',
  'Ош (Плов)': 'food_osh',
  'Лангет': 'food_langet',
  'Ток (Долма)': 'food_tok',
  'Халим': 'food_halim',
  'Жаркоп': 'food_jarkop',
  'Лагмон': 'food_lagmon',
  'Кфс (KFC)': 'food_kfc',
  'Tovuq Shashlik': 'food_shashlik',
  'Kuritsa Balero': 'food_balero',
  'Teftel': 'food_teftel',
  'Go‘sht Say': 'food_gosht_say',
  'Say': 'food_say',
  'Suyuq Sho‘rva': 'food_shurva',
};

const SET_SECTION_HEADER_RE = /^(?:[•\-*]*\s*)?(?:setli|сетли)(?:\s+idish(?:da)?)?[\s:：\-–—]*$/i;
const BITTALI_SECTION_HEADER_RE = /^(?:[•\-*]*\s*)?(?:bittali|bitali|биттали|битали)(?:\s+idish(?:da)?)?[\s:：\-–—]*$/i;
const ITOGO_SECTION_HEADER_RE = /^(?:[•\-*]*\s*)?(?:itogo|итого|итог|jami)[\s:：\-–—]*$/i;
const GENERIC_MENU_HEADER_RE = /^(?:[•\-*]*\s*)?(?:menyu|menu|меню|kollektiv(?:\s+menyu(?:si)?)?|bugungi\s+menyu|ertangi\s+menyu)[\s:：\-–—]*$/i;

function classifyMenuLineHeader(line: string): 'setli' | 'bittali' | 'itogo' | 'generic_menu' | null {
  const cleaned = stripDecorations(line);
  if (!cleaned) return null;
  if (SET_SECTION_HEADER_RE.test(cleaned)) return 'setli';
  if (BITTALI_SECTION_HEADER_RE.test(cleaned)) return 'bittali';
  if (ITOGO_SECTION_HEADER_RE.test(cleaned)) return 'itogo';
  if (GENERIC_MENU_HEADER_RE.test(cleaned)) return 'generic_menu';
  return null;
}

/**
 * Determine if a Telegram message is a Kollektiv Daily Menu (Setli / Bittali / Itogo)
 * rather than a customer order (which might include `(Setli idishda)` or a phone number).
 */
export function isKollektivMenuText(rawText: string): boolean {
  const trimmed = rawText.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();

  // Orders always win if explicit order keywords or phones are present
  if (/(?:zakz|zakaz|заказ|buyurtma|order\s*#?\d)/i.test(lower)) return false;
  if (/(?:\+?998[\s\-]*\d[\d\s\-]{7,11})|(?:(?:33|55|71|77|88|9[012345789])[\s\-]*\d{3}[\s\-]*\d{2}[\s\-]*\d{2})|(?:\b\d{9}\b)/.test(trimmed)) {
    return false;
  }

  const lines = trimmed
    .split('\n')
    .map((l) => stripDecorations(l))
    .filter(Boolean);

  const hasSectionHeader = lines.some((l) => classifyMenuLineHeader(l) !== null);
  if (!hasSectionHeader) return false;

  const parsed = parseKollektivMenu(trimmed);
  return parsed.success;
}

function extractDishAndQty(cleanedLine: string): { rawDishName: string; count: number } | null {
  // Suffix qty: "Котлет 55", "Котлет-55", "Perzola: 30 ta"
  const suffixMatch = cleanedLine.match(/^(.*?)[\s:\-–—]+(\d+)\s*(?:ta|та|dona|дона|шт|porsiya|порция)?\.?$/i);
  if (suffixMatch) {
    const rawDishName = suffixMatch[1].replace(/[:\-–—]+$/, '').trim();
    const count = parseInt(suffixMatch[2], 10);
    if (rawDishName && Number.isFinite(count) && count >= 0 && /[a-zA-Z\u0400-\u04FF]{2,}/.test(rawDishName)) {
      return { rawDishName, count };
    }
  }

  // Tight dash separator without spaces: "Котлет-55"
  const tightDashMatch = cleanedLine.match(/^([a-zA-Z\u0400-\u04FF‘ʻ'`\s]+)-(\d+)\s*(?:ta|та|dona|дона|шт)?$/i);
  if (tightDashMatch) {
    const rawDishName = tightDashMatch[1].trim();
    const count = parseInt(tightDashMatch[2], 10);
    if (rawDishName && Number.isFinite(count) && count >= 0) {
      return { rawDishName, count };
    }
  }

  // Leading qty: "55 Котлет" or "55 ta Котлет"
  const leadingMatch = cleanedLine.match(/^(\d+)\s*(?:(?:ta|та|dona|дона|шт)\s+)?([a-zA-Z\u0400-\u04FF‘ʻ'`\s]{2,})$/i);
  if (leadingMatch) {
    const count = parseInt(leadingMatch[1], 10);
    const rawDishName = leadingMatch[2].trim();
    if (rawDishName && Number.isFinite(count) && count >= 0) {
      return { rawDishName, count };
    }
  }

  return null;
}

/**
 * Parse Kollektiv Daily Menu Text
 * Handles full Setli + Bittali + Itogo as well as single-section menus (Setli-only / Bittali-only / Itogo-only)
 */
export function parseKollektivMenu(rawText: string): ParsedDailyMenuResult {
  const lines = rawText
    .split('\n')
    .map((l) => stripDecorations(l))
    .filter((l) => l.length > 0);

  let currentSection: 'unknown' | 'setli' | 'bittali' | 'itogo' | 'generic_menu' = 'unknown';

  const setMap: Record<string, number> = {};
  const bittaliMap: Record<string, number> = {};
  const itogoMap: Record<string, number> = {};
  let soupCount = 0;

  for (const line of lines) {
    const lower = line.toLowerCase();

    const headerType = classifyMenuLineHeader(line);
    if (headerType) {
      currentSection = headerType;
      continue;
    }

    // Check for Suyuq (Soup)
    if (
      lower.includes('suyiq') ||
      lower.includes('suyuq') ||
      lower.includes('suyuk') ||
      lower.includes('suyik') ||
      lower.includes('суйик') ||
      lower.includes('суюқ') ||
      lower.includes('суюк') ||
      lower.includes('shorva') ||
      lower.includes('sho‘rva') ||
      lower.includes("sho'rva") ||
      lower.includes('шорва') ||
      lower.includes('шурва')
    ) {
      const match = line.match(/(\d+)/);
      if (match) {
        soupCount = parseInt(match[1], 10);
      }
      continue;
    }

    const parsedLine = extractDishAndQty(line);
    if (parsedLine) {
      const normalizedName = normalizeFoodName(parsedLine.rawDishName);
      const count = parsedLine.count;

      if (currentSection === 'setli') {
        setMap[normalizedName] = (setMap[normalizedName] || 0) + count;
      } else if (currentSection === 'bittali' || currentSection === 'generic_menu') {
        bittaliMap[normalizedName] = (bittaliMap[normalizedName] || 0) + count;
      } else if (currentSection === 'itogo') {
        itogoMap[normalizedName] = (itogoMap[normalizedName] || 0) + count;
      }
    }
  }

  // If ONLY an "Itogo" section was provided (neither Setli nor Bittali), treat Itogo counts as Bittali planned stock
  // so totalPlannedCooked > 0 and incoming group orders subtract properly!
  const hasAnySetOrBit = Object.keys(setMap).length > 0 || Object.keys(bittaliMap).length > 0;
  if (!hasAnySetOrBit && Object.keys(itogoMap).length > 0) {
    for (const [name, cnt] of Object.entries(itogoMap)) {
      bittaliMap[name] = cnt;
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
    const itogoC = itogoMap[name] !== undefined ? itogoMap[name] : setC + bitC;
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
  const setItems = items.filter((x) => x.set_count > 0);
  if (setItems.length > 0) {
    summary += `🍱 <b>Setli Idishlar (Osiyo Catering):</b>\n`;
    for (const it of setItems) {
      summary += `• ${it.food_name}: <b>${it.set_count} ta</b>\n`;
    }
    summary += `\n`;
  }

  if (soupCount > 0) {
    summary += `🍲 Suyuq Sho‘rva: <b>${soupCount} ta</b> (Faqat Osiyo)\n\n`;
  }

  const singleItems = items.filter((x) => x.single_count > 0);
  if (singleItems.length > 0) {
    summary += `📦 <b>Bittali Idishlar (Osiyo & Ishonchli Taom):</b>\n`;
    for (const it of singleItems) {
      summary += `• ${it.food_name}: <b>${it.single_count} ta</b>\n`;
    }
    summary += `\n`;
  }

  summary += `🎯 <b>Jami Pishiriladigan (Itogo):</b>\n`;
  for (const it of items) {
    summary += `• ${it.food_name}: <b>${it.itogo_count} ta</b> ${it.is_valid_itogo ? '✓' : '⚠️'}\n`;
  }

  if (discrepancies.length > 0) {
    summary += `\n❗ <b>Hisobdagi tafovutlar:</b>\n` + discrepancies.join('\n');
  }

  return {
    success: items.length > 0 || soupCount > 0,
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
  const updatedFoods = currentFoods.map((f) => ({ ...f }));
  const activeMenuIds = new Set<string>();

  // 1. Reset planned/sold counters on existing items before applying the new menu
  for (const f of updatedFoods) {
    f.set_planned_count = 0;
    f.single_planned_count = 0;
    f.set_sold_count = 0;
    f.single_sold_count = 0;
    f.replate_needed = 0;
    f.replate_to_set = 0;
    f.ishonch_given_count = 0;
    f.mahalla_given_count = 0;
    f.lavka_given_count = 0;
  }

  // 2. Update or create soup if present
  if (parsed.soup_count > 0) {
    activeMenuIds.add('food_shurva');
    const soupFood = updatedFoods.find((f) => f.id === 'food_shurva');
    if (soupFood) {
      soupFood.single_planned_count = parsed.soup_count;
      soupFood.single_sold_count = 0;
      soupFood.is_bitali_only = true;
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
        replate_to_set: 0,
        unit_price_set: 0,
        unit_price_single: 30000,
        is_bitali_only: true,
      });
    }
  }

  // 3. Update or add items from parsed Kollektiv menu
  for (const item of parsed.items) {
    const canonicalId = CANONICAL_MENU_ID_BY_NAME[item.food_name];
    const existing = updatedFoods.find(
      (f) =>
        (canonicalId && f.id === canonicalId) ||
        f.food_name.toLowerCase() === item.food_name.toLowerCase() ||
        normalizeFoodName(f.food_name).toLowerCase() === item.food_name.toLowerCase()
    );

    if (existing) {
      existing.set_planned_count = item.set_count;
      existing.single_planned_count = item.single_count;
      existing.is_bitali_only = item.set_count === 0;
      activeMenuIds.add(existing.id);
    } else {
      const newId = canonicalId || `food_${Date.now()}_${Math.random().toString(36).substring(7)}`;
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
        replate_to_set: 0,
        unit_price_set: 55000,
        unit_price_single: 45000,
        is_bitali_only: item.set_count === 0,
      });
      activeMenuIds.add(newId);
    }
  }

  // Prune stale unmentioned dishes from previous days (keep only today's menu dishes or explicit manual excess items)
  return updatedFoods.filter(
    (f) =>
      activeMenuIds.has(f.id) ||
      (f.set_excess_count || 0) > 0 ||
      (f.single_excess_count || 0) > 0
  );
}
