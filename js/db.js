// Сховище в IndexedDB. Дані живуть лише на пристрої.
// Усі дані тримаємо в пам'яті (`state`), у базу пишемо кожну зміну.

import { uid, PALETTE, CAT_HEX, cleanCur, cleanColor, cleanIcon } from './util.js';

const DB_NAME = 'hamanets';
// VERSION 2 (v1.8.0): сховище recurring — регулярні платежі. Назад не відкочувати: стара версія коду не відкриє базу v2.
const VERSION = 2;
const STORES = ['accounts', 'categories', 'txs', 'budgets', 'meta', 'recurring'];

let db;

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      for (const s of STORES) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' });
    };
    req.onsuccess = () => { req.result.onversionchange = () => req.result.close(); resolve(req.result); }; // інша вкладка оновлює базу — не блокуємо
    req.onerror = () => reject(req.error);
  });
}

const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

function tx(stores, mode = 'readonly') {
  const t = db.transaction(stores, mode);
  const done = new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  return { t, done };
}

export const state = {
  accounts: [], categories: [], txs: [], budgets: [], recurring: [],
  settings: null, importKeys: [],
};

export const DEFAULT_SETTINGS = {
  id: 'settings',
  baseCurrency: 'UAH',
  rates: { USD: 45.5, EUR: 51.0 },
  ratesDate: null,
  autoRates: true,
  theme: 'auto',
  hideAmounts: false, // «Сховати суми» (P2-9): суми на екранах як «••• ₴»
};

// Іконки — ключі лінійних іконок дизайн-системи (див. CAT_ICONS у app.js).
const DEFAULT_EXPENSE = [
  ['Продукти', 'groceries'], ['Кафе', 'cafe'], ['Транспорт', 'transport'], ['Таксі', 'taxi'], ['Авто', 'car'], ['Дім', 'home'],
  ['Комуналка', 'utilities'], ["Зв'язок", 'phone'], ['Одяг', 'clothes'], ["Здоров'я", 'health'], ['Розваги', 'leisure'], ['Спорт', 'sport'],
  ['Подарунки', 'gifts'], ['Тварини', 'pets'],
];
const DEFAULT_INCOME = [['Зарплата', 'salary'], ['Депозити', 'deposits'], ['Заощадження', 'savings'], ['Інше', 'coins']];
const INCOME_COLORS = [7, 0, 9, 3];

function seed() {
  const cats = [
    ...DEFAULT_EXPENSE.map(([name, icon], i) => ({ id: uid(), name, icon, type: 'expense', color: CAT_HEX[i % CAT_HEX.length], order: i })),
    ...DEFAULT_INCOME.map(([name, icon], i) => ({ id: uid(), name, icon, type: 'income', color: CAT_HEX[INCOME_COLORS[i]], order: i })),
  ];
  const accs = [
    { id: uid(), name: 'Готівка', icon: '👛', currency: 'UAH', initialBalance: 0, color: PALETTE[3], order: 0 },
    { id: uid(), name: 'Картка', icon: '💳', currency: 'UAH', initialBalance: 0, color: PALETTE[5], order: 1 },
  ];
  return { cats, accs };
}

export async function load() {
  db = await open();
  const { t, done } = tx(STORES);
  const all = await Promise.all(STORES.map((s) => reqP(t.objectStore(s).getAll())));
  await done;
  const [accounts, categories, txs, budgets, meta, recurring] = all;
  state.settings = { ...DEFAULT_SETTINGS, ...(meta.find((m) => m.id === 'settings') ?? {}) };
  state.importKeys = meta.find((m) => m.id === 'importKeys')?.keys ?? [];
  // monobank (експеримент #16): { id:'mono', token, cards, cardMap, lastSync } — окремий запис meta, НЕ входить у snapshot() (резервну копію)
  state.mono = meta.find((m) => m.id === 'mono') ?? null;
  if (!accounts.length && !categories.length && !txs.length) {
    const { cats, accs } = seed();
    await putMany('categories', cats);
    await putMany('accounts', accs);
    await saveSettings();
    state.categories = cats; state.accounts = accs; state.txs = []; state.budgets = []; state.recurring = recurring;
    return;
  }
  Object.assign(state, { accounts, categories, txs, budgets, recurring });
  sortAll();
}

export function sortAll() {
  state.accounts.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  state.categories.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  state.recurring.sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0));
  state.txs.sort((a, b) => (b.date.localeCompare(a.date)) || ((b.createdAt ?? 0) - (a.createdAt ?? 0)));
}

export async function putMany(store, items) {
  const { t, done } = tx([store], 'readwrite');
  const os = t.objectStore(store);
  for (const it of items) os.put(it);
  await done;
}

// Додати/оновити запис у базі і в state
export async function put(store, item) {
  await putMany(store, [item]);
  const arr = state[store];
  const i = arr.findIndex((x) => x.id === item.id);
  if (i >= 0) arr[i] = item; else arr.push(item);
  sortAll();
}

export async function remove(store, id) {
  const { t, done } = tx([store], 'readwrite');
  t.objectStore(store).delete(id);
  await done;
  state[store] = state[store].filter((x) => x.id !== id);
}

export async function removeMany(store, ids) {
  const set = new Set(ids);
  const { t, done } = tx([store], 'readwrite');
  for (const id of ids) t.objectStore(store).delete(id);
  await done;
  state[store] = state[store].filter((x) => !set.has(x.id));
}

export async function saveSettings() {
  await putMany('meta', [state.settings]);
}

export async function saveMono() {
  if (state.mono) await putMany('meta', [{ ...state.mono, id: 'mono' }]);
  else { const { t, done } = tx(['meta'], 'readwrite'); t.objectStore('meta').delete('mono'); await done; }
}

export async function saveImportKeys() {
  await putMany('meta', [{ id: 'importKeys', keys: state.importKeys }]);
}

// Перевірка й очищення записів, що прийшли ззовні (резервна копія, імпорт).
const isDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const isInt = (n) => Number.isInteger(n);
export function sanitizeData(data) {
  const str = (v, n = 200) => String(v ?? '').slice(0, n);
  const accounts = (data.accounts ?? []).filter((a) => a?.id).map((a) => ({
    ...a, id: str(a.id, 64), name: str(a.name, 60) || 'Рахунок', currency: cleanCur(a.currency), icon: cleanIcon(a.icon, '👛'),
    color: cleanColor(a.color), initialBalance: isInt(a.initialBalance) ? a.initialBalance : 0,
  }));
  const categories = (data.categories ?? []).filter((c) => c?.id && (c.type === 'expense' || c.type === 'income')).map((c) => ({
    ...c, id: str(c.id, 64), name: str(c.name, 60) || 'Категорія', icon: cleanIcon(c.icon), color: cleanColor(c.color),
  }));
  const txs = (data.txs ?? []).filter((t) => t?.id && isDate(t.date) && isInt(t.amount) && ['expense', 'income', 'transfer'].includes(t.type))
    .map((t) => {
      const o = { ...t, id: str(t.id, 64), note: str(t.note) };
      if (typeof t.bankId === 'string' && t.bankId.length <= 64) o.bankId = t.bankId; else delete o.bankId; // зв'язок з операцією банку
      if (typeof t.recurringId === 'string' && t.recurringId.length <= 64) o.recurringId = t.recurringId; else delete o.recurringId; // записано з регулярного платежу
      return o;
    });
  const budgets = (data.budgets ?? []).filter((b) => b?.id && isInt(b.amount));
  // Регулярні платежі (v1.8.0); стара копія без recurring → порожній список
  const recurring = (Array.isArray(data.recurring) ? data.recurring : []).filter((r) => r?.id && isInt(r.amount) && r.amount > 0 && ['expense', 'income'].includes(r.type)
    && ['month', 'year', 'week'].includes(r.every)).map((r) => ({
    ...r, id: str(r.id, 64), name: str(r.name, 60), note: str(r.note), currency: cleanCur(r.currency), active: r.active !== false,
    day: Math.min(r.every === 'week' ? 7 : 31, Math.max(1, isInt(r.day) ? r.day : 1)), month: r.every === 'year' ? Math.min(12, Math.max(1, isInt(r.month) ? r.month : 1)) : undefined,
    start: isDate(r.start) ? r.start : undefined, lastDate: isDate(r.lastDate) ? r.lastDate : undefined,
  }));
  const importKeys = Array.isArray(data.importKeys) ? data.importKeys.filter((k) => typeof k === 'string') : [];
  const st = data.settings ?? {};
  const rates = {};
  for (const [k, v] of Object.entries(st.rates ?? {})) if (cleanCur(k, '') && Number(v) > 0) rates[cleanCur(k)] = Number(v);
  const settings = { ...st, baseCurrency: cleanCur(st.baseCurrency), rates, theme: ['auto', 'light', 'dark'].includes(st.theme) ? st.theme : 'auto' };
  return { accounts, categories, txs, budgets, recurring, importKeys, settings };
}

// Атомарний запис у кілька сховищ: { accounts:[...], txs:[...], meta:[...] }
export async function commit(changes) {
  const stores = Object.keys(changes).filter((k) => changes[k]?.length);
  if (!stores.length) return;
  const { t, done } = tx(stores, 'readwrite');
  for (const s of stores) for (const it of changes[s]) t.objectStore(s).put(it);
  await done;
}

// Повна заміна даних (відновлення з резервної копії / очищення) — одна транзакція
export async function replaceAll(raw) {
  const data = sanitizeData(raw);
  const { t, done } = tx(STORES, 'readwrite');
  for (const s of STORES) t.objectStore(s).clear();
  for (const s of ['accounts', 'categories', 'txs', 'budgets', 'recurring']) for (const it of data[s] ?? []) t.objectStore(s).put(it);
  const settings = { ...DEFAULT_SETTINGS, ...data.settings, id: 'settings' };
  t.objectStore('meta').put(settings);
  t.objectStore('meta').put({ id: 'importKeys', keys: data.importKeys });
  await done;
  Object.assign(state, {
    accounts: data.accounts, categories: data.categories, txs: data.txs, budgets: data.budgets, recurring: data.recurring,
    settings, importKeys: data.importKeys, mono: null, // токен у резервну копію не входить — після відновлення його треба ввести знову
  });
  sortAll();
}

export async function resetToDefaults() {
  const { cats, accs } = seed();
  await replaceAll({ accounts: accs, categories: cats, txs: [], budgets: [], settings: state.settings });
}

export function snapshot() {
  return {
    app: 'Гаманець', version: 1, exportedAt: new Date().toISOString(),
    accounts: state.accounts, categories: state.categories, txs: state.txs, budgets: state.budgets, recurring: state.recurring,
    settings: state.settings, importKeys: state.importKeys,
  };
}
