import { EN } from "./en-dict";
import { EN_SOCIAL } from "./en-social";
import { EN_TEMPLATES } from "./en-templates";
import { englishName, onNamesChange } from "./names";
import { getLanguage, type Language } from "./prefs";

const ARABIC = /[\u0600-\u06FF]/;
/** Arabic letters only (punctuation and digits are converted separately). */
export const ARABIC_LETTER = /[\u0621-\u064A]/;

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

// Whitespace-insensitive dictionary so multi-line JSX text still matches.
const DICT = new Map<string, string>();
for (const [k, v] of Object.entries(EN)) DICT.set(norm(k), v);
// Feature dictionaries never override an existing entry.
for (const [k, v] of Object.entries(EN_SOCIAL)) if (!DICT.has(norm(k))) DICT.set(norm(k), v);

export { registerNames } from "./names";

type Pattern = { re: RegExp; en: string; weight: number };
const PATTERNS: Pattern[] = Object.entries(EN_TEMPLATES)
  .map(([ar, en]) => {
    const parts = norm(ar).split(/\{(\d+)\}/);
    let src = "^";
    const order: number[] = [];
    parts.forEach((p, i) => {
      if (i % 2) {
        order.push(Number(p));
        src += "(.+?)";
      } else {
        src += p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s*");
      }
    });
    src += "$";
    const en2 = en.replace(/\{(\d+)\}/g, (_, n) => `{${order.indexOf(Number(n))}}`);
    return { re: new RegExp(src, "s"), en: en2, weight: parts.filter((_, i) => i % 2 === 0).join("").length };
  })
  .sort((a, b) => b.weight - a.weight);

const lookup = (s: string) => {
  const k = norm(s);
  return DICT.get(k) ?? englishName(k);
};

// Runs of Arabic words separated by spaces; numbers, Latin text and symbols break a run.
const ARABIC_RUN = /[\u0621-\u064A\u064B-\u065F\u0670\u0640]+(?:[ \u00A0]+[\u0621-\u064A\u064B-\u065F\u0670\u0640]+)*/g;

/** Converts Arabic digits, currency and punctuation to their English forms. */
function latinise(s: string) {
  return s
    .replace(/ج\.م/g, "EGP")
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",")
    .replace(/،/g, ",")
    .replace(/؛/g, ";")
    .replace(/؟/g, "?")
    .replace(/[«»]/g, '"')
    .replace(/\u061C|\u200F/g, "");
}

function translateRuns(s: string): string {
  return s.replace(ARABIC_RUN, (run: string): string => {
    const hit = lookup(run);
    if (hit) return hit;
    // Try the longest known prefix, then translate the remainder.
    const words = run.split(/[ \u00A0]+/);
    for (let n = words.length - 1; n > 0; n--) {
      const head = lookup(words.slice(0, n).join(" "));
      if (head) return `${head} ${translateRuns(words.slice(n).join(" "))}`;
    }
    return run;
  });
}

const cache = new Map<string, string>();
onNamesChange(() => cache.clear());

function translate(s: string): string {
  const exact = lookup(s);
  if (exact) return s.replace(s.trim(), exact);
  const k = norm(s);
  for (const p of PATTERNS) {
    const m = p.re.exec(k);
    if (m) return p.en.replace(/\{(\d+)\}/g, (_, i) => translate(m[Number(i) + 1] ?? ""));
  }
  return latinise(translateRuns(latinise(s.replace(/ج\.م/g, "EGP"))));
}

/** Translates one Arabic UI string to English when the app language is English. */
export function tr(s: string, lang: Language = getLanguage()): string {
  if (lang !== "en" || typeof s !== "string" || !ARABIC.test(s)) return s;
  const hit = cache.get(s);
  if (hit !== undefined) return hit;
  const out = translate(s);
  if (cache.size > 3000) cache.clear();
  cache.set(s, out);
  return out;
}

/** Translates the visible text of an HTML document (used for the PDF receipt). */
export function trHtml(html: string, lang: Language = getLanguage()): string {
  if (lang !== "en") return html;
  return html
    .replace('dir="rtl" lang="ar"', 'dir="ltr" lang="en"')
    .replace(/>([^<>]+)</g, (_, text: string) => `>${tr(text, lang)}<`);
}
