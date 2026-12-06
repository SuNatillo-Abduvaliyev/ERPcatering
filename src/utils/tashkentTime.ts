/**
 * Asia/Tashkent (UTC+5, doimiy offset — DST yo'q) vaqt zonasi yordamchilari.
 * Server va Brauzer muhitida har doim O'zbekiston sanasi va vaqtini beradi.
 */

const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

export function toTashkentShiftedDate(date: Date = new Date()): Date {
  return new Date(date.getTime() + TASHKENT_OFFSET_MS);
}

/**
 * O'zbekiston sanasini YYYY-MM-DD formatida qaytaradi (masalan: "2026-12-07").
 */
export function getTashkentDateKey(date: Date = new Date()): string {
  return toTashkentShiftedDate(date).toISOString().slice(0, 10);
}

/**
 * O'zbekiston sana va vaqtini "YYYY-MM-DD HH:mm" formatida qaytaradi.
 */
export function getTashkentDateTimeDisplay(date: Date = new Date()): string {
  return toTashkentShiftedDate(date).toISOString().replace('T', ' ').slice(0, 16);
}

/**
 * O'zbekiston vaqtini "HH:mm" formatida qaytaradi.
 */
export function getTashkentTimeHHMM(date: Date = new Date()): string {
  return toTashkentShiftedDate(date).toISOString().slice(11, 16);
}

/**
 * Asia/Tashkent vaqt zonasidagi sana (YYYY-MM-DD), soat va daqiqa qismlari.
 */
export function getTashkentClockParts(now: Date = new Date()): {
  dateKey: string;
  hour: number;
  minute: number;
} {
  const tDate = toTashkentShiftedDate(now);
  return {
    dateKey: tDate.toISOString().slice(0, 10),
    hour: tDate.getUTCHours(),
    minute: tDate.getUTCMinutes(),
  };
}
