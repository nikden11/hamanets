// Імпорт з monobank (експеримент #16, 2026-12-07). Чисті функції без DOM і мережі — тестуються на фікстурі.
// API: https://api.monobank.ua/docs/ — GET /personal/client-info, GET /personal/statement/{account}/{from}/{to} (unix-сек.),
// заголовок X-Token. Обмеження: 1 запит / 60 с на метод, період виписки ≤ 31 доба + 1 год, до 500 операцій у відповіді.
import { suggestCategory } from './calc.js';

export const MONO_API = 'https://api.monobank.ua';
export const MONO_GAP_MS = 61000; // між запитами виписки
export const MONO_CUR = { 980: 'UAH', 840: 'USD', 978: 'EUR', 985: 'PLN', 826: 'GBP' };

// MCC → ключ іконки категорії Гаманця (не назва). Легко доповнювати.
export const MCC_ICON = {};
const put = (key, codes) => { for (const c of codes) MCC_ICON[c] = key; };
put('groceries', [5411, 5422, 5441, 5451, 5462, 5499]);
put('cafe', [5812, 5813, 5814]);
put('transport', [4111, 4112, 4131]);
put('taxi', [4121]);
put('car', [5541, 5542, 5983]);
put('parking', [7523]);
put('health', [5912, 8011, 8021, 8062, 8099]);
put('phone', [4814, 4899]);
put('clothes', [5611, 5621, 5651, 5661, 5691, 5699]);
put('leisure', [7832, 7922, 7991, 7994]);
put('pets', [5995]);
put('gifts', [5992, 5947]);
put('beauty', [7230, 7298]);
put('utilities', [4900]);
const FALLBACK = { parking: 'car' }; // якщо немає категорії «Парковка» — у «Авто»

// Перекази між своїми картками й поповнення — не витрати/доходи; за замовчуванням не додаємо.
export const TRANSFER_MCC = new Set([4829, 6012, 6538, 6540]);
const TRANSFER_RE = /з (чорної|білої)( картки)?|на (чорну|білу)( картку)?|поповнення|переказ між власними|між своїми|переказ на свою/i;
export const isTransferLike = (it) => TRANSFER_MCC.has(it.mcc) || TRANSFER_MCC.has(it.originalMcc) || TRANSFER_RE.test(it.description ?? '');

const DAY = 86400;
// Період [from, to] (unix-сек.) → шматки ≤ 31 доби.
export function monoRanges(from, to) {
  const out = [];
  for (let a = from; a < to; a += 31 * DAY) out.push([a, Math.min(to, a + 31 * DAY)]);
  return out;
}

const pad = (n) => String(n).padStart(2, '0');
export function localDate(sec) {
  const d = new Date(sec * 1000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Операція monobank → кандидат на операцію Гаманця.
// keyOf(category) — ключ іконки категорії (у застосунку це catKey). Повертає { tx, transfer, needsCat, skip? }.
export function monoToTx(item, { accountId, currency, cats, txs, keyOf = (c) => c.icon }) {
  const cur = MONO_CUR[item.currencyCode];
  if (!cur) return { skip: `невідома валюта ${item.currencyCode}` };
  if (!item.amount) return { skip: 'нульова сума' };
  const type = item.amount < 0 ? 'expense' : 'income';
  const description = String(item.description ?? '').trim();
  const note = [description, item.comment].filter(Boolean).join(' · ').slice(0, 200);
  const ofType = cats.filter((c) => c.type === type && !c.archived);
  // (1) те, що вже обирали для цього магазину; (2) MCC; (3) без категорії
  let categoryId = suggestCategory(txs, { note: description, type });
  if (!ofType.some((c) => c.id === categoryId)) categoryId = null;
  if (!categoryId && type === 'expense') {
    const key = MCC_ICON[item.mcc] ?? MCC_ICON[item.originalMcc];
    const find = (k) => k && ofType.find((c) => keyOf(c) === k);
    categoryId = (find(key) ?? find(FALLBACK[key]))?.id ?? null;
  }
  return {
    tx: {
      type, amount: Math.abs(item.amount), accountId, categoryId, date: localDate(item.time), note,
      bankId: `mono:${item.id}`, createdAt: item.time * 1000,
    },
    transfer: isTransferLike(item),
    needsCat: !categoryId,
    curMismatch: currency && cur !== currency ? cur : null,
  };
}

// Розкласти кандидатів: уже імпортовані (той самий bankId), схожі на внесені вручну (без bankId, той самий тип і сума,
// дата ±1 день; кожну ручну — лише з одним), решта — нові.
export function monoMatch(cands, txs) {
  const have = new Set(txs.map((t) => t.bankId).filter(Boolean));
  const manual = txs.filter((t) => !t.bankId && t.type !== 'transfer');
  const used = new Set();
  const dayDiff = (a, b) => Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 864e5;
  const fresh = [], existing = [], similar = [];
  for (const c of cands) {
    if (have.has(c.tx.bankId)) { existing.push(c); continue; }
    const m = manual.find((t) => !used.has(t.id) && t.type === c.tx.type && t.amount === c.tx.amount && dayDiff(t.date, c.tx.date) <= 1);
    if (m) { used.add(m.id); similar.push({ ...c, txId: m.id }); } else fresh.push(c);
  }
  return { fresh, existing, similar };
}
