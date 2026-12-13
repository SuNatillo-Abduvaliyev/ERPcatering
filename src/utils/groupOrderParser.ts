import { FoodCalculatorItem, GroupOrder, GroupOrderItem, OrderChannel, OrderPaymentStatus } from '../types';
import {
  calculateBitaliRemainingBalance,
  calculateSetRemainingBalance,
  calculateTotalCooked,
  executePeresipka,
  executePeresipkaToSet,
} from './foodCalculatorMath';
import { normalizeFoodName } from './menuParser';
import { getTashkentDateKey } from './tashkentTime';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsWholeWordOrPhrase(text: string, phrase: string): boolean {
  const cleanPhrase = phrase.trim().toLowerCase();
  if (!cleanPhrase) return false;
  const re = new RegExp(
    `(?:^|[^a-zA-Z\\u0400-\\u04FF0-9])${escapeRegExp(cleanPhrase)}(?:$|[^a-zA-Z\\u0400-\\u04FF0-9])`,
    'i'
  );
  return re.test(text);
}

export interface ParsedRawOrder {
  orderNumber: string;
  branch: 'osiyo' | 'ishonch';
  channel: OrderChannel;
  groupTitle?: string;
  requestedContainer: 'set' | 'single';
  phone: string;
  clientUsername?: string;
  targetTime: string;
  notes: string;
  rawDishes: Array<{ nameQuery: string; quantity: number; containerOverride?: 'set' | 'single' }>;
}

export const ORDER_TEMPLATES = {
  lavka: `Zakaz(Lavka) 4: kadishva✅a

9 Osh
(bitali idishda)`,
  chaka_setli: `Zakaz(Chaka Savdo) 27: doctor

Kfs 4
Shashlik 2
Balero 2
Lagmon 2

Shorva 8🍲🍲
(Setli idishda)
12:00-13:00

Medikal Nur klinika
977490850 klinikani nomeri`,
  chaka_bitali: `Zakaz(Chaka Savdo) 28: klinika

Lagmon 3
Manti 4
(bitali idishda)
12:30

901234567`,
  mahalla: `Zakaz(Mahalla):
Кфс 30
Лагмон 40
Балеро 20
Мошкичири 25
Товук шашлык 35`,
};

/**
 * Dish Synonyms and Aliases mapping for Central Kitchen (Osiyo Catering & Ishonchli Taom)
 */
const DISH_ALIASES: Record<string, string[]> = {
  food_qozon_kabob: [
    'qozon kavob',
    'qozon kabob',
    'qozon',
    'kavob',
    'kabob',
    'казан кебаб',
    'козон кабоб',
    'козон кавоб',
  ],
  food_kuriniy_kebab: [
    'куриный казан кебаб',
    'куриный казан',
    'куриный',
    'tovuq kebab',
    'tovuq qozon',
    'куриный кебаб',
  ],
  food_kotlet: ['kotlet', 'котлет', 'katlet', 'котлеты'],
  food_jarkop: ['jarkop', 'жаркоп', 'jarkob', 'жаркоб', 'jarkop go‘sht'],
  food_manti: ['manti', 'манти', 'mantiya', 'манты'],
  food_shurva: ['shorva', "sho'rva", 'sho‘rva', 'shurva', 'suyuq', 'suyiq', 'suyuk', 'suyik', 'шорва', 'шўрва', 'суюк', 'суйик'],
  food_osh: ['osh', 'ow', 'palov', 'plov', 'ош', 'плов', 'палов'],
  food_norin: ['норин', 'norin', 'норын', 'noryn', 'нарин', 'narin'],
  food_achchiq_osh: [
    'аччик ош',
    'аччиқ ош',
    'ачиқ ош',
    'ачик ош',
    'аччик палов',
    'аччиқ палов',
    'achchiq osh',
    'achik osh',
    'achiq osh',
    'achchiq palov',
    'achik ow',
    'аччик',
    'аччиқ',
    'ачиқ',
    'ачик',
    'achchiq',
    'achik',
    'achiq',
    'achhiq',
  ],
  food_langet: ['langet', 'лангет'],
  food_tok: ['tok', 'dolma', 'ток', 'долма'],
  food_halim: ['halim', 'xalim', 'халим', 'холим'],
  food_spagetti: ['spagetti', 'spaghetti', 'спагетти', 'makaron', 'макарон'],
  food_lagmon: ['lagmon', 'lag‘mon', "lag'mon", 'lamon', 'qovurma lagmon', 'qovuram lagmon', 'лагмон', 'лагман', 'лағмон', 'жаренный лагман', 'ковурма лагмон'],
  food_kfc: ['kfs', 'kfc', 'кфс'],
  food_shashlik: ['shashlik', 'wawlik', 'tovuq shashlik', 'шашлык', 'куриный шашлык', 'шашлик'],
  food_balero: ['kurisa baliro', 'kuritsa balero', 'balero', 'baliro', 'балеро', 'курица балеро'],
  food_moshkichiri: ['mowkichiri', 'moshkichiri', 'mochkichiri', 'mochkra', 'mosh', 'мошкичири', 'мош'],
  food_teftel: ['teftel', 'тефтель', 'тефтели'],
  food_gosht_say: [
    "go'sht say",
    'go‘sht say',
    'gosht say',
    'goshtsay',
    'gowtsay',
    'gushtsay',
    'gushtsa',
    'gowsay',
    'гушт сай',
    'гуштсай',
    'гўшт сай',
  ],
  food_say: ['say', 'sai', 'сай'],
  food_nagets: ['нагетс', 'наггетс', 'наггетсы', 'нагет', 'nagets', 'naggets', 'naget', 'nuggets'],
  food_kuritsa_gribami: ['курица с грибами', 'курица с гриб', 'kuritsa s gribami', 'tovuq qo‘ziqorin', "tovuq qo'ziqorin"],
  food_krilishki: [
    'крылышки',
    'крилишки',
    'крилишк',
    'крылышк',
    'krilishki',
    'kirilishki',
    'kiriliwka',
    'kriliwka',
    'krylishki',
    'qanotcha',
    'qanot',
  ],
  food_bifshteks: ['бифштекс', 'бифштек', 'bifshteks', 'bifstek', 'bifwteks', 'bifwtek', 'biwteks', 'bish', 'biw'],
  food_kievskiy: ['киевский', 'киевская', 'киеский', 'kveskiy', 'kievskiy', 'kiyevskiy', 'kveski'],
  food_perzola: ['перзола', 'перзол', 'perzola', 'parzola', 'перцола', 'пирзола'],
};

/**
 * Clean phone number into neat Uzbekistan format: +998 90 480 03 39
 */
export function formatUzbekPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 9) {
    return `+998 ${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 7)} ${digits.slice(7, 9)}`;
  }
  if (digits.length === 12 && digits.startsWith('998')) {
    const d = digits.slice(3);
    return `+998 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 7)} ${d.slice(7, 9)}`;
  }
  return raw.trim();
}

/**
 * Extract Telegram @username from order message text (excluding bot handle)
 */
export function extractClientUsername(rawText: string): string | undefined {
  if (!rawText) return undefined;
  const matches = rawText.match(/@([a-zA-Z0-9_]{4,32})/g);
  if (!matches) return undefined;
  for (const m of matches) {
    const clean = m.slice(1).trim();
    if (clean.toLowerCase() === 'osiyodeliverybot') continue;
    return clean;
  }
  return undefined;
}

/**
 * Strictly verify that a message begins with "Zakaz" (or "Zakz" / "Заказ")
 * optionally preceded only by leading emojis, symbols, bullets, or whitespace.
 * Messages that merely mention numbers, dish counts, or "zakaz" mid-sentence are NOT orders.
 */
export function startsWithZakazPrefix(rawText: string): boolean {
  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return false;

  const firstLineClean = lines[0]
    .replace(
      /^[0-9#*]\uFE0F?\u20E3|^[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u200D\uFE0F\u20E3❤️✅✔️📌🔥📋•\-*#"':.\s]+/gu,
      ''
    )
    .trim();

  return /^(?:zakaz|zakz|заказ)(?=$|[\s:(#№\d\-_,.!❤️📌🔥✅✔️])/i.test(firstLineClean);
}

/**
 * Detect whether a Telegram message is a valid group order.
 * Only messages starting with "Zakaz" (e.g., "Zakaz 34", "❤️ Zakaz ❤️ 22", "Zakaz(Lavka) 4")
 * are treated as orders; all other numeric messages or dish chatter are ignored as non-orders.
 */
export function looksLikeGroupOrder(rawText: string): boolean {
  const trimmed = rawText.trim();
  if (!trimmed) return false;
  return startsWithZakazPrefix(trimmed);
}

const KNOWN_LAVKA_LOCATIONS = [
  'kadishva',
  'qatortol',
  'farxadskiy',
  'farxad',
  'farxod',
  'xonabod',
  'tansiqboyev',
  'tansiqboev',
  'chorsu',
  'sergeli',
  'yunusobod',
  'chilanzar',
  'chilonzor',
  'beruniy',
  'qoyliq',
  "qo'yliq",
  'farhod',
  'sebzor',
  'oloy',
  'parkent',
  'karasu',
  'aviator',
  'maksim gorkiy',
  'tuzel',
  'lisunova',
];

export const CANONICAL_FOOD_META: Record<string, { name: string; bitaliOnly: boolean }> = {
  food_qozon_kabob: { name: 'Qozon Kabob', bitaliOnly: false },
  food_kuriniy_kebab: { name: 'Куриный казан кебаб', bitaliOnly: false },
  food_kotlet: { name: 'Котлет', bitaliOnly: false },
  food_jarkop: { name: 'Jarkop', bitaliOnly: false },
  food_manti: { name: 'Манти', bitaliOnly: false },
  food_shurva: { name: 'Suyuq Sho‘rva', bitaliOnly: true },
  food_osh: { name: 'Ош (Плов)', bitaliOnly: false },
  food_norin: { name: 'Норин', bitaliOnly: true },
  food_achchiq_osh: { name: 'Аччик ош', bitaliOnly: true },
  food_langet: { name: 'Лангет', bitaliOnly: false },
  food_tok: { name: 'Ток (Долма)', bitaliOnly: false },
  food_halim: { name: 'Халим', bitaliOnly: false },
  food_spagetti: { name: 'Макарон (Спагетти)', bitaliOnly: false },
  food_lagmon: { name: 'Lag‘mon', bitaliOnly: false },
  food_kfc: { name: 'Кфс (KFC)', bitaliOnly: false },
  food_shashlik: { name: 'Tovuq Shashlik', bitaliOnly: false },
  food_balero: { name: 'Kuritsa Balero', bitaliOnly: false },
  food_moshkichiri: { name: 'Moshkichiri', bitaliOnly: false },
  food_teftel: { name: 'Teftel', bitaliOnly: false },
  food_gosht_say: { name: 'Go‘sht Say', bitaliOnly: false },
  food_say: { name: 'Say', bitaliOnly: false },
  food_nagets: { name: 'Нагетс', bitaliOnly: false },
  food_kuritsa_gribami: { name: 'Курица с грибами', bitaliOnly: false },
  food_krilishki: { name: 'Крылышки', bitaliOnly: false },
  food_bifshteks: { name: 'Бифштекс', bitaliOnly: false },
  food_kievskiy: { name: 'Киевский котлет', bitaliOnly: false },
  food_perzola: { name: 'Перзола (Perzola)', bitaliOnly: false },
};

export function resolveCanonicalFoodId(query: string): string | null {
  const q = query.toLowerCase().trim();
  const candidates: Array<{ foodId: string; aliasLen: number }> = [];
  for (const [foodId, aliases] of Object.entries(DISH_ALIASES)) {
    for (const alias of aliases) {
      const matched =
        alias.length <= 5
          ? containsWholeWordOrPhrase(q, alias) || q === alias
          : q === alias || q.includes(alias) || (q.length >= 5 && alias.includes(q));
      if (matched) {
        candidates.push({ foodId, aliasLen: alias.length });
      }
    }
  }
  candidates.sort((a, b) => b.aliasLen - a.aliasLen);
  return candidates[0]?.foodId || null;
}

function stripEmojisAndKeycaps(raw: string): string {
  return raw
    .replace(/[0-9#*]\uFE0F?\u20E3/gu, ' ')
    .replace(/[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u200D\uFE0F\u20E3❤️✅✔️🙅‍♀️🙅‍♂️]/gu, ' ');
}

function cleanLavkaGroupTitle(rawAfterMatch: string): string {
  // Remove emojis, keycaps, flags, trailing single-letter courier markers (like "✅a", "✅B"), punctuation, container hints
  let cleaned = stripEmojisAndKeycaps(rawAfterMatch)
    .replace(/\(\s*(?:lavka|лавка|chakk?a\s*savdo|mahalla|bitali\s*idishda|bittali\s*idishda|setli\s*idishda)\s*\)/gi, ' ')
    .replace(/\b(?:lavka|лавка)\b/gi, ' ')
    .replace(/[:#\-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Remove trailing isolated 1-2 letter tags like "a", "B", "x", "o" left after "✅"
  cleaned = cleaned.replace(/\s+[a-zA-Zа-яА-ЯёЁ]{1,2}$/, '').trim();
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Parse raw Telegram group message into structured data
 */
export function parseRawGroupOrderMessage(
  rawText: string,
  defaultBranch: 'osiyo' | 'ishonch' = 'osiyo',
  lockBranch: boolean = false
): ParsedRawOrder {
  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const fullTextLower = rawText.toLowerCase();

  // Branch detection: if called from a bound Telegram group (lockBranch = true),
  // NEVER let random words inside notes flip the order to the other branch.
  let branch: 'osiyo' | 'ishonch' = defaultBranch;
  if (!lockBranch) {
    if (fullTextLower.includes('ishonch') || fullTextLower.includes('ишонч')) {
      branch = 'ishonch';
    } else if (
      fullTextLower.includes('азия') ||
      fullTextLower.includes('aziyaga') ||
      fullTextLower.includes('азияга') ||
      fullTextLower.includes('osiyo')
    ) {
      branch = 'osiyo';
    }
  }

  let orderNumber = '';
  let phone = '';
  let targetTime = '';
  let headerRemainder = '';
  const noteLines: string[] = [];
  const rawDishes: Array<{ nameQuery: string; quantity: number; containerOverride?: 'set' | 'single' }> = [];
  let hasOrderLevelBitaliTag = false;
  let hasOrderLevelSetliTag = false;

  for (const line of lines) {
    const lower = line.toLowerCase();

    // Check standalone container tag lines like "(Setli idishda)" or "(bitali idishda)"
    if (/^\(?\s*(?:setli|сетли|bitali|bittali)\s*(?:idishda|idish)?\s*\)?$/i.test(line)) {
      if (/bitali|bittali/i.test(lower)) hasOrderLevelBitaliTag = true;
      if (/setli|сетли/i.test(lower)) hasOrderLevelSetliTag = true;
      continue;
    }

    // 1. Check for Order Number (e.g. "Zakaz(Lavka) 4: kadishva✅a", "Zakaz(Chaka Savdo) 27: doctor", "❤️ Zakaz ❤️ 22")
    const orderMatch =
      line.match(/(?:zakz|zakaz|заказ|order|buyurtma)(?:\s*\([^)]*\))?[^\d]*(\d+)/i) ||
      line.match(/^[^\d]*#(\d+)/);

    if (orderMatch && !orderNumber) {
      orderNumber = `Zakaz #${orderMatch[1]}`;
      const afterMatch = stripEmojisAndKeycaps(line.replace(orderMatch[0], ''))
        .replace(/\(\s*(?:lavka|лавка|chakk?a\s*savdo|mahalla)\s*\)/gi, '')
        .replace(/[#:\-_]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (afterMatch.length > 0) {
        headerRemainder = afterMatch;
        noteLines.push(afterMatch);
      }
      continue;
    }

    // Header-only Zakaz tag line without an order number (e.g. "Zakaz(Mahalla):" or "Zakaz(Lavka):")
    const headerOnlyMatch = stripEmojisAndKeycaps(line)
      .trim()
      .match(/^(?:zakz|zakaz|заказ)(?:\s*\([^)]*\))?[\s:：\-–—]*$/i);
    if (headerOnlyMatch && !orderNumber) {
      continue;
    }

    // 2. Check for Phone Number (e.g. +998949808806, 901151004, 977781905 Темур ака)
    const phoneMatch = line.match(/(?:\+?998[\s\-]*\d[\d\s\-]{7,11})|(?:(?:33|55|71|77|88|9[012345789])[\s\-]*\d{3}[\s\-]*\d{2}[\s\-]*\d{2})|(?:\b\d{9}\b)/);
    if (phoneMatch) {
      if (!phone) {
        phone = formatUzbekPhone(phoneMatch[0]);
      }
      continue;
    }

    // 3. Check for Target Time or Time Range (e.g. "12:00-13:00", "12:00_13:00", "12 00 ga", "11:30✅")
    const timeMatch = line.match(/(\b\d{1,2}[:._\/\-]\d{2}\b(?:\s*[-_\/]\s*\d{1,2}[:._\/\-]\d{2})?(?:\s*ga)?|\b\d{1,2}\s+\d{2}\s*ga\b)/i);
    if (timeMatch) {
      if (!targetTime) {
        const cleanTime = timeMatch[1].replace(/\s*ga/i, '').replace(/\s+/g, ':').replace(/[_\/]/g, ':');
        targetTime = cleanTime;
      }
      continue;
    }

    // 3.5 Check for Monetary Price / Sum lines (e.g. "120.000", "50.000 so'm", "190 000")
    const isPriceLine =
      /^\s*\d{1,4}[.,\s]000\s*(?:so['‘ʻ]?m|sum|сум)?\s*$/i.test(line) ||
      /^\s*\d{5,7}\s*(?:so['‘ʻ]?m|sum|сум)?\s*$/i.test(line);
    if (isPriceLine) {
      noteLines.push(`Summa: ${line.trim()}`);
      continue;
    }

    // 4. Check for Side items / Special requests (only if line does NOT contain a dish+qty pair)
    const strippedContainerLine = line
      .replace(/\(\s*(?:setli|сетли|bitali|bittali)\s*(?:idishda|idish)?\s*\)/gi, ' ')
      .trim();
    const hasLineNumber = /\b\d{1,3}\b/.test(strippedContainerLine);
    const hasDishInLine =
      hasLineNumber &&
      Object.values(DISH_ALIASES).some((aliases) =>
        aliases.some((alias) =>
          alias.length <= 4
            ? containsWholeWordOrPhrase(strippedContainerLine, alias)
            : strippedContainerLine.toLowerCase().includes(alias)
        )
      );

    const NON_DISH_NOTE_RE =
      /(?:^|[^a-zA-Z\u0400-\u04FF])(?:qavat(?:da|ga)?|etaj(?:da|ga)?|dom|uy|kvartal|kvartira|kv(?:-?l)?|podezd|podvezd|podyezd|korpus|blok|bino|xona(?:don|ga)?|kabinet|minut(?:da)?|daqiqa(?:da)?|soat(?:da)?|kishi(?:ga)?|odam(?:ga)?|ming|so['‘ʻ]?m|sum|сум|тыс|proezd(?:a)?|proyezd(?:a)?|tupik|тупик|туп|проезд(?:а)?|улица|кўча|ko['‘ʻ]?cha|mavze|мавзе|мкр|mikrorayon|paket|salfetka|vilka|qoshiq|tarelka|chilonzor|chilanzar|yunusobod|sergeli|yashnobod|qorasuv|karasu|ttz|kadishva|qatortol|farxod|farhod|chorsu|sebzor|oloy|parkent|lisunova|tuzel|qoyliq|qo['‘ʻ]?yliq|beruniy|darxon|minor|novza)(?:$|[^a-zA-Z\u0400-\u04FF])/i;

    if (
      !hasDishInLine &&
      (lower.includes('non') ||
        lower.includes('нон') ||
        lower.includes('salat') ||
        lower.includes('kanpot') ||
        lower.includes('kampot') ||
        lower.includes('kompot') ||
        lower.includes('karkade') ||
        lower.includes('choy') ||
        lower.includes('idishda') ||
        lower.includes('qora') ||
        lower.includes('eski') ||
        lower.includes('solila') ||
        lower.includes('berila') ||
        lower.includes('keremas') ||
        lower.includes('керемас') ||
        lower.includes('shorvasiz') ||
        lower.includes('шурвасиз') ||
        lower.includes('suyuqsiz') ||
        lower.includes('moomkin') ||
        lower.includes('mumkin') ||
        lower.includes('dostavka') ||
        lower.includes('yetkazish') ||
        NON_DISH_NOTE_RE.test(lower))
    ) {
      if (/\b(?:bitali|bittali)\s*(?:idishda|idish)?\b/i.test(lower)) hasOrderLevelBitaliTag = true;
      if (/\b(?:setli|сетли)\s*(?:idishda|idish)?\b/i.test(lower)) hasOrderLevelSetliTag = true;
      noteLines.push(line.replace(/❤️/g, '').trim());
      continue;
    }

    // Inline container hint on THIS dish line (e.g. "2 Osh (bittali idishda)")
    const lineHasInlineBitali =
      /\(\s*(?:bitali|bittali)\s*(?:idishda|idish)?\s*\)/i.test(lower) ||
      /\b(?:bitali|bittali)\s+(?:idishda|idish)\b/i.test(lower);
    const lineHasInlineSetli =
      /\(\s*(?:setli|сетли)\s*(?:idishda|idish)?\s*\)/i.test(lower) ||
      /\b(?:setli|сетли)\s+(?:idishda|idish)\b/i.test(lower) ||
      /\b5\s*tali\b/i.test(lower) ||
      /\blanchboks\b/i.test(lower);
    const lineContainerOverride: 'set' | 'single' | undefined = lineHasInlineBitali
      ? 'single'
      : lineHasInlineSetli
      ? 'set'
      : undefined;

    // 5. Check for Dish and Quantity (e.g. "Jarkop 3", "Osh 2", "Кфс х1", "1 та лангет", "Shorva 1🍲")
    const cleanLine = stripEmojisAndKeycaps(strippedContainerLine.replace(/@[a-zA-Z0-9_]{3,32}/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanLine) continue;
    const qtyTrailingMatch = cleanLine.match(/^(.*?)\s*[-–xх×]?\s*(\d{1,3})\s*(?:ta|та|dona|порц(?:ии|ию)?)?$/i);
    const qtyLeadingMatch = cleanLine.match(/^(\d{1,3})\s*(?:(?:ta|та|dona|порц(?:ии|ию)?)\s+)?([a-zA-Z\u0400-\u04FF].*)$/i);

    const hasAlpha = (s: string) => /[a-zA-Z\u0400-\u04FF]{2,}/.test(s) && !/^\+?\d/.test(s.trim());

    if (qtyLeadingMatch && hasAlpha(qtyLeadingMatch[2])) {
      const qty = parseInt(qtyLeadingMatch[1], 10);
      const dishName = qtyLeadingMatch[2].trim();
      if (dishName && qty > 0 && qty <= 500) {
        rawDishes.push({ nameQuery: dishName, quantity: qty, containerOverride: lineContainerOverride });
        continue;
      }
    } else if (qtyTrailingMatch && hasAlpha(qtyTrailingMatch[1])) {
      const dishName = qtyTrailingMatch[1].replace(/[-–:]+$/, '').trim();
      const qty = parseInt(qtyTrailingMatch[2], 10);
      if (dishName && qty > 0 && qty <= 500) {
        rawDishes.push({ nameQuery: dishName, quantity: qty, containerOverride: lineContainerOverride });
        continue;
      }
    } else {
      const genericQtyMatch = cleanLine.match(/\b(\d{1,3})\b/);
      if (genericQtyMatch) {
        const qty = parseInt(genericQtyMatch[1], 10);
        const namePart = cleanLine
          .replace(genericQtyMatch[0], '')
          .replace(/[^\w\s\u0400-\u04FF‘ʻ'`]/gu, '')
          .trim();
        if (hasAlpha(namePart) && qty > 0 && qty <= 500) {
          rawDishes.push({ nameQuery: namePart, quantity: qty, containerOverride: lineContainerOverride });
          continue;
        }
      }
      if (/\b(?:bitali|bittali)\s*(?:idishda|idish)?\b/i.test(lower)) hasOrderLevelBitaliTag = true;
      if (/\b(?:setli|сетли)\s*(?:idishda|idish)?\b/i.test(lower)) hasOrderLevelSetliTag = true;
      noteLines.push(line.replace(/❤️/g, '').trim());
    }
  }

  // Channel & Container resolution
  let channel: OrderChannel = branch === 'ishonch' ? 'ishonch' : 'chaka_savdo';
  let groupTitle: string | undefined = undefined;

  if (branch === 'osiyo') {
    const hasLavkaKeyword =
      /\(\s*lavka\s*\)/i.test(fullTextLower) ||
      /\b(?:lavka|лавка)\b/i.test(fullTextLower);
    const hasExplicitOrderKeyword = /(?:zakz|zakaz|заказ|buyurtma|order\s*#?\d)/i.test(fullTextLower);
    const matchedKnownLavka = KNOWN_LAVKA_LOCATIONS.find((loc) => fullTextLower.includes(loc));
    const hasChakaKeyword =
      /\(\s*chakk?a\s*savdo\s*\)/i.test(fullTextLower) ||
      /\bchakk?a\s*savdo\b/i.test(fullTextLower) ||
      /\bko['‘ʻ]?cha\b/i.test(fullTextLower);
    const hasMahallaKeyword =
      /\(\s*mahalla\s*\)/i.test(fullTextLower) ||
      /\b(?:mahalla|махалла)\b/i.test(fullTextLower);

    const totalRawQty = rawDishes.reduce((s, d) => s + d.quantity, 0);
    const looksLikeBulkMahalla =
      !hasExplicitOrderKeyword &&
      !phone &&
      !targetTime &&
      !hasLavkaKeyword &&
      !hasChakaKeyword &&
      !fullTextLower.includes('setli') &&
      !fullTextLower.includes('сетли') &&
      (totalRawQty >= 15 || rawDishes.length >= 3);

    if (hasMahallaKeyword || looksLikeBulkMahalla) {
      channel = 'mahalla';
      groupTitle = 'Mahalla Catering';
      if (!orderNumber) orderNumber = 'Mahalla Catering';
    } else if (hasLavkaKeyword || (!hasExplicitOrderKeyword && !hasChakaKeyword && Boolean(matchedKnownLavka))) {
      channel = 'lavka';
      const cleanedTitle = headerRemainder ? cleanLavkaGroupTitle(headerRemainder) : '';
      groupTitle =
        cleanedTitle ||
        (matchedKnownLavka ? matchedKnownLavka.charAt(0).toUpperCase() + matchedKnownLavka.slice(1) : 'Lavka');
    } else {
      channel = 'chaka_savdo';
      if (headerRemainder) {
        groupTitle = cleanLavkaGroupTitle(headerRemainder) || undefined;
      }
    }
  }

  // Container detection:
  // - Ishonchli Taom -> strictly Bittali ('single')
  // - Lavka -> strictly Bittali ('single')
  // - Mahalla -> strictly Bittali ('single')
  // - Osiyo non-Lavka (Zakaz 34, Chaka Savdo) -> DEFAULT is Setli ('set') unless explicitly marked (bitali idishda)
  //   (Dishes absent from Setli menu such as Norin, Achchiq osh, Sho'rva are forced to Bittali via food.is_bitali_only)
  let requestedContainer: 'set' | 'single' = 'single';
  if (branch === 'osiyo' && channel === 'chaka_savdo') {
    const headerHasSetli =
      /\b(?:setli|сетли|5\s*tali|lanchboks)\b/i.test(headerRemainder) || hasOrderLevelSetliTag;
    const headerHasBitali =
      /\b(?:bitali|bittali)\b/i.test(headerRemainder) || hasOrderLevelBitaliTag;

    requestedContainer = headerHasBitali && !headerHasSetli ? 'single' : 'set';
  }

  if (!orderNumber) {
    orderNumber = channel === 'mahalla' ? 'Mahalla Catering' : `Zakaz #${Math.floor(10 + Math.random() * 89)}`;
  }

  const clientUsername = extractClientUsername(rawText);

  return {
    orderNumber,
    branch,
    channel,
    groupTitle,
    requestedContainer,
    phone,
    clientUsername,
    targetTime: targetTime || '12:00',
    notes: noteLines.filter((n) => n.length > 0).join(', '),
    rawDishes,
  };
}

/**
 * Match a raw query against food calculator items list using synonyms
 */
export function matchFoodItem(
  query: string,
  foods: FoodCalculatorItem[]
): FoodCalculatorItem | null {
  const q = query.toLowerCase().trim();
  if (!q) return null;
  const qNormalized = normalizeFoodName(q).toLowerCase();

  // 1a. Exact name or normalized name match (prevents "Киевский котлет" matching "Котлет")
  for (const food of foods) {
    const fName = food.food_name.toLowerCase().trim();
    if (fName === q || normalizeFoodName(fName).toLowerCase() === qNormalized) {
      return food;
    }
  }

  // 1b. Canonical alias resolution sorted by longest matching alias first
  const aliasMatches: Array<{ foodId: string; aliasLen: number }> = [];
  for (const [foodId, aliases] of Object.entries(DISH_ALIASES)) {
    for (const alias of aliases) {
      const matched =
        alias.length <= 5
          ? containsWholeWordOrPhrase(q, alias) || q === alias
          : q.includes(alias);
      if (matched) {
        aliasMatches.push({ foodId, aliasLen: alias.length });
      }
    }
  }
  aliasMatches.sort((a, b) => b.aliasLen - a.aliasLen);

  // Prevent specific multi-word dishes (e.g. "Аччик ош", "Киевский котлет", "Moshkichiri", "Go'sht Say")
  // from mistakenly falling back onto a shorter base dish ("Ош", "Котлет", "Say") if not in `foods` yet.
  const bestCanonicalId = aliasMatches[0]?.foodId || null;
  if (bestCanonicalId) {
    const foundById = foods.find((f) => f.id === bestCanonicalId);
    if (foundById) return foundById;
    const aliases = DISH_ALIASES[bestCanonicalId] || [];
    const foundByAliasName = foods.find((f) => {
      const fn = f.food_name.toLowerCase();
      return aliases.some((a) =>
        a.length <= 4 ? containsWholeWordOrPhrase(fn, a) : fn.includes(a)
      );
    });
    if (foundByAliasName) return foundByAliasName;
    return null;
  }

  // 2. Safe whole-word / longer substring match against current foods list
  for (const food of foods) {
    const fName = food.food_name.toLowerCase();
    if (q.length <= 4) {
      if (containsWholeWordOrPhrase(fName, q)) return food;
    } else if (fName.includes(q) || q.includes(fName)) {
      return food;
    }
  }

  // 3. Specific fallback keywords (ordered specific-first)
  if (
    q.includes('норин') ||
    q.includes('norin') ||
    q.includes('норын') ||
    q.includes('noryn') ||
    containsWholeWordOrPhrase(q, 'нарин') ||
    containsWholeWordOrPhrase(q, 'narin')
  ) {
    return foods.find((f) => f.id === 'food_norin') || null;
  }
  if (
    q.includes('аччик') ||
    q.includes('аччиқ') ||
    q.includes('ачиқ') ||
    q.includes('ачик') ||
    q.includes('achchiq') ||
    q.includes('achik') ||
    q.includes('achiq') ||
    q.includes('achhiq')
  ) {
    return foods.find((f) => f.id === 'food_achchiq_osh') || null;
  }
  if (q.includes('киев') || q.includes('kiev') || q.includes('kvesk')) {
    return foods.find((f) => f.id === 'food_kievskiy') || null;
  }
  if (q.includes('курица с гриб') || q.includes('grib') || q.includes('qo‘ziqorin') || q.includes("qo'ziqorin")) {
    return foods.find((f) => f.id === 'food_kuritsa_gribami') || null;
  }
  if (q.includes('перзол') || q.includes('perzol') || q.includes('parzol') || q.includes('перцол') || q.includes('пирзол')) {
    return foods.find((f) => f.id === 'food_perzola') || null;
  }
  if (q.includes('нагет') || q.includes('наггет') || q.includes('naget') || q.includes('nugget')) {
    return foods.find((f) => f.id === 'food_nagets') || null;
  }
  if (
    q.includes('крылыш') ||
    q.includes('крилиш') ||
    q.includes('krilish') ||
    q.includes('kirilish') ||
    q.includes('kriliw') ||
    q.includes('kiriliw') ||
    q.includes('kryl') ||
    containsWholeWordOrPhrase(q, 'qanot')
  ) {
    return foods.find((f) => f.id === 'food_krilishki') || null;
  }
  if (
    q.includes('бифштек') ||
    q.includes('bifshtek') ||
    q.includes('bifstek') ||
    q.includes('bifwtek') ||
    q.includes('biwtek') ||
    containsWholeWordOrPhrase(q, 'bish') ||
    containsWholeWordOrPhrase(q, 'biw')
  ) {
    return foods.find((f) => f.id === 'food_bifshteks') || null;
  }
  if (q.includes('jarkop') || q.includes('жаркоп') || q.includes('жаркоб') || q.includes('jarkob')) {
    return foods.find((f) => f.id === 'food_jarkop') || null;
  }
  if (q.includes('kotlet') || q.includes('котлет')) {
    return foods.find((f) => f.id === 'food_kotlet') || null;
  }
  if (q.includes('куриный') || (q.includes('tovuq') && q.includes('kebab'))) {
    return foods.find((f) => f.id === 'food_kuriniy_kebab') || null;
  }
  if (q.includes('kavob') || q.includes('kabob') || q.includes('qozon')) {
    return foods.find((f) => f.id === 'food_qozon_kabob') || null;
  }
  if (q.includes('shorva') || q.includes('shurva') || q.includes('sho‘rva') || q.includes("sho'rva") || q.includes('suyuq') || q.includes('suyiq') || q.includes('suyuk') || q.includes('suyik') || q.includes('суюк') || q.includes('суйик')) {
    return foods.find((f) => f.id === 'food_shurva') || null;
  }
  if (q.includes('manti') || q.includes('манти')) {
    return foods.find((f) => f.id === 'food_manti') || null;
  }
  if (q.includes('mowkichiri') || q.includes('moshkichiri') || q.includes('mochkichiri') || q.includes('мошкичири') || containsWholeWordOrPhrase(q, 'mosh') || containsWholeWordOrPhrase(q, 'мош')) {
    return foods.find((f) => f.id === 'food_moshkichiri') || null;
  }
  if (
    containsWholeWordOrPhrase(q, 'osh') ||
    containsWholeWordOrPhrase(q, 'ow') ||
    containsWholeWordOrPhrase(q, 'ош') ||
    containsWholeWordOrPhrase(q, 'plov') ||
    containsWholeWordOrPhrase(q, 'palov') ||
    containsWholeWordOrPhrase(q, 'плов')
  ) {
    return foods.find((f) => f.id === 'food_osh') || null;
  }
  if (q.includes('langet') || q.includes('лангет')) {
    return foods.find((f) => f.id === 'food_langet') || null;
  }
  if (containsWholeWordOrPhrase(q, 'tok') || containsWholeWordOrPhrase(q, 'ток') || q.includes('dolma') || q.includes('долма')) {
    return foods.find((f) => f.id === 'food_tok') || null;
  }
  if (q.includes('halim') || q.includes('xalim') || q.includes('халим')) {
    return foods.find((f) => f.id === 'food_halim') || null;
  }
  if (q.includes('spagetti') || q.includes('spaghetti') || q.includes('makaron') || q.includes('макарон')) {
    return foods.find((f) => f.id === 'food_spagetti') || null;
  }
  if (q.includes('lagmon') || q.includes('лагмон') || q.includes('лағмон') || q.includes('lamon') || q.includes('лагман')) {
    return foods.find((f) => f.id === 'food_lagmon') || null;
  }
  if (q.includes('kfs') || q.includes('kfc') || q.includes('кфс')) {
    return foods.find((f) => f.id === 'food_kfc') || null;
  }
  if (q.includes('shashlik') || q.includes('wawlik') || q.includes('шашлык') || q.includes('шашлик')) {
    return foods.find((f) => f.id === 'food_shashlik') || null;
  }
  if (q.includes('balero') || q.includes('baliro') || q.includes('балеро')) {
    return foods.find((f) => f.id === 'food_balero') || null;
  }
  if (q.includes('teftel') || q.includes('тефтел')) {
    return foods.find((f) => f.id === 'food_teftel') || null;
  }
  if (
    q.includes('gowtsay') ||
    q.includes('goshtsay') ||
    q.includes('gushtsay') ||
    q.includes('gushtsa') ||
    q.includes("go'sht say") ||
    q.includes('go‘sht say') ||
    q.includes('gosht say') ||
    q.includes('гуштсай') ||
    q.includes('гушт сай')
  ) {
    return (
      foods.find((f) => f.id === 'food_gosht_say' || normalizeFoodName(f.food_name) === 'Go‘sht Say') ||
      foods.find((f) => f.id === 'food_say' || normalizeFoodName(f.food_name) === 'Say') ||
      null
    );
  }
  if (containsWholeWordOrPhrase(q, 'say') || containsWholeWordOrPhrase(q, 'sai') || containsWholeWordOrPhrase(q, 'сай')) {
    return (
      foods.find((f) => f.id === 'food_say' || normalizeFoodName(f.food_name) === 'Say') ||
      foods.find((f) => f.id === 'food_gosht_say' || normalizeFoodName(f.food_name) === 'Go‘sht Say') ||
      null
    );
  }

  return null;
}

function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[m][n];
}

/**
 * Bounded fuzzy dish matcher for minor, unambiguous typos (e.g., "bifshtdks" -> "Бифштекс", "jarlob" -> "Jarkop").
 * Completely unintelligible/garbled strings return null so the bot flags an admin instead of guessing or creating fake dishes.
 */
export function fuzzyResolveFood(
  query: string,
  foods: FoodCalculatorItem[]
): { food: FoodCalculatorItem | null; canonicalId: string | null } | null {
  const q = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (q.length < 5 || q.split(' ').length > 3) return null;
  const maxDist = q.length >= 8 ? 2 : 1;

  const candidates: Array<{ foodId: string; food: FoodCalculatorItem | null; alias: string }> = [];

  for (const food of foods) {
    const cleanName = food.food_name
      .toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanName.length >= 5) {
      candidates.push({ foodId: food.id, food, alias: cleanName });
    }
  }

  for (const [canonicalId, aliases] of Object.entries(DISH_ALIASES)) {
    const existingFood = foods.find((f) => f.id === canonicalId) || null;
    for (const alias of aliases) {
      const cleanAlias = alias.toLowerCase().trim();
      if (cleanAlias.length >= 5) {
        candidates.push({ foodId: canonicalId, food: existingFood, alias: cleanAlias });
      }
    }
  }

  let bestDist = Infinity;
  const bestFoodIds = new Set<string>();
  let bestMatch: { food: FoodCalculatorItem | null; canonicalId: string | null } | null = null;

  for (const cand of candidates) {
    if (Math.abs(q.length - cand.alias.length) > maxDist) continue;
    if (q[0] !== cand.alias[0] && q[1] !== cand.alias[0]) continue;
    const dist = damerauLevenshtein(q, cand.alias);
    if (dist > maxDist) continue;
    if (dist / Math.max(q.length, cand.alias.length) > 0.25) continue;

    if (dist < bestDist) {
      bestDist = dist;
      bestFoodIds.clear();
      bestFoodIds.add(cand.foodId);
      bestMatch = {
        food: cand.food,
        canonicalId: CANONICAL_FOOD_META[cand.foodId] ? cand.foodId : null,
      };
    } else if (dist === bestDist) {
      bestFoodIds.add(cand.foodId);
    }
  }

  if (bestFoodIds.size !== 1 || !bestMatch) {
    return null;
  }

  return bestMatch;
}

/**
 * Compute newly added items between previous order items and updated order items (for Mahalla timestamped edit logs)
 */
export function computeAddedItemsDiff(
  prevItems: Array<{ foodId: string; foodName: string; quantity: number }>,
  nextItems: Array<{ foodId: string; foodName: string; quantity: number }>
): Array<{ foodName: string; quantity: number }> {
  const prevMap = new Map<string, number>();
  for (const it of prevItems) {
    const key = it.foodId || it.foodName.toLowerCase();
    prevMap.set(key, (prevMap.get(key) || 0) + it.quantity);
  }

  const diff: Array<{ foodName: string; quantity: number }> = [];
  const nextAgg = new Map<string, { foodName: string; quantity: number }>();
  for (const it of nextItems) {
    const key = it.foodId || it.foodName.toLowerCase();
    const cur = nextAgg.get(key);
    if (cur) {
      cur.quantity += it.quantity;
    } else {
      nextAgg.set(key, { foodName: it.foodName, quantity: it.quantity });
    }
  }

  for (const [key, item] of nextAgg.entries()) {
    const prevQty = prevMap.get(key) || 0;
    const delta = item.quantity - prevQty;
    if (delta > 0) {
      diff.push({ foodName: item.foodName, quantity: delta });
    }
  }

  return diff;
}

/**
 * Aggregate 7-day Lavka group dish consumption history so Admins avoid repeating dishes 2-3x/week per Lavka branch
 */
export function aggregateLavkaWeeklyHistory(
  orders: GroupOrder[],
  referenceDateKey: string = getTashkentDateKey(),
  daysWindow: number = 7
): Array<{
  groupTitle: string;
  dishes: Array<{
    foodName: string;
    totalQuantity: number;
    dates: string[];
    lastDate: string;
    orderCount: number;
  }>;
}> {
  const refTime = Date.parse(`${referenceDateKey}T23:59:59+05:00`);
  const minTime = refTime - daysWindow * 24 * 60 * 60 * 1000;

  const branchMap = new Map<
    string,
    {
      groupTitle: string;
      dishes: Map<
        string,
        {
          foodName: string;
          totalQuantity: number;
          dates: Set<string>;
          lastDate: string;
          orderCount: number;
        }
      >;
    }
  >();

  for (const order of orders) {
    if (order.status === 'cancelled' || order.channel !== 'lavka') continue;
    const createdStr = order.createdAt || `${referenceDateKey}T00:00:00+05:00`;
    const createdMs = Date.parse(createdStr);
    const datePart = Number.isNaN(createdMs) ? createdStr.slice(0, 10) : getTashkentDateKey(new Date(createdMs));
    if (!Number.isNaN(createdMs) && (createdMs < minTime || createdMs > refTime)) {
      continue;
    }

    const title = (order.groupTitle || 'Lavka Guruhi').trim();
    const titleKey = title.toLowerCase();
    if (!branchMap.has(titleKey)) {
      branchMap.set(titleKey, { groupTitle: title, dishes: new Map() });
    }
    const branchEntry = branchMap.get(titleKey)!;

    for (const item of order.items || []) {
      const dishKey = item.foodName.toLowerCase().trim();
      if (!branchEntry.dishes.has(dishKey)) {
        branchEntry.dishes.set(dishKey, {
          foodName: item.foodName,
          totalQuantity: 0,
          dates: new Set(),
          lastDate: datePart,
          orderCount: 0,
        });
      }
      const dishEntry = branchEntry.dishes.get(dishKey)!;
      dishEntry.totalQuantity += item.quantity;
      dishEntry.orderCount += 1;
      dishEntry.dates.add(datePart);
      if (datePart > dishEntry.lastDate) {
        dishEntry.lastDate = datePart;
      }
    }
  }

  return Array.from(branchMap.values())
    .map((b) => ({
      groupTitle: b.groupTitle,
      dishes: Array.from(b.dishes.values())
        .map((d) => ({
          foodName: d.foodName,
          totalQuantity: d.totalQuantity,
          dates: Array.from(d.dates).sort(),
          lastDate: d.lastDate,
          orderCount: d.orderCount,
        }))
        .sort((a, b2) => b2.dates.length - a.dates.length || b2.totalQuantity - a.totalQuantity),
    }))
    .sort((a, b) => a.groupTitle.localeCompare(b.groupTitle));
}

export interface ProcessGroupOrderOptions {
  telegramMessageKey?: string;
  preserveOrderId?: string;
  preserveOrderNumber?: string;
  preserveCreatedAt?: string;
  editCount?: number;
  clientUsername?: string;
  preservePaymentStatus?: OrderPaymentStatus;
  preservePaidAmount?: number;
}

export interface PeresipkaAlertEvent {
  foodName: string;
  count: number;
  direction: 'set_to_bitali' | 'bitali_to_set';
}

export interface ShortageAlertEvent {
  foodName: string;
  missing: number;
  container: 'set' | 'single';
  isBitaliOnly: boolean;
}

/**
 * Reverse an existing GroupOrder's impact on FoodCalculatorItem counters (used on edited_message & cancellation)
 */
export function reverseGroupOrderFromFoods(
  order: GroupOrder,
  foods: FoodCalculatorItem[]
): void {
  const channel = order.channel || (order.branch === 'ishonch' ? 'ishonch' : 'chaka_savdo');
  for (const item of order.items) {
    const food = foods.find((f) => f.id === item.foodId);
    if (!food) continue;

    if (channel === 'mahalla') {
      food.mahalla_given_count = Math.max(0, (food.mahalla_given_count || 0) - item.quantity);
    } else if (channel === 'lavka') {
      food.lavka_given_count = Math.max(0, (food.lavka_given_count || 0) - item.quantity);
    } else if (item.containerType === 'set') {
      food.set_sold_count = Math.max(0, (food.set_sold_count || 0) - item.quantity);
    } else {
      food.single_sold_count = Math.max(0, (food.single_sold_count || 0) - item.quantity);
    }

    if (item.peresipkaApplied && item.peresipkaApplied > 0) {
      food.replate_needed = Math.max(0, (food.replate_needed || 0) - item.peresipkaApplied);
    }
    if (item.peresipkaToSetApplied && item.peresipkaToSetApplied > 0) {
      food.replate_to_set = Math.max(0, (food.replate_to_set || 0) - item.peresipkaToSetApplied);
    }
  }
}

export interface UnrecognizedDishQuery {
  nameQuery: string;
  quantity: number;
}

function escapeTelegramHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Build a lighthearted Uzbek reply tagging the branch admin when a group order contains
 * completely unintelligible / unrecognizable dish names.
 */
export function buildFunnyUnknownDishReply(
  branch: 'osiyo' | 'ishonch',
  unrecognizedDishes: UnrecognizedDishQuery[],
  orderNumber?: string
): string {
  const adminMention = branch === 'ishonch' ? '@IshonchlitaomAdmin' : '@OsiyoCateringAdmin';
  const dishLines = unrecognizedDishes
    .map((d) => `• <b>"${escapeTelegramHtml(d.nameQuery)}"</b> (${d.quantity} ta)`)
    .join('\n');
  const orderLabel = orderNumber ? `<b>${escapeTelegramHtml(orderNumber)}</b>` : 'Ushbu zakaz';

  return (
    `🕵️‍♂️ ${adminMention}, oshxonada topishmoq chiqib qoldi! 😅\n\n` +
    `${orderLabel} ichida tushunarsiz taom yozilgan:\n` +
    `${dishLines}\n\n` +
    `Bu qanaqa ovqat yozilgan o‘zi? Bot ham folbin emas — hech qaysi menyudan topolmadim 🤓\n` +
    `Iltimos, shu zakazni to‘g‘irlab (<b>Edit</b> qilib) qo‘ying, darrov hisoblab qo‘yaman! 🍽️`
  );
}

/**
 * Process a group order message, auto-deduct stock and trigger bidirectional auto-peresipka + shortage detection
 */
export function processGroupOrderMessage(
  rawText: string,
  foods: FoodCalculatorItem[],
  defaultBranch: 'osiyo' | 'ishonch' = 'osiyo',
  lockBranch: boolean = false,
  options: ProcessGroupOrderOptions = {}
): {
  success: boolean;
  order: GroupOrder | null;
  summaryMessage: string;
  peresipkaAlerts?: PeresipkaAlertEvent[];
  shortageAlerts?: ShortageAlertEvent[];
  errorCode?: 'NOT_ZAKAZ' | 'NO_DISHES' | 'UNRECOGNIZED_DISH';
  unrecognizedDishes?: UnrecognizedDishQuery[];
  parsedBranch?: 'osiyo' | 'ishonch';
  parsedOrderNumber?: string;
  error?: string;
} {
  if (!startsWithZakazPrefix(rawText)) {
    return {
      success: false,
      order: null,
      summaryMessage: '',
      errorCode: 'NOT_ZAKAZ',
      error: 'Buyurtma "Zakaz" so‘zi bilan boshlanishi shart (bu xabar buyurtma emas).',
    };
  }

  const parsed = parseRawGroupOrderMessage(rawText, defaultBranch, lockBranch);

  if (parsed.rawDishes.length === 0) {
    return {
      success: false,
      order: null,
      summaryMessage: '',
      errorCode: 'NO_DISHES',
      parsedBranch: parsed.branch,
      parsedOrderNumber: parsed.orderNumber,
      error: 'Matnda taomlar va porsiyalar soni aniqlanmadi.',
    };
  }

  // 1. Resolve all raw dish lines & consolidate repeated dishes BEFORE mutating any stock.
  // Never invent phantom foods for unintelligible dish names!
  const consolidatedMap = new Map<
    string,
    { food: FoodCalculatorItem; quantity: number; containerType: 'set' | 'single' }
  >();
  const pendingNewCanonicalFoods: FoodCalculatorItem[] = [];
  const unrecognizedDishes: UnrecognizedDishQuery[] = [];

  for (const rawDish of parsed.rawDishes) {
    let food = matchFoodItem(rawDish.nameQuery, foods);
    const quantity = rawDish.quantity;

    if (!food) {
      let canonicalId = resolveCanonicalFoodId(rawDish.nameQuery);
      if (!canonicalId) {
        const fuzzy = fuzzyResolveFood(rawDish.nameQuery, foods);
        if (fuzzy) {
          food = fuzzy.food;
          canonicalId = fuzzy.canonicalId;
        }
      }

      if (!food && canonicalId) {
        food =
          foods.find((f) => f.id === canonicalId) ||
          pendingNewCanonicalFoods.find((f) => f.id === canonicalId) ||
          null;
      }

      if (!food) {
        if (!canonicalId) {
          unrecognizedDishes.push({ nameQuery: rawDish.nameQuery, quantity });
          continue;
        }
        const meta = CANONICAL_FOOD_META[canonicalId];
        const normName = meta?.name || normalizeFoodName(rawDish.nameQuery);
        const isBitaliOnly = meta ? meta.bitaliOnly : parsed.requestedContainer !== 'set';
        const newFood: FoodCalculatorItem = {
          id: canonicalId,
          food_name: normName,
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
          replate_to_set: 0,
          unit_price_set: 55000,
          unit_price_single: 45000,
          is_bitali_only: isBitaliOnly,
        };
        pendingNewCanonicalFoods.push(newFood);
        food = newFood;
      }
    }

    const desiredContainer = rawDish.containerOverride || parsed.requestedContainer;
    const isSetOrder =
      parsed.branch === 'osiyo' &&
      parsed.channel === 'chaka_savdo' &&
      desiredContainer === 'set' &&
      !food.is_bitali_only;
    const containerType: 'set' | 'single' = isSetOrder ? 'set' : 'single';
    const mapKey = `${food.id}:${containerType}`;

    const existing = consolidatedMap.get(mapKey);
    if (existing) {
      existing.quantity += quantity;
    } else {
      consolidatedMap.set(mapKey, { food, quantity, containerType });
    }
  }

  // Abort cleanly BEFORE mutating `foods` if any dish name is completely unrecognizable
  if (unrecognizedDishes.length > 0) {
    return {
      success: false,
      order: null,
      summaryMessage: '',
      errorCode: 'UNRECOGNIZED_DISH',
      unrecognizedDishes,
      parsedBranch: parsed.branch,
      parsedOrderNumber: parsed.orderNumber,
      error: `Tushunarsiz taom nomi: ${unrecognizedDishes.map((d) => `${d.nameQuery} (${d.quantity})`).join(', ')}`,
    };
  }

  for (const nf of pendingNewCanonicalFoods) {
    foods.push(nf);
  }

  // 2. Apply consolidated quantities to FoodCalculatorItem stock
  const orderItems: GroupOrderItem[] = [];
  const peresipkaAlerts: PeresipkaAlertEvent[] = [];
  const shortageAlerts: ShortageAlertEvent[] = [];

  for (const { food, quantity, containerType } of consolidatedMap.values()) {
    let peresipkaSetToBitali = 0;
    let peresipkaBitaliToSet = 0;
    const hasMenuPlanned = calculateTotalCooked(food) > 0;

    if (containerType === 'set') {
      const setBalBefore = calculateSetRemainingBalance(food);
      if (setBalBefore < quantity && !food.is_bitali_only && food.set_planned_count > 0) {
        const deficit = quantity - Math.max(0, setBalBefore);
        const bitaliBal = calculateBitaliRemainingBalance(food);
        if (bitaliBal > 0 && deficit > 0) {
          const toConvert = Math.min(bitaliBal, deficit);
          const conv = executePeresipkaToSet(food, toConvert);
          if (conv.success && conv.converted > 0) {
            peresipkaBitaliToSet = conv.converted;
            peresipkaAlerts.push({
              foodName: food.food_name,
              count: conv.converted,
              direction: 'bitali_to_set',
            });
          }
        }
      }

      food.set_sold_count = (food.set_sold_count || 0) + quantity;
      if (hasMenuPlanned) {
        const setBalAfter = calculateSetRemainingBalance(food);
        if (setBalAfter < 0) {
          shortageAlerts.push({
            foodName: food.food_name,
            missing: Math.abs(setBalAfter),
            container: 'set',
            isBitaliOnly: Boolean(food.is_bitali_only),
          });
        }
      }
    } else {
      // Check available Bitali balance; Set -> Bittali auto-peresipka applies for BOTH Osiyo & IshonchliTaom
      // whenever the dish exists in Setli (!food.is_bitali_only && food.set_planned_count > 0).
      const bitaliBalBefore = calculateBitaliRemainingBalance(food);
      if (bitaliBalBefore < quantity && !food.is_bitali_only && food.set_planned_count > 0) {
        const deficit = quantity - Math.max(0, bitaliBalBefore);
        const setBal = calculateSetRemainingBalance(food);
        if (setBal > 0 && deficit > 0) {
          const toConvert = Math.min(setBal, deficit);
          const conv = executePeresipka(food, toConvert);
          if (conv.success && conv.converted > 0) {
            peresipkaSetToBitali = conv.converted;
            peresipkaAlerts.push({
              foodName: food.food_name,
              count: conv.converted,
              direction: 'set_to_bitali',
            });
          }
        }
      }

      if (parsed.channel === 'mahalla') {
        food.mahalla_given_count = (food.mahalla_given_count || 0) + quantity;
      } else if (parsed.channel === 'lavka') {
        food.lavka_given_count = (food.lavka_given_count || 0) + quantity;
      } else {
        food.single_sold_count = (food.single_sold_count || 0) + quantity;
      }

      if (hasMenuPlanned) {
        const bitaliBalAfter = calculateBitaliRemainingBalance(food);
        if (bitaliBalAfter < 0) {
          shortageAlerts.push({
            foodName: food.food_name,
            missing: Math.abs(bitaliBalAfter),
            container: 'single',
            isBitaliOnly: Boolean(food.is_bitali_only),
          });
        }
      }
    }

    const unitPrice =
      containerType === 'set'
        ? food.unit_price_set || 55000
        : food.unit_price_single || 45000;
    const totalPrice = unitPrice * quantity;

    orderItems.push({
      foodId: food.id,
      foodName: food.food_name,
      quantity,
      unitPrice,
      totalPrice,
      containerType,
      peresipkaApplied: peresipkaSetToBitali > 0 ? peresipkaSetToBitali : undefined,
      peresipkaToSetApplied: peresipkaBitaliToSet > 0 ? peresipkaBitaliToSet : undefined,
    });
  }

  if (orderItems.length === 0) {
    return {
      success: false,
      order: null,
      summaryMessage: '',
      error: 'Birorta ham taom qabul qilib bo‘lmadi.',
    };
  }

  const totalQuantity = orderItems.reduce((s, it) => s + it.quantity, 0);
  const totalAmount = orderItems.reduce((s, it) => s + it.totalPrice, 0);
  const nowIso = new Date().toISOString();
  const fallbackUsername = options.clientUsername ? options.clientUsername.replace(/^@/, '').trim() : '';
  const resolvedUsername = parsed.clientUsername || fallbackUsername || undefined;

  const order: GroupOrder = {
    id: options.preserveOrderId || `gord_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    orderNumber: options.preserveOrderNumber || parsed.orderNumber,
    branch: parsed.branch,
    channel: parsed.channel,
    groupTitle: parsed.groupTitle,
    telegramMessageKey: options.telegramMessageKey,
    editCount: options.editCount,
    updatedAt: options.editCount ? nowIso : undefined,
    clientUsername: resolvedUsername,
    paymentStatus: options.preservePaymentStatus || 'pending',
    paidAmount: options.preservePaidAmount,
    clientPhone: parsed.phone || 'Kiritilmagan',
    targetTime: parsed.targetTime,
    notes: parsed.notes,
    items: orderItems,
    totalQuantity,
    totalAmount,
    status: 'new',
    rawText,
    createdAt: options.preserveCreatedAt || nowIso,
  };

  const channelBadge =
    parsed.channel === 'mahalla'
      ? '🏘️ Mahalla Catering (Bittali)'
      : parsed.channel === 'lavka'
      ? `🏪 Lavka: ${parsed.groupTitle || 'Guruh'} (Bittali)`
      : parsed.channel === 'ishonch'
      ? '🏬 Ishonchli Taom Filiali (Bittali)'
      : '🛍️ Osiyo Catering (Chaka Savdo)';

  const dishLines = orderItems
    .map(
      (it) =>
        `• <b>${it.foodName}</b>: <b>${it.quantity} ta</b> [${it.containerType === 'set' ? '🍱 Setli (5 tali)' : '📦 Bittali'}] (${it.totalPrice.toLocaleString('uz-UZ')} so‘m)`
    )
    .join('\n');

  const stockLines = orderItems
    .map((it) => {
      const f = foods.find((x) => x.id === it.foodId);
      const bBal = f ? calculateBitaliRemainingBalance(f) : 0;
      const sBal = f ? calculateSetRemainingBalance(f) : 0;
      const showSet = parsed.branch === 'osiyo' && !f?.is_bitali_only;
      return `• ${it.foodName}: Qoldi: <b>${bBal} Bittali</b>${showSet ? ` | <b>${sBal} Setli</b>` : ''}`;
    })
    .join('\n');

  let summaryMessage =
    `✅ <b>${order.orderNumber} ${options.editCount ? `(Tahrirlandi #${options.editCount})` : 'qabul qilindi va hisoblandi!'}</b>\n` +
    `📍 <b>Yo‘nalish:</b> ${channelBadge}\n\n` +
    `🍲 <b>Buyurtma tarkibi:</b>\n${dishLines}\n\n`;

  if (order.notes) {
    summaryMessage += `🍞 <b>Qo‘shimchalar & Izoh:</b> ${order.notes}\n`;
  }
  if (order.clientPhone && order.clientPhone !== 'Kiritilmagan') {
    summaryMessage += `📞 <b>Telefon:</b> ${order.clientPhone}\n`;
  }
  summaryMessage += `⏰ <b>Vaqt:</b> ${order.targetTime}\n`;
  summaryMessage += `💰 <b>Jami summa:</b> <b>${totalAmount.toLocaleString('uz-UZ')} so‘m</b>\n\n`;

  if (peresipkaAlerts.length > 0) {
    const pLines = peresipkaAlerts
      .map((p) =>
        p.direction === 'set_to_bitali'
          ? `🔄 <i>${p.foodName}: Bittali yetmagani sababli ${p.count} ta Set ➔ Bittaliga peresipka qilindi!</i>`
          : `🔄 <i>${p.foodName}: Setli yetmagani sababli ${p.count} ta Bittali ➔ Setliga peresipka qilindi!</i>`
      )
      .join('\n');
    summaryMessage += `${pLines}\n\n`;
  }

  if (shortageAlerts.length > 0) {
    const sLines = shortageAlerts
      .map((s) =>
        s.isBitaliOnly
          ? `⚠️ <b>YETMAYAPTI:</b> <b>${s.foodName}</b> (Faqat Bittali) — <b>${s.missing} ta</b> yetmayapti!`
          : `⚠️ <b>YETMAYAPTI:</b> <b>${s.foodName}</b> (${s.container === 'set' ? 'Setli ham, Bittali ham tugadi' : 'Bittali ham, Setli ham tugadi'}) — <b>${s.missing} ta</b> yetmayapti!`
      )
      .join('\n');
    summaryMessage += `${sLines}\n\n`;
  }

  summaryMessage += `📊 <b>Joriy Oshxona Balansi:</b>\n${stockLines}\n\n`;
  summaryMessage += `📱 <i>Food Calculator'da qoldiqlar avtomatik yangilandi.</i>`;

  return {
    success: true,
    order,
    summaryMessage,
    peresipkaAlerts,
    shortageAlerts,
  };
}

/**
 * Kollektiv menyusi keyinroq kiritilganda ham bugungi faol guruh buyurtmalari
 * menyudagi taomlardan yo'qolib ketmasligi uchun ularni qayta hisoblab ayirib beradi.
 */
export function reconcileOrdersOntoFoods(
  foods: FoodCalculatorItem[],
  orders: GroupOrder[]
): FoodCalculatorItem[] {
  const updated = foods.map((f) => ({ ...f }));
  // Chronological replay so earlier orders claim original containers and later ones trigger peresipka accurately
  const chronologicalOrders = [...orders].sort((a, b) =>
    (a.createdAt || '').localeCompare(b.createdAt || '')
  );

  for (const order of chronologicalOrders) {
    if (order.status === 'cancelled') continue;
    const branch = order.branch || 'osiyo';
    const channel = order.channel || (branch === 'ishonch' ? 'ishonch' : 'chaka_savdo');
    const parsedReconcile = order.rawText ? parseRawGroupOrderMessage(order.rawText, branch, true) : null;

    for (const item of order.items || []) {
      let food =
        updated.find((f) => f.id === item.foodId) ||
        matchFoodItem(item.foodName, updated);
      if (!food) {
        const canonicalId = resolveCanonicalFoodId(item.foodName);
        if (canonicalId) {
          food = updated.find((f) => f.id === canonicalId) || null;
        }
        if (!food) {
          // Never invent or revive uncanonical phantom foods during reconciliation
          if (!canonicalId) {
            continue;
          }
          const meta = CANONICAL_FOOD_META[canonicalId];
          food = {
            id: item.foodId || canonicalId,
            food_name: meta?.name || normalizeFoodName(item.foodName),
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
            replate_to_set: 0,
            unit_price_set: 55000,
            unit_price_single: 45000,
            is_bitali_only: meta ? meta.bitaliOnly : item.containerType !== 'set',
          };
          updated.push(food);
        }
      }

      // Resolve true containerType dynamically against today's Kollektiv menu `is_bitali_only` and any inline override
      let effectiveContainer: 'set' | 'single' = 'single';
      if (branch === 'osiyo' && channel === 'chaka_savdo' && !food.is_bitali_only && food.set_planned_count > 0) {
        if (order.isManuallyEdited) {
          effectiveContainer = item.containerType === 'set' ? 'set' : 'single';
        } else {
          const matchedRaw = parsedReconcile?.rawDishes.find((rd) => {
            const matchedFood = matchFoodItem(rd.nameQuery, updated);
            return matchedFood?.id === food!.id;
          });
          const desired = matchedRaw?.containerOverride || parsedReconcile?.requestedContainer || 'set';
          effectiveContainer = desired === 'single' ? 'single' : 'set';
        }
      }
      item.containerType = effectiveContainer;
      item.peresipkaApplied = undefined;
      item.peresipkaToSetApplied = undefined;

      if (effectiveContainer === 'set') {
        const setBal = calculateSetRemainingBalance(food);
        if (setBal < item.quantity && !food.is_bitali_only && food.set_planned_count > 0) {
          const deficit = item.quantity - Math.max(0, setBal);
          const bitaliBal = calculateBitaliRemainingBalance(food);
          if (bitaliBal > 0 && deficit > 0) {
            const toConvert = Math.min(bitaliBal, deficit);
            const conv = executePeresipkaToSet(food, toConvert);
            if (conv.success && conv.converted > 0) {
              item.peresipkaToSetApplied = conv.converted;
            }
          }
        }
        food.set_sold_count = (food.set_sold_count || 0) + item.quantity;
      } else {
        const bitaliBal = calculateBitaliRemainingBalance(food);
        if (bitaliBal < item.quantity && !food.is_bitali_only && food.set_planned_count > 0) {
          const deficit = item.quantity - Math.max(0, bitaliBal);
          const setBal = calculateSetRemainingBalance(food);
          if (setBal > 0 && deficit > 0) {
            const toConvert = Math.min(setBal, deficit);
            const conv = executePeresipka(food, toConvert);
            if (conv.success && conv.converted > 0) {
              item.peresipkaApplied = conv.converted;
            }
          }
        }
        if (channel === 'mahalla') {
          food.mahalla_given_count = (food.mahalla_given_count || 0) + item.quantity;
        } else if (channel === 'lavka') {
          food.lavka_given_count = (food.lavka_given_count || 0) + item.quantity;
        } else {
          food.single_sold_count = (food.single_sold_count || 0) + item.quantity;
        }
      }
    }
  }
  return updated;
}
