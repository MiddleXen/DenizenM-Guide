/**
 * Converts text typed with the Russian (ЙЦУКЕН) keyboard layout into the equivalent Latin QWERTY keys.
 * Used as a smart search fallback when a Cyrillic query yields zero direct hits (so Russian guides still
 * match natively while layout-slip queries like "адфпы" -> "flags" also find English guides).
 */
const LOWER: Record<string, string> = {
  'й': 'q', 'ц': 'w', 'у': 'e', 'к': 'r', 'е': 't', 'н': 'y', 'г': 'u', 'ш': 'i', 'щ': 'o', 'з': 'p', 'х': '[', 'ъ': ']',
  'ф': 'a', 'ы': 's', 'в': 'd', 'а': 'f', 'п': 'g', 'р': 'h', 'о': 'j', 'л': 'k', 'д': 'l', 'ж': ';', 'э': "'",
  'я': 'z', 'ч': 'x', 'с': 'c', 'м': 'v', 'и': 'b', 'т': 'n', 'ь': 'm', 'б': ',', 'ю': '.', 'ё': '`',
};

const UPPER: Record<string, string> = {
  'Х': '{', 'Ъ': '}', 'Ж': ':', 'Э': '"', 'Б': '<', 'Ю': '>', 'Ё': '~',
};

const CYRILLIC = /[Ѐ-ӿ]/;

const LATIN = /[A-Za-z]/;

const LATIN_TO_CYRILLIC_LOWER: Record<string, string> = {};
for (const [cyr, lat] of Object.entries(LOWER)) {
  LATIN_TO_CYRILLIC_LOWER[lat] = cyr;
}
const LATIN_TO_CYRILLIC_UPPER: Record<string, string> = {};
for (const [cyr, lat] of Object.entries(UPPER)) {
  LATIN_TO_CYRILLIC_UPPER[lat] = cyr;
}

export function hasCyrillic(text: string): boolean {
  return CYRILLIC.test(text);
}

export function hasLatin(text: string): boolean {
  return LATIN.test(text);
}

export function fixKeyboardLayout(text: string): string {
  if (!text || !CYRILLIC.test(text)) return text;
  let out = '';
  for (const ch of text) {
    const lower = LOWER[ch];
    if (lower !== undefined) {
      out += lower;
      continue;
    }
    const upper = UPPER[ch];
    if (upper !== undefined) {
      out += upper;
      continue;
    }
    const fromLower = LOWER[ch.toLowerCase()];
    out += fromLower !== undefined ? fromLower.toUpperCase() : ch;
  }
  return out;
}

/**
 * Converts text typed with the English (QWERTY) keyboard layout into the equivalent Russian (ЙЦУКЕН) keys.
 * Used as a fallback when an ASCII query yields zero hits (e.g. `,jccs` -> `боссы`).
 */
export function fixLatinToCyrillic(text: string): string {
  if (!text || !LATIN.test(text)) return text;
  let out = '';
  for (const ch of text) {
    const lower = LATIN_TO_CYRILLIC_LOWER[ch];
    if (lower !== undefined) {
      out += lower;
      continue;
    }
    const upper = LATIN_TO_CYRILLIC_UPPER[ch];
    if (upper !== undefined) {
      out += upper;
      continue;
    }
    const fromLower = LATIN_TO_CYRILLIC_LOWER[ch.toLowerCase()];
    out += fromLower !== undefined ? fromLower.toUpperCase() : ch;
  }
  return out;
}
