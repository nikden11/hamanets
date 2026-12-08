// Гаманець — особистий облік витрат. Інтерфейс.
import { state, load, put, remove, removeMany, putMany, commit, saveSettings, saveMono, replaceAll, resetToDefaults, snapshot, sortAll } from './db.js';
import * as U from './util.js';
import { summarize, accountBalances, budgetProgress, monthlyTotals, convert, categoryOrder, ringLayout, ringOrder, monthPace, dailyCumulative, dailyAllowance, suggestCategory, budgetCrossing, restBudget, normNote, nextDue, dueRecurring, recurringTotals, guessRecurring } from './calc.js';
import { parseMonefy, buildImport } from './monefy.js';
import { MONO_API, MONO_GAP_MS, MONO_CUR, monoRanges, monoToTx, monoMatch } from './mono.js';

export const APP_VERSION = '1.8.0';

const { esc } = U;
// Усі суми на екранах ідуть сюди: при «Сховати суми» — маска «••• ₴»; { reveal: true } — лише сума, яку набираєш у редакторі, і «Зберегти».
const fmtMoney = (m, cur, o = {}) => U.fmtMoney(m, cur, { whole: true, hide: !!state.settings?.hideAmounts && !o.reveal, ...o });
const $ = (s, r = document) => r.querySelector(s);

// ---------- Іконки ----------
const ICONS = {
  chevL: '<polyline points="15 18 9 12 15 6"/>',
  chevR: '<polyline points="9 18 15 12 9 6"/>',
  chevD: '<polyline points="6 9 12 15 18 9"/>',
  chevU: '<polyline points="18 15 12 9 6 15"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  search: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M9.9 5.8A9.8 9.8 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.6 3.4M6.6 6.6C3.9 8.3 2.5 12 2.5 12S6 18.5 12 18.5c1.9 0 3.5-.6 4.9-1.5M9.9 9.9a3 3 0 0 0 4.2 4.2M3.5 3.5l17 17"/>',
  swap: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  pie: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5V12h8.5"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.01"/>',
  card: '<rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>',
  back: '<path d="M9 5.5h10a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H9L3.5 12zM11.5 9.5l5 5M16.5 9.5l-5 5"/>',
  cal: '<path d="M6 5.5h12a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2zM4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  note: '<path d="M5 19h4L19 9l-4-4L5 15zM13 7l4 4"/>',
  grid: '<path d="M5 4h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM15 4h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 14h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1zM15 14h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z"/>',
  import: '<path d="M12 4v10M8 10l4 4 4-4M5 16.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5"/>',
  wallet: '<path d="M4 7.5h14.5a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18zM4 7.5l11.5-3v3M15.5 13.5h1.5"/>',
  save: '<path d="M6 3.5h8l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5zM8 20.5v-6h8v6M8 3.5v4h5"/>',
  restore: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/>',
  table: '<path d="M5.5 4.5h13a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1zM4.5 10h15M4.5 14.5h15M10 10v9.5"/>',
  coins: '<circle cx="9" cy="9" r="5.5"/><path d="M14.4 9.9a5.5 5.5 0 1 1-4.5 4.5"/>',
  down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  up: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  arrowR: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  bars: '<path d="M5.5 20V13M10 20V5M14.5 20v-10M19 20v-5"/>',
  // заповнені варіанти для активної вкладки
  pieF: '<path d="M11 3.6A8.5 8.5 0 1 0 20.4 13H11z" fill="currentColor"/><path d="M13.5 3.6a8.5 8.5 0 0 1 6.9 6.9h-6.9z" fill="currentColor"/>',
  listF: '<path d="M9 6.5h11M9 12h11M9 17.5h11" stroke-width="2.4"/><circle cx="4.5" cy="6.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="4.5" cy="17.5" r="1.4" fill="currentColor" stroke="none"/>',
  barsF: '<rect x="4" y="12" width="3.2" height="8.5" rx="1" fill="currentColor"/><rect x="8.4" y="4" width="3.2" height="16.5" rx="1" fill="currentColor"/><rect x="12.9" y="9" width="3.2" height="11.5" rx="1" fill="currentColor"/><rect x="17.4" y="14" width="3.2" height="6.5" rx="1" fill="currentColor"/>',
  targetF: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5" fill="currentColor"/>',
  cardF: '<rect x="1.5" y="4.5" width="21" height="15" rx="2.5" fill="currentColor"/><path d="M1.5 10h21" style="stroke:var(--card)"/>',
  repeat: '<path d="M20 12a8 8 0 0 1-13.7 5.6"/><path d="M4 12a8 8 0 0 1 13.7-5.6"/><polyline points="18 2.5 18 6.5 14 6.5"/><polyline points="6 21.5 6 17.5 10 17.5"/>',
  dots: '<circle cx="5.5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18.5" cy="12" r="1"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
};
const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

// Лінійні іконки категорій з дизайн-системи «Чорнило» (24×24, штрих 1.75).
const CAT_ICONS = {
  groceries: 'M3 4h2l2.2 10.5a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.2M8.2 20a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0zM15.7 20a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0z',
  cafe: 'M4 9.5h12v4.5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v3M12 3.5v3',
  transport: 'M8 3h8a3 3 0 0 1 3 3v9a3 3 0 0 1 -3 3h-8a3 3 0 0 1 -3 -3v-9a3 3 0 0 1 3 -3zM5 11h14M8 18v2.5M16 18v2.5M7.9 14.5a0.6 0.6 0 1 0 1.2 0a0.6 0.6 0 1 0 -1.2 0zM14.9 14.5a0.6 0.6 0 1 0 1.2 0a0.6 0.6 0 1 0 -1.2 0z',
  taxi: 'M4 16v-3.5l1.8-4.6a2 2 0 0 1 1.9-1.3h8.6a2 2 0 0 1 1.9 1.3l1.8 4.6V16a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 12.5h16M7 17v2M17 17v2M10 3.5h4v3h-4z',
  car: 'M4 16v-3.5l1.8-4.6a2 2 0 0 1 1.9-1.3h8.6a2 2 0 0 1 1.9 1.3l1.8 4.6V16a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 12.5h16M7 17v2M17 17v2M6.9 14.6a0.6 0.6 0 1 0 1.2 0a0.6 0.6 0 1 0 -1.2 0zM15.9 14.6a0.6 0.6 0 1 0 1.2 0a0.6 0.6 0 1 0 -1.2 0z',
  parking: 'M7.5 3.5h9a4 4 0 0 1 4 4v9a4 4 0 0 1 -4 4h-9a4 4 0 0 1 -4 -4v-9a4 4 0 0 1 4 -4zM9.75 17V7h3.5a3 3 0 0 1 0 6h-3.5',
  home: 'M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z',
  utilities: 'M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3zM9.8 8.4A2.4 2.4 0 0 1 12 7.2c1.3 0 2.2.8 2.2 1.9 0 2-4.4 2.3-4.4 4.5 0 1 .9 1.7 2.2 1.7 1 0 1.8-.5 2.2-1.3M9 10.6h6M9 12.8h6',
  phone: 'M9.5 2.5h5a2.5 2.5 0 0 1 2.5 2.5v14a2.5 2.5 0 0 1 -2.5 2.5h-5a2.5 2.5 0 0 1 -2.5 -2.5v-14a2.5 2.5 0 0 1 2.5 -2.5zM11 18.5h2',
  clothes: 'M8.5 3.5 4 6l1.8 4.2L8 9.4v11.1h8V9.4l2.2.8L20 6l-4.5-2.5a3.5 3.5 0 0 1-7 0z',
  health: 'M7.5 3.5h9a4 4 0 0 1 4 4v9a4 4 0 0 1 -4 4h-9a4 4 0 0 1 -4 -4v-9a4 4 0 0 1 4 -4zM12 8v8M8 12h8',
  leisure: 'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0 -17 0zM10.5 9v6l5-3z',
  beauty: 'M7.5 13.5h9v7h-9zM8.75 9.75h6.5v3.75h-6.5zM9.75 9.75V6l4.5-2.75v6.5',
  sport: 'M6.5 7.5v9M17.5 7.5v9M3.5 10v4M20.5 10v4M6.5 12h11',
  gifts: 'M5 9h14a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-14a1 1 0 0 1 -1 -1v-2a1 1 0 0 1 1 -1zM5.5 13v7.5h13V13M12 9v11.5M12 9c-1.5-3-4.5-3.5-4.5-1.5S10.5 9 12 9zM12 9c1.5-3 4.5-3.5 4.5-1.5S13.5 9 12 9z',
  pets: 'M12 13c-2.5 0-5 2.6-5 4.8 0 1.6 1.4 2.2 2.6 2.2 1 0 1.6-.5 2.4-.5s1.4.5 2.4.5c1.2 0 2.6-.6 2.6-2.2 0-2.2-2.5-4.8-5-4.8zM4.1 10.8a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0zM7.7 6.6a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0zM12.7 6.6a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0zM16.5 10.8a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0z',
  salary: 'M5.5 7h13a2 2 0 0 1 2 2v8.5a2 2 0 0 1 -2 2h-13a2 2 0 0 1 -2 -2v-8.5a2 2 0 0 1 2 -2zM9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3.5 12.5h17',
  deposits: 'M3.5 9.5 12 4.5l8.5 5zM5 20h14M6.5 10.5v7M10 10.5v7M14 10.5v7M17.5 10.5v7',
  savings: 'M5.5 4.5h13a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-13a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2zM9 11.5a3 3 0 1 0 6 0a3 3 0 1 0 -6 0zM12 8.5v-1M12 15.5v-1M6.5 18.5V20M17.5 18.5V20',
  coins: 'M3.5 9a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0zM14.4 9.9a5.5 5.5 0 1 1-4.5 4.5',
  transfer: 'M4 8.5h14l-3.5-3.5M20 15.5H6l3.5 3.5',
  more: 'M5 4.5h4.5a.5.5 0 0 1 .5.5v4.5a.5.5 0 0 1 -.5.5H5a.5.5 0 0 1 -.5 -.5V5a.5.5 0 0 1 .5 -.5zM14.5 4.5H19a.5.5 0 0 1 .5.5v4.5a.5.5 0 0 1 -.5.5h-4.5a.5.5 0 0 1 -.5 -.5V5a.5.5 0 0 1 .5 -.5zM5 14h4.5a.5.5 0 0 1 .5.5V19a.5.5 0 0 1 -.5.5H5a.5.5 0 0 1 -.5 -.5v-4.5a.5.5 0 0 1 .5 -.5zM16.75 14v5.5M14 16.75h5.5',
  uncategorized: 'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0 -17 0zM7.4 12a0.6 0.6 0 1 0 1.2 0a0.6 0.6 0 1 0 -1.2 0zM11.4 12a0.6 0.6 0 1 0 1.2 0a0.6 0.6 0 1 0 -1.2 0zM15.4 12a0.6 0.6 0 1 0 1.2 0a0.6 0.6 0 1 0 -1.2 0z',
};
const PICK_ICONS = Object.keys(CAT_ICONS).filter((k) => k !== 'transfer' && k !== 'more');
// Старі категорії зберігають емодзі — показуємо замість нього відповідну лінійну іконку (дані не змінюються).
const EMOJI_KEY = {
  '🛒': 'groceries', '🍔': 'cafe', '🍽️': 'cafe', '🍽': 'cafe', '☕': 'cafe', '🍺': 'cafe', '🍷': 'cafe', '🚌': 'transport', '🚇': 'transport',
  '🚕': 'taxi', '🚗': 'car', '⛽': 'car', '🅿️': 'parking', '🅿': 'parking', '🔧': 'car', '🏠': 'home', '🛠️': 'home', '🪴': 'home', '🧹': 'home', '💡': 'utilities', '💄': 'beauty', '💅': 'beauty', '💇': 'beauty', '💇‍♀️': 'beauty',
  '🧾': 'utilities', '📱': 'phone', '🌐': 'phone', '💻': 'phone', '📺': 'phone', '👕': 'clothes', '👟': 'clothes', '💊': 'health', '🩺': 'health',
  '🦷': 'health', '🧑‍⚕️': 'health', '🎬': 'leisure', '🎮': 'leisure', '🎵': 'leisure', '🎨': 'leisure', '🎉': 'gifts', '🏋️': 'sport',
  '⚽': 'sport', '🚲': 'sport', '🎁': 'gifts', '🧸': 'gifts', '🐾': 'pets', '🐶': 'pets', '🐱': 'pets', '💼': 'salary', '🏦': 'deposits',
  '📈': 'deposits', '🐷': 'savings', '🛡️': 'savings', '💰': 'coins', '🪙': 'coins', '💸': 'coins', '💳': 'coins', '🤝': 'coins', '🔁': 'transfer',
};
const NAME_KEY = [
  [/продукт|food|grocer|супермаркет|їжа|еда/i, 'groceries'], [/кафе|ресторан|eating|cafe|restaurant|кава|coffee/i, 'cafe'],
  [/парк|parking/i, 'parking'], [/такс|taxi|uber|bolt/i, 'taxi'], [/транспорт|transport|метро|bus/i, 'transport'], [/авто|car|машин|бенз|fuel|пальне/i, 'car'],
  [/дім|дом|house|home|житл|квартир|оренд|rent/i, 'home'], [/крас|beauty|косм|салон|манік|перук|барбер/i, 'beauty'], [/комун|bills|utilit/i, 'utilities'], [/зв.?язок|связь|communic|телефон|phone|інтернет/i, 'phone'],
  [/одяг|одежд|cloth|взутт/i, 'clothes'], [/здоров|health|аптек|лік|медиц/i, 'health'], [/розваг|развлеч|entertain|кіно|cinema/i, 'leisure'],
  [/спорт|sport|gym|фітнес/i, 'sport'], [/подар|gift/i, 'gifts'], [/тварин|живот|pet/i, 'pets'], [/зарплат|salary|wage/i, 'salary'],
  [/депозит|deposit|відсот/i, 'deposits'], [/заощадж|saving|накоп/i, 'savings'], [/кешбек|cashback|бонус/i, 'coins'],
];
const NAME_FIX = [
  [/парк|parking/i, 'parking', ['car']], [/комун|utilit/i, 'utilities', ['home']],
  [/житл|жильё|жилье|квартир|оренд|rent|housing/i, 'home', ['uncategorized', '']],
  [/крас|beauty|косм|салон|манік|перук|барбер/i, 'beauty', ['uncategorized', '']],
];
function catKey(c) {
  const i = c?.icon;
  const k = CAT_ICONS[i] ? i : EMOJI_KEY[i];
  // Назва важливіша за стару автопідстановку: «Парковка» з машинкою → «P», «Комуналка» з будиночком → рахунок,
  // «Житло»/«Краса» з «•••» → будиночок/помада (дані не мігруються).
  const fix = NAME_FIX.find(([re, , from]) => from.includes(k ?? '') && re.test(c?.name ?? ''));
  if (fix) return fix[1];
  if (k) return k;
  const g = NAME_KEY.find(([re]) => re.test(c?.name ?? ''));
  return g ? g[1] : c?.type === 'income' ? 'coins' : 'uncategorized';
}
const catSvg = (k) => `<svg class="ci" viewBox="0 0 24 24" aria-hidden="true"><path d="${CAT_ICONS[k] ?? CAT_ICONS.uncategorized}"/></svg>`;
const catIco = (c) => catSvg(catKey(c));
// Індекс кольору DS (0…13): з hex дизайн-системи або зі старої палітри (за тим самим порядком).
function catColorIdx(c) {
  const col = String(c?.color ?? '').toUpperCase();
  const i = U.CAT_HEX.indexOf(col);
  if (i >= 0) return i;
  if (col === '#9A5656') return 6; // старий cat-07 «цегла» → «шавлія» (аудит 2.2)
  const j = U.PALETTE.findIndex((x) => x.toUpperCase() === col);
  return j >= 0 ? j % U.CAT_HEX.length : -1;
}
const catColor = (c) => { const i = catColorIdx(c); return i >= 0 ? `var(--cat-${String(i + 1).padStart(2, '0')})` : U.cleanColor(c?.color, 'var(--cat-09)'); };
const MARK = '<svg class="mark" viewBox="176 176 672 672" aria-hidden="true"><circle cx="512" cy="512" r="288" pathLength="100" stroke-dasharray="71 29" stroke-dashoffset="-2" style="stroke:var(--mark)"/><circle cx="512" cy="512" r="288" pathLength="100" stroke-dasharray="21 79" stroke-dashoffset="-77" style="stroke:var(--gold)"/></svg>';

// ---------- Стан інтерфейсу ----------
const ui = {
  tab: 'home',
  accountId: null,
  period: { kind: 'month', anchor: U.today(), custom: null },
  opsCat: null,
  opsType: null,
  opsSearch: '',
  budgetAnchor: U.today(),
  statsYear: new Date().getFullYear(),
  statsMode: 'month',
  statsMonth: U.today().slice(0, 7),
  catTab: 'expense',
};
try {
  const saved = JSON.parse(localStorage.getItem('hamanets-ui') || '{}');
  if (saved.periodKind && saved.periodKind !== 'custom') ui.period.kind = saved.periodKind;
} catch { /* приватний режим — працюємо без запам'ятовування */ }
const saveUi = () => { try { localStorage.setItem('hamanets-ui', JSON.stringify({ periodKind: ui.period.kind })); } catch { } };

const acc = (id) => state.accounts.find((a) => a.id === id);
const cat = (id) => state.categories.find((c) => c.id === id);
const base = () => state.settings.baseCurrency;
const rates = () => state.settings.rates;
const catsOf = (type) => state.categories.filter((c) => c.type === type && !c.archived);
const accounts = () => state.accounts.filter((a) => !a.archived);
const range = () => U.periodRange(ui.period.kind, ui.period.anchor, ui.period.custom);
// Режим кількох рахунків (готівка, картки, валюти). Вимкнено — один спільний облік, без переказів і вибору рахунку.
const multi = () => !!state.settings.multiAccount;
const NO_CAT = { name: 'Без категорії', icon: 'uncategorized', color: '#7A7468' };

// ---------- Рендер ----------
function render() {
  applyTheme();
  if (!multi()) { ui.accountId = null; if (ui.tab === 'accounts') ui.tab = 'home'; }
  const views = { home: viewHome, ops: viewOps, stats: viewStats, budgets: viewBudgets, accounts: viewAccounts };
  const before = ringPositions();
  $('#app').innerHTML = views[ui.tab]() + tabbar();
  moveRing(before);
  // Огляд — статичний екран без прокручування; якщо не влазить (малий iPhone), кільце трохи зменшується.
  document.documentElement.classList.toggle('static', ui.tab === 'home');
  document.documentElement.classList.toggle('has-due', ui.tab === 'home' && !!$('.due-card'));
  document.documentElement.classList.toggle('ops-tab', ui.tab === 'ops');
  if (ui.tab !== 'ops') setTabCollapsed(false);
  if (ui.tab === 'home') { scrollTo(0, 0); fitHome(); }
}

// Рух кіл (аудит 1.4 / Д4): коло тієї ж категорії переїжджає зі старого місця на нове за 200 мс.
const ringKey = (b) => b.dataset.cat ?? 'more';
function ringPositions() {
  const m = new Map();
  document.querySelectorAll('#ring .ring-cat').forEach((b) => m.set(ringKey(b), [b.style.left, b.style.top]));
  return m;
}
function moveRing(before) {
  if (fitting || !before.size || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const moved = [];
  document.querySelectorAll('#ring .ring-cat').forEach((b) => {
    const old = before.get(ringKey(b));
    if (!old) { b.classList.add('appear'); return; }
    if (old[0] === b.style.left && old[1] === b.style.top) return;
    moved.push([b, b.style.left, b.style.top]);
    b.style.left = old[0]; b.style.top = old[1];
  });
  if (!moved.length) return;
  $('#ring').classList.add('moving');
  void $('#ring').offsetWidth;
  // якщо шторка ще закривається — рушаємо після неї, щоб рух було видно
  const delay = document.querySelector('.sheet-wrap') ? '.22s' : '0s';
  for (const [b, l, t] of moved) { b.classList.add('glide'); b.style.transitionDelay = delay; b.style.left = l; b.style.top = t; }
}

// Огляд на весь екран: зона кільця розтягується, щоб кнопки стояли над таббаром на будь-якому iPhone;
// на низьких екранах (менше 392px під кільце) — кільце пропорційно стискається.
// Нестача місця спершу забирається з висоти зони (контур кіл пласкішає, до RING_MIN_H), і лише потім —
// масштабом, не дрібніше 0.85, щоб коло лишалось ≥ 44px (аудит №2, N5). Поки відкрита шторка — нічого не перераховуємо (N4).
const RING_MIN_H = 340;
let ringH = 392, ringW = 390, ringK = 1, fitting = false;
const ringWidth = () => Math.min(430, document.documentElement.clientWidth || 390);
function applyRingK(ring = $('#ring')) {
  if (!ring) return;
  ring.style.transform = ringK < 1 ? `scale(${ringK.toFixed(3)})` : '';
  ring.style.marginBottom = ringK < 1 ? `${(-(ringH * (1 - ringK))).toFixed(1)}px` : '';
}
function fitHome() {
  const ring = $('#ring');
  if (!ring || fitting) return;
  if (sheets.length) return applyRingK(ring);
  ringK = 1; applyRingK(ring);
  const free = $('.tabbar').getBoundingClientRect().top - $('.big-actions').getBoundingClientRect().bottom - 12;
  const want = Math.max(RING_MIN_H, Math.min(900, Math.round(ringH + free)));
  if (Math.abs(want - ringH) > 2 || ringWidth() !== ringW) { ringH = want; fitting = true; render(); fitting = false; return fitHome(); }
  if (free >= 0) return;
  ringK = Math.max($('.due-card') ? 0.8 : 0.85, (ringH + free) / ringH); // з карткою «До сплати» — трохи дрібніше
  applyRingK(ring);
}
// Перерахунок і тоді, коли висоти змінились без resize: довантажився шрифт (цифри — окремий файл),
// iOS після запуску з початкового екрана змінив висоту вікна, застосунок повернувся з фону.
let refitT = 0;
function refit() { clearTimeout(refitT); refitT = setTimeout(() => { if (ui.tab === 'home' && !sheets.length) fitHome(); }, 60); }
addEventListener('resize', refit);
// iOS 27: коли контент заходить під кнопки шапки — під ними з'являється скляна смуга
let lastY = 0, tabCollapsed = false;
function setTabCollapsed(v) {
  if (tabCollapsed === v) return;
  tabCollapsed = v;
  document.documentElement.classList.toggle('tab-collapsed', v);
}
addEventListener('scroll', () => {
  $('.top')?.classList.toggle('scrolled', scrollY > 4);
  // Операції: прокрутка вниз — таббар згортається в коло (пошук поруч), вгору — розгортається
  if (ui.tab === 'ops' && !sheets.length) {
    const dy = scrollY - lastY;
    if (scrollY < 40 || dy < -6) setTabCollapsed(false);
    else if (dy > 6) setTabCollapsed(true);
  } else setTabCollapsed(false);
  lastY = scrollY;
}, { passive: true });
// Екранна клавіатура iOS не зсуває fixed-елементи — піднімаємо пошук над нею вручну (--kb)
visualViewport?.addEventListener('resize', () => {
  const kb = Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop);
  document.documentElement.style.setProperty('--kb', `${Math.round(kb)}px`);
  document.documentElement.classList.toggle('kb-open', kb > 80);
});
addEventListener('orientationchange', refit);
addEventListener('pageshow', refit);
visualViewport?.addEventListener('resize', refit);
document.fonts?.addEventListener?.('loadingdone', refit);
document.fonts?.ready.then(refit);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refit(); });
// iOS: у статичному Огляді не даємо сторінці «тягнутися» (пружина), але шторки прокручуються.
document.addEventListener('touchmove', (e) => {
  if (document.documentElement.classList.contains('static') && !sheets.length) e.preventDefault();
}, { passive: false });

function applyTheme() {
  const t = state.settings.theme;
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}

function tabbar() {
  // Активна вкладка — та сама контурна іконка, трохи товща (2.1), колір brand, підкладка й жирніший підпис.
  // Заповнені іконки (pieF, barsF…) Денис не впізнавав — прибрано 2026-12-07.
  const t = (id, icon, label) => `<button class="tab ${ui.tab === id ? 'on' : ''}" data-a="tab" data-id="${id}" ${ui.tab === id ? 'aria-current="page"' : ''}>${ic(icon)}<span>${label}</span></button>`;
  return `<nav class="tabbar"><div class="tabbar-in glass">
    ${t('home', 'pie', 'Огляд')}${t('ops', 'list', 'Операції')}${t('stats', 'bars', 'Статистика')}${t('budgets', 'target', 'Бюджети')}${multi() ? t('accounts', 'card', 'Рахунки') : ''}
  </div></nav>`;
}

// Шапка «Скло» (iOS 27): угорі скляні кнопки 44px, нижче — великий заголовок 34px.
// left/right — HTML кнопок; title — текст заголовка; titleAct — дія дотику до заголовка (тоді зі стрілкою ⌄).
function glassHeader({ left = '', right = '', title = '', titleAct = '' }) {
  const t = titleAct ? `<button class="big-title-btn" data-a="${titleAct}">${title}${ic('chevD')}</button>` : title;
  return `<header class="top"><div class="top-row"><div class="grp">${left}</div><div class="grp">${right}</div></div></header>
  <h1 class="big-title">${t}</h1>`;
}
// «Сховати суми» (P2-9): око — суми видно, перекреслене око — приховано
const hideBtn = () => { const h = !!state.settings.hideAmounts; return glassBtn('toggleHide', h ? 'eyeOff' : 'eye', h ? 'Показати суми' : 'Сховати суми', `aria-pressed="${h}"`); };
const glassBtn = (act, icon, label, extra = '') => `<button class="icon-btn glass" data-a="${act}" ${extra} aria-label="${label}">${ic(icon)}</button>`;
// скляна капсула ‹ mid › (перемикач періоду)
const glassNav = (act, mid = '', { prev = true, next = true } = {}) => `<div class="glass pill">
    <button class="icon-btn" data-a="${act}" data-dir="-1" ${prev ? '' : 'disabled'} aria-label="Попередній">${ic('chevL')}</button>
    ${mid}
    <button class="icon-btn" data-a="${act}" data-dir="1" ${next ? '' : 'disabled'} aria-label="Наступний">${ic('chevR')}</button></div>`;
// Чип рахунку — лише в режимі кількох рахунків.
function accSwitch() {
  if (!multi()) return '';
  const a = acc(ui.accountId);
  const label = a ? `${a.icon} <span class="n">${esc(a.name)}</span>` : `<span class="n">Усі рахунки</span>`;
  return `<button class="acc-switch glass" data-a="pickAccount">${label}${ic('chevD')}</button>`;
}
// Перемикач періоду (Огляд, Операції): ‹ рік › — стрілки; назва періоду — великим заголовком.
function periodNav(withLabel = false) {
  const all = ui.period.kind === 'all' || ui.period.kind === 'custom';
  const last = range().end >= U.today(); // стрілка в майбутнє вимкнена, якщо поточний період останній
  const year = ui.period.kind === 'month' || ui.period.kind === 'week' || ui.period.kind === 'day' ? (range().start ?? '').slice(0, 4) : '';
  const mid = withLabel ? `<button class="pill-mid btn-mid" data-a="pickPeriod">${esc(range().label)}${ic('chevD')}</button>`
    : year ? `<span class="pill-mid num">${year}</span>` : '';
  return glassNav('periodShift', mid, { prev: !all, next: !all && !last });
}
const periodTitle = () => esc(range().label.replace(/ \d{4}$/, ''));

function currentSummary() {
  const r = range();
  return summarize({ txs: state.txs, accounts: state.accounts, accountId: ui.accountId, start: r.start, end: r.end, base: base(), rates: rates() });
}

// ---------- Огляд ----------
// Кільце: на ньому лише категорії з витратами за період (до 13 + «Ще»), кола — по заокругленому прямокутнику
// навколо діаграми (ringLayout у calc.js, координати в дизайн-сітці 390×392; x масштабується за шириною).
const RING_MAX = 14;
const DONUT = 148; // діаметр діаграми (було 168 — Денис попросив менше, 2026-11-21)

function donutSvg(segs, size = 120, stroke = 10) {
  const r = (size - stroke) / 2, C = 2 * Math.PI * r, total = segs.reduce((s, x) => s + x.value, 0);
  let out = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" style="stroke:var(--idle)" stroke-width="${stroke}"/>`;
  if (total > 0) {
    const gap = segs.length > 1 ? C * 0.02 : 0;
    let off = 0;
    for (const s of segs) {
      const len = (s.value / total) * C;
      const vis = Math.max(len - gap, 0.5);
      out += `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" style="stroke:${s.color}" stroke-width="${stroke}"
        stroke-dasharray="${vis} ${C - vis}" stroke-dashoffset="${-off}" transform="rotate(-90 ${size / 2} ${size / 2})"/>`;
      off += len;
    }
  }
  return `<svg viewBox="0 0 ${size} ${size}">${out}</svg>`;
}

function viewHome() {
  const s = currentSummary();
  const spent = [...s.byCat.entries()].filter(([, v]) => v.type === 'expense' && v.amount > 0)
    .sort((a, b) => b[1].amount - a[1].amount).map(([id, v]) => ({ c: cat(id) ?? NO_CAT, id, amount: v.amount }));
  const items = ringOrder(spent.length > RING_MAX ? [...spent.slice(0, RING_MAX - 1),
    { more: true, amount: spent.slice(RING_MAX - 1).reduce((t, x) => t + x.amount, 0) }] : spent);
  const segs = items.map((x) => ({ value: x.amount, color: x.more ? 'var(--line-strong)' : catColor(x.c) }));
  const H = Math.max(RING_MIN_H, ringH); // висота зони кільця (fitHome): зайва висота йде в поля зверху й знизу
  const W = ringW = ringWidth();
  // контур іконок прив'язаний до діаграми, а не до висоти екрана (аудит №3, N8): b ≤ 146, a ≤ 152;
  // над верхньою іконкою ≥ 24px під її суму (N4; на найнижчих екранах — до 12px, плавно)
  const top = 56 + 12 * Math.min(1, Math.max(0, (H - 340) / 52));
  const L = ringLayout(items.map((x) => x.amount), { ro: DONUT / 2, cx: W / 2, cy: H / 2, a: Math.min(152, W / 2 - 38), b: Math.min(146, H / 2 - top) });
  const lines = L.map((l, i) => `<path d="${l.d}" style="stroke:${segs[i].color}"/>`).join('');
  const cells = items.map((x, i) => {
    const { x: cx, y, up } = L[i];
    const pos = `left:${cx.toFixed(1)}px;top:${y.toFixed(1)}px;--c:${segs[i].color}`;
    const amt = `<span class="ring-amt num ${up ? 'up' : ''}">${fmtMoney(x.amount, s.currency)}</span>`;
    return x.more
      ? `<button class="ring-cat on" style="${pos}" data-a="addTx" data-type="expense" aria-label="Інші категорії, ${fmtMoney(x.amount, s.currency)}. Додати витрату"><span class="ring-ico">${catSvg('more')}</span>${amt}</button>`
      : `<button class="ring-cat on" style="${pos}" data-a="addTx" data-type="expense" data-cat="${x.c.id}" aria-label="${esc(x.c.name)}, ${fmtMoney(x.amount, s.currency)}. Додати витрату"><span class="ring-ico">${catIco(x.c)}</span>${amt}</button>`;
  });

  return `${glassHeader({ left: periodNav(), right: accSwitch() + hideBtn() + glassBtn('settings', 'sliders', 'Налаштування'), title: periodTitle(), titleAct: 'pickPeriod' })}
  <section class="ring" id="ring" style="height:${H}px">
    <svg class="ring-lines" viewBox="0 0 ${W} ${H}" aria-hidden="true">${lines}</svg>
    <div class="ring-center" style="top:${H / 2 - DONUT / 2}px" data-a="goOps" role="button" aria-label="Операції за період">
      ${donutSvg(segs, DONUT, 11)}
      <div class="donut-text">${s.expense || s.income ? `
        <div class="sub">ВИТРАТИ</div>
        <div class="big-sum num exp">${fmtMoney(-s.expense, s.currency)}</div>
        ${s.income > 0 ? `<div class="small-sum num inc">${fmtMoney(s.income, s.currency, { sign: true })}</div>` : ''}` : `
        <div class="big-sum num muted">${fmtMoney(0, s.currency)}</div>
        <div class="hint0">Додайте першу витрату</div>`}
      </div>
    </div>
    ${cells.join('')}
  </section>
  ${dueCard()}
  <button class="balance-bar" data-a="openSummary">${balanceInner(s)}</button>
  <div class="big-actions">
    <button class="big minus" data-a="addTx" data-type="expense">${ic('minus')} Витрата</button>
    <button class="big plus glass" data-a="addTx" data-type="income">${ic('plus')} Дохід</button>
  </div>`;
}

// Баланс за період = доходи − витрати (не залишок на рахунках).
function balanceInner(s) {
  const b = s.income - s.expense;
  return `<span class="bc-top"><span>${ui.period.kind === 'month' ? 'Баланс за місяць' : 'Баланс за період'}</span><span class="r"><b class="num ${b < 0 ? 'exp' : 'inc'}">${fmtMoney(b, s.currency, { sign: true })}</b>${ic('chevR')}</span></span>${paceLine(s)}${allowanceLine()}`;
}
// P1 (ідея Hold): якщо є загальний бюджет — скільки можна витрачати на день до кінця поточного місяця
function allowanceLine() {
  const gb = state.budgets.find((b) => !b.categoryId);
  if (!gb || ui.period.kind !== 'month') return '';
  const r = range(), today = U.today();
  if (today < r.start || today > r.end) return '';
  const [p] = budgetProgress({ budgets: [gb], txs: state.txs, accounts: state.accounts, start: r.start, end: r.end, base: base(), rates: rates() });
  const da = dailyAllowance({ limit: p.amount, spent: p.spent, today, monthEnd: r.end });
  if (!da) return '';
  return `<span class="bc-sub"><svg class="i pace-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/></svg><span class="num">Можна витрачати ${fmtMoney(da.perDay, base())}/день · ${da.daysLeft} ${plural(da.daysLeft, 'день', 'дні', 'днів')}</span></span>`;
}
// «На 1 830 ₴ менше, ніж у жовтні на 22-ге» — витрати проти минулого місяця на той самий день (концепт «Скло»)
const MONTHS_LOC = ['січні', 'лютому', 'березні', 'квітні', 'травні', 'червні', 'липні', 'серпні', 'вересні', 'жовтні', 'листопаді', 'грудні'];
function paceLine(s) {
  if (ui.period.kind !== 'month') return '';
  const p = monthPace({ txs: state.txs, accounts: state.accounts, accountId: ui.accountId, month: range().start.slice(0, 7), today: U.today(), base: base(), rates: rates() });
  if (!p || (!p.now && !p.prev)) return ''; // обидва нулі — порівнювати нічого
  const ord = (d) => (d % 100 >= 11 && d % 100 <= 14 ? 'те' : ({ 1: 'ше', 2: 'ге', 3: 'тє', 7: 'ме', 8: 'ме' })[d % 10] ?? 'те'); // 22-ге, 21-ше, 23-тє
  const when = `у ${MONTHS_LOC[p.prevMonth]}${p.day ? ` на ${p.day}-${ord(p.day)}` : ''}`;
  const less = p.diff < 0;
  const txt = p.diff === 0 ? `Стільки ж, як ${when}` : `На ${fmtMoney(Math.abs(p.diff), s.currency)} ${less ? 'менше' : 'більше'}, ніж ${when}`;
  const arrow = `<svg class="i pace-ico ${less ? 'inc' : 'warn'}" viewBox="0 0 24 24" aria-hidden="true"><path d="${less ? 'M12 5v14M6 13l6 6 6-6' : 'M12 19V5M6 11l6-6 6 6'}"/></svg>`;
  return `<span class="bc-sub">${p.diff === 0 ? '' : arrow}<span class="num">${txt}</span></span>`;
}

// Підсумок періоду (шторка): доходи/витрати, розбивка за категоріями, 6 місяців. Відкривається з «Балансу» і з тосту після запису.
function openSummary() {
  openSheet({ full: true, render: () => {
    const s = currentSummary();
    const b = s.income - s.expense;
    return `${sheetHead(range().label)}
    <div class="sheet-b">
      <div class="card"><div class="row static"><span class="mid"><div class="t1">Доходи</div></span><span class="amt num inc">${fmtMoney(s.income, s.currency, { sign: true })}</span></div>
        <div class="row static"><span class="mid"><div class="t1">Витрати</div></span><span class="amt num exp">${fmtMoney(-s.expense, s.currency)}</span></div>
        <div class="row static"><span class="mid"><div class="t1"><b>Баланс</b></div></span><span class="amt num ${b < 0 ? 'exp' : 'inc'}"><b>${fmtMoney(b, s.currency, { sign: true })}</b></span></div></div>
      ${breakdownCard(s, 'expense', 'Витрати')}
      ${breakdownCard(s, 'income', 'Доходи')}
      ${trendCard()}
      <button class="btn ghost" style="width:100%;margin:4px 0 24px" data-a="goOps">Усі операції</button>
    </div>`;
  } });
}

function backupReminder() {
  const last = state.settings.lastBackup;
  if (state.txs.length < 20) return '';
  const days = last ? Math.round((U.parseISO(U.today()) - U.parseISO(last)) / 864e5) : null;
  if (days !== null && days < 30) return '';
  return `<div class="card"><div class="row">
    <span class="ico ui">${ic('save')}</span>
    <span class="mid" style="white-space:normal"><div class="t1" style="white-space:normal">${days === null ? 'Ви ще не робили резервну копію' : `Остання копія — ${days} дн. тому`}</div><div class="t2" style="white-space:normal">Дані зберігаються лише на цьому телефоні.</div></span>
    <button class="btn ghost" style="height:40px;padding:0 14px;font-size:15px" data-a="exportJson">Зберегти</button></div></div>`;
}

function breakdownCard(s, type, title) {
  const rows = [...s.byCat.entries()].filter(([, v]) => v.type === type).sort((a, b) => b[1].amount - a[1].amount);
  if (!rows.length) return '';
  const total = type === 'expense' ? s.expense : s.income;
  return `<div class="card"><div class="card-h"><span>${title}</span><span class="muted num">${fmtMoney(total, s.currency)}</span></div>
    ${rows.map(([id, v]) => {
      const c = cat(id) ?? NO_CAT;
      const pct = total ? (v.amount / total) * 100 : 0;
      return `<button class="row" data-a="goOps" data-cat="${id}" style="--c:${catColor(c)}">
        <span class="ico">${catIco(c)}</span>
        <span class="mid"><div class="t1">${esc(c.name)}</div><div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div></span>
        <span class="amt num">${fmtMoney(v.amount, s.currency)}<small>${pct.toFixed(pct < 10 ? 1 : 0)}% · ${v.count}</small></span>
      </button>`;
    }).join('')}</div>`;
}

function trendCard() {
  if (!state.txs.length) return '';
  const anchor = ui.period.kind === 'all' || ui.period.kind === 'custom' ? U.today() : range().end;
  const txs = ui.accountId ? state.txs.filter((t) => t.accountId === ui.accountId) : state.txs;
  const data = monthlyTotals({ txs, accounts: state.accounts, base: base(), rates: rates(), anchor, n: 6 });
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  const curM = anchor.slice(0, 7);
  return `<div class="card"><div class="card-h"><span>6 місяців</span>
    <span class="legend"><span><i style="background:var(--inc)"></i>Доходи</span><span><i style="background:var(--exp)"></i>Витрати</span></span></div>
    <div class="bars">${data.map((d) => `<div class="col"><i class="n" style="height:${(d.income / max) * 100}%"></i><i class="e" style="height:${(d.expense / max) * 100}%"></i></div>`).join('')}</div>
    <div class="bars-x">${data.map((d) => `<span class="${d.month === curM ? 'cur' : ''}">${U.MONTHS_SHORT[+d.month.slice(5) - 1]}</span>`).join('')}</div></div>`;
}

// ---------- Статистика ----------
// Статистика («Скло»): угорі сегмент Місяць | Рік. Місяць — «Темп витрат» (накопичені витрати проти минулого
// місяця на той самий день), бюджети, категорії. Рік — помісячні підсумки, як було.
function statsSeg() {
  const b = (m, l) => `<button role="tab" aria-selected="${ui.statsMode === m}" class="${ui.statsMode === m ? 'on' : ''}" data-a="statsMode" data-m="${m}">${l}</button>`;
  return `<div class="glass seg-glass" role="tablist" aria-label="Період">${b('month', 'Місяць')}${b('year', 'Рік')}</div>`;
}
const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };
function viewStats() {
  return ui.statsMode === 'month' ? viewStatsMonth() : viewStatsYear();
}

function viewStatsMonth() {
  const month = ui.statsMonth, cur = base(), today = U.today();
  const [y, m] = month.split('-').map(Number);
  const isCur = today.slice(0, 7) === month;
  const days = new Date(y, m, 0).getDate();
  const day = isCur ? +today.slice(8, 10) : days;
  const pm = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  const o = { txs: state.txs, accounts: state.accounts, base: cur, rates: rates() };
  const now = dailyCumulative({ ...o, month, upTo: isCur ? day : null });
  const prev = dailyCumulative({ ...o, month: pm });
  const pace = monthPace({ ...o, accountId: null, month, today });
  const total = now[day - 1] ?? 0;
  const prevAt = prev[Math.min(day, prev.length) - 1] ?? 0;
  const hasPrev = prev[prev.length - 1] > 0;
  const pct = pace && pace.prev ? Math.round((pace.diff / pace.prev) * 100) : null;
  // графік
  const W = 322, H = 150, x0 = 6, x1 = W - 6, yB = 130, n = Math.max(days, prev.length);
  const top = Math.max(1, ...now.filter((v) => v != null), ...(hasPrev ? prev : [0])) * 1.08;
  const X = (d) => x0 + ((d - 1) / Math.max(1, n - 1)) * (x1 - x0);
  const Y = (v) => yB - (v / top) * 118;
  const line = (arr) => arr.map((v, i) => (v == null ? '' : `${i ? 'L' : 'M'}${X(i + 1).toFixed(1)} ${Y(v).toFixed(1)}`)).join(' ');
  const nowPath = line(now.slice(0, day));
  const area = `${nowPath} L${X(day).toFixed(1)} ${yB} L${X(1).toFixed(1)} ${yB} Z`;
  const MLOC = U.MONTHS[m - 1], PREV = U.MONTHS[(m + 10) % 12];
  const chart = `<svg class="pace-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Накопичені витрати: ${MLOC} ${fmtMoney(total, cur)}${hasPrev ? `, ${PREV} на цей день ${fmtMoney(prevAt, cur)}` : ''}">
    <line x1="${x0}" y1="${yB}" x2="${x1}" y2="${yB}" class="axis"/>
    ${hasPrev ? `<path d="${line(prev)}" class="prev"/>` : ''}
    <path d="${area}" class="area"/><path d="${nowPath}" class="now"/>
    <line x1="${X(day).toFixed(1)}" y1="${Y(total).toFixed(1)}" x2="${X(day).toFixed(1)}" y2="${yB}" class="mark"/>
    ${hasPrev ? `<circle cx="${X(day).toFixed(1)}" cy="${Y(prevAt).toFixed(1)}" r="3.5" class="pdot"/>` : ''}
    <circle cx="${X(day).toFixed(1)}" cy="${Y(total).toFixed(1)}" r="5" class="dot"/>
    <text x="${x0}" y="146" class="lbl">1</text>
    ${day > 2 && day < n - 1 ? `<text x="${X(day).toFixed(1)}" y="146" class="lbl cur" text-anchor="middle">${day}</text>` : ''}
    <text x="${x1}" y="146" class="lbl ${day >= n - 1 ? 'cur' : ''}" text-anchor="end">${n}</text>
  </svg>`;
  const chip = pct == null ? '' : `<span class="pace-chip ${pct <= 0 ? 'good' : 'bad'}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${pct <= 0 ? 'M12 5v14M6 13l6 6 6-6' : 'M12 19V5M6 11l6-6 6 6'}"/></svg>${Math.abs(pct)}%</span>`;
  const paceCard = `<section class="card s-card">
    <div class="pace-h"><div><div class="sub">Темп витрат · ${isCur ? `до ${day} ${U.MONTHS_GEN[m - 1]}` : MLOC.toLowerCase()}</div>
      <div class="pace-sum num">${fmtMoney(total, cur)}</div></div>${chip}</div>
    ${chart}
    <div class="legend2"><span><i class="ln"></i>${MLOC}</span>${hasPrev ? `<span class="num"><i class="ln dash"></i>${PREV}: ${fmtMoney(prevAt, cur)} ${isCur ? 'на цей день' : ''}</span>` : ''}</div>
  </section>`;
  // бюджети місяця
  const r = U.periodRange('month', `${month}-01`);
  const items = budgetProgress({ budgets: state.budgets, txs: state.txs, accounts: state.accounts, start: r.start, end: r.end, base: cur, rates: rates() })
    .sort((a, b) => (a.categoryId ? 1 : 0) - (b.categoryId ? 1 : 0) || b.ratio - a.ratio);
  const left = isCur ? days - day + 1 : 0;
  const sItems = withRest(items);
  const budgetCard = items.length ? `<section class="card s-card">
    <div class="s-h"><span>Бюджети</span><span class="muted">${isCur ? `залишилось ${left} ${plural(left, 'день', 'дні', 'днів')}` : ''}</span></div>
    ${sItems.map((b) => {
      if (b.noRoom) return restNoRoom(b, cur, 's-bud');
      const c = b.categoryId ? cat(b.categoryId) ?? NO_CAT : null;
      const over = b.ratio > 1, near = !over && b.ratio >= 0.85;
      const col = c ? catColor(c) : 'var(--accent)';
      const da = isCur ? dailyAllowance({ limit: b.amount, spent: b.spent, today, monthEnd: r.end }) : null; // P1: денна норма
      // праворуч від назви — залишок (або попередження); під смугою — бюджет і сума на день (Денис, 2026-12-07)
      const note = over ? `перевищено на ${fmtMoney(-b.left, cur)}` : near ? `${Math.round(b.ratio * 100)}% · ще ${fmtMoney(b.left, cur)}`
        : `залишок ${fmtMoney(b.left, cur)}`;
      const meta = `<span class="meta"><span>бюджет ${fmtMoney(b.amount, cur)}</span>${da && !over ? `<span>${fmtMoney(da.perDay, cur)}/день</span>` : ''}</span>`;
      return `<button class="s-bud" data-a="editBudget" data-id="${b.id}" style="--c:${col}">
        <span class="ico">${c ? catIco(c) : ic(b.rest ? 'grid' : 'target')}</span>
        <span class="mid"><span class="t"><span class="n">${c ? esc(c.name) : b.rest ? REST_NAME : 'Загальний бюджет'}</span><span class="num ${over ? 'over' : near ? 'near' : ''}">${note}</span></span>
        <span class="bar"><i style="width:${(Math.min(b.ratio, 1) * 100).toFixed(1)}%;background:${over ? 'var(--exp)' : near ? 'var(--warn)' : col}"></i></span>${meta}</span>
      </button>`;
    }).join('')}</section>` : '';
  // категорії місяця
  const sm = summarize({ ...o, accountId: null, start: r.start, end: r.end });
  const rows = [...sm.byCat.entries()].filter(([, v]) => v.type === 'expense' && v.amount > 0).sort((a, b) => b[1].amount - a[1].amount);
  const catCard = rows.length ? `<div class="card"><div class="card-h"><span>Категорії витрат</span></div>
    ${rows.map(([id, v]) => {
      const c = cat(id) ?? NO_CAT;
      const p = sm.expense ? (v.amount / sm.expense) * 100 : 0;
      return `<button class="row" data-a="statsCatM" data-cat="${id}" style="--c:${catColor(c)}">
        <span class="ico">${catIco(c)}</span>
        <span class="mid"><div class="t1">${esc(c.name)}</div><div class="bar"><i style="width:${p.toFixed(1)}%"></i></div></span>
        <span class="amt num">${fmtMoney(v.amount, cur, { short: true })}<small>${p.toFixed(p < 10 ? 1 : 0)}%</small></span></button>`;
    }).join('')}</div>` : '';
  const last = today.slice(0, 7) <= month;
  return `${glassHeader({ left: glassNav('statsShift', `<span class="pill-mid">${esc(U.MONTHS[m - 1])}${y !== +today.slice(0, 4) ? ' ' + y : ''}</span>`, { next: !last }), right: statsSeg(), title: 'Статистика' })}
  ${total || hasPrev ? paceCard : `<div class="empty"><div class="e-ico">${ic('bars')}</div>За ${MLOC.toLowerCase()} ще немає витрат</div>`}
  ${budgetCard}${catCard}`;
}

function viewStatsYear() {
  const year = ui.statsYear;
  const cur = base();
  const data = monthlyTotals({ txs: state.txs, accounts: state.accounts, base: cur, rates: rates(), anchor: `${year}-12-01`, n: 12 });
  const r = U.periodRange('year', `${year}-01-01`);
  const s = summarize({ txs: state.txs, accounts: state.accounts, accountId: null, start: r.start, end: r.end, base: cur, rates: rates() });
  // Середнє рахуємо по місяцях від першого з даними до поточного (для минулих років — до грудня)
  const now = U.today();
  const lastM = now.slice(0, 4) === String(year) ? +now.slice(5, 7) : now.slice(0, 4) > String(year) ? 12 : 0;
  const firstM = data.findIndex((d) => d.income || d.expense) + 1;
  const months = firstM && lastM >= firstM ? lastM - firstM + 1 : 0;
  const avgE = months ? Math.round(s.expense / months) : 0;
  const avgI = months ? Math.round(s.income / months) : 0;
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  const rows = [...s.byCat.entries()].filter(([, v]) => v.type === 'expense').sort((a, b) => b[1].amount - a[1].amount);

  return `${glassHeader({ left: glassNav('statsShift', `<span class="pill-mid num">${year}</span>`), right: statsSeg(), title: 'Статистика' })}
  <div class="card stats3">
    <div><small>Доходи</small><b class="inc num">${fmtMoney(s.income, cur, { short: true })}</b></div>
    <div><small>Витрати</small><b class="exp num">${fmtMoney(s.expense, cur, { short: true })}</b></div>
    <div><small>Залишилось</small><b class="num">${fmtMoney(s.net, cur, { short: true, sign: true })}</b></div>
  </div>
  <div class="card stats3">
    <div><small>Витрати / міс.</small><b class="num">${fmtMoney(avgE, cur, { short: true })}</b></div>
    <div><small>Доходи / міс.</small><b class="num">${fmtMoney(avgI, cur, { short: true })}</b></div>
    <div><small>Заощаджено</small><b class="num">${s.income > 0 ? Math.round((s.net / s.income) * 100) + '%' : '—'}</b></div>
  </div>
  <div class="card"><div class="card-h"><span>По місяцях</span>
    <span class="legend"><span><i style="background:var(--inc)"></i>Доходи</span><span><i style="background:var(--exp)"></i>Витрати</span></span></div>
    <div class="bars" style="gap:4px">${data.map((d) => `<button class="col" data-a="statsMonth" data-m="${d.month}" aria-label="${d.month}"><i class="n" style="height:${(d.income / max) * 100}%"></i><i class="e" style="height:${(d.expense / max) * 100}%"></i></button>`).join('')}</div>
    <div class="bars-x" style="gap:4px">${data.map((d) => `<span class="${d.month === now.slice(0, 7) ? 'cur' : ''}">${U.MONTHS_SHORT[+d.month.slice(5) - 1].slice(0, 3)}</span>`).join('')}</div>
    <p class="hint" style="padding:0 16px 12px;margin:0">Натисніть на місяць, щоб відкрити його на «Огляді».</p></div>
  ${rows.length ? `<div class="card"><div class="card-h"><span>Категорії витрат</span><span class="muted">сер. / міс.</span></div>
    ${rows.map(([id, v]) => {
      const c = cat(id) ?? NO_CAT;
      const pct = s.expense ? (v.amount / s.expense) * 100 : 0;
      return `<button class="row" data-a="statsCat" data-cat="${id}" style="--c:${catColor(c)}">
        <span class="ico">${catIco(c)}</span>
        <span class="mid"><div class="t1">${esc(c.name)}</div><div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div></span>
        <span class="amt num">${fmtMoney(v.amount, cur, { short: true })}<small>${months ? fmtMoney(Math.round(v.amount / months), cur, { short: true }) : ''} · ${pct.toFixed(pct < 10 ? 1 : 0)}%</small></span>
      </button>`;
    }).join('')}</div>` : `<div class="empty"><div class="e-ico">${ic('bars')}</div>За ${year} рік ще немає операцій</div>`}`;
}

// ---------- Операції ----------
// Операції («Скло»): угорі — фільтр за категорією і «Листопад ⌄»; чипи Усі / Витрати / Доходи; групи-картки за днями.
// Пошук — унизу над таббаром (Денис: «краще знизу»); при прокрутці вниз таббар згортається в коло, пошук стає поруч.
function viewOps() {
  const s = currentSummary();
  const c = ui.opsCat ? cat(ui.opsCat) ?? NO_CAT : null;
  const t = ui.opsType;
  const chip = (type, label) => `<button class="chip ${t === type ? 'on' : ''}" data-a="opsType" data-type="${type ?? ''}" aria-pressed="${t === type}">${label}</button>`;
  return `${glassHeader({
    left: `<button class="icon-btn glass ${c ? 'on' : ''}" data-a="opsCatPick" aria-label="Фільтр за категорією">${ic('filter')}</button>`,
    right: accSwitch() + `<button class="glass pill pill-btn" data-a="pickPeriod">${esc(range().label)}${ic('chevD')}</button>`,
    title: 'Операції' })}
  <div class="chips ops-chips">
    ${chip(null, 'Усі')}${chip('expense', `Витрати <span class="num">${fmtMoney(-s.expense, s.currency)}</span>`)}${chip('income', `Доходи <span class="num">${fmtMoney(s.income, s.currency, { sign: true })}</span>`)}
    ${c ? `<button class="chip" data-a="clearOpsCat" style="--c:${catColor(c)};padding-left:14px"><span class="dot">${catIco(c)}</span>${esc(c.name)} ${ic('x')}</button>` : ''}
  </div>
  <div id="ops-list">${opsList(s)}</div>
  <label class="ops-search glass">${ic('search')}<input type="search" placeholder="Пошук: назва, сума" aria-label="Пошук операцій" value="${esc(ui.opsSearch)}" data-in="opsSearch" enterkeyhint="search"></label>`;
}

// фільтр за категорією — шторка з сіткою категорій (витрати, потім доходи)
function opsCatSheet() {
  const tile = (c) => `<button class="cat-tile ${c.id === ui.opsCat ? 'sel' : ''}" style="--c:${catColor(c)}" data-a="opsCatSet" data-id="${c.id}"><span class="ico">${catIco(c)}</span><span>${esc(c.name)}</span></button>`;
  openSheet({ full: true, render: () => `${sheetHead('Фільтр за категорією', ui.opsCat ? `<button class="icon-btn" data-a="opsCatSet" data-id="" aria-label="Скинути">${ic('x')}</button>` : '')}
    <div class="sheet-b"><div class="section-t">Витрати</div><div class="cat-grid">${catsOf('expense').map(tile).join('')}</div>
    <div class="section-t">Доходи</div><div class="cat-grid">${catsOf('income').map(tile).join('')}</div></div>` });
}

function opsList(s = currentSummary()) {
  const q = ui.opsSearch.trim().toLowerCase();
  let list = s.list;
  if (ui.opsCat) list = list.filter((t) => t.categoryId === ui.opsCat);
  if (ui.opsType) list = list.filter((t) => t.type === ui.opsType);
  // пошук: назва категорії, нотатка, рахунок або сума («245», «1 200»)
  const qn = q.replace(/[\s ]/g, '').replace(',', '.');
  if (q) list = list.filter((t) => `${t.note ?? ''} ${(cat(t.categoryId) ?? NO_CAT).name} ${acc(t.accountId)?.name ?? ''}`.toLowerCase().includes(q)
    || (/^\d+(\.\d+)?$/.test(qn) && String(U.fromMinor(t.amount)).startsWith(qn)));
  if (!list.length) {
    return `<div class="empty"><div class="e-ico">${ic('list')}</div>${state.txs.length ? 'Немає операцій за цей період' : 'Ще немає жодної операції.<br>Додайте першу кнопкою «Витрата» на головному екрані або імпортуйте історію з Monefy в налаштуваннях.'}</div>`;
  }
  const byDay = new Map();
  for (const t of list) { if (!byDay.has(t.date)) byDay.set(t.date, []); byDay.get(t.date).push(t); }
  const showAcc = multi() && !ui.accountId && accounts().length > 1;
  let html = '';
  let n = 0;
  for (const [day, items] of byDay) {
    if (n > 600) { html += `<div class="empty">Показано перші 600 операцій. Звузьте період.</div>`; break; }
    let dayNet = 0;
    for (const t of items) if (t.type !== 'transfer') dayNet += (t.type === 'expense' ? -1 : 1) * convert(t.amount, acc(t.accountId)?.currency ?? base(), s.currency, base(), rates());
    const rel = U.relDay(day);
    const title = day === U.today() ? 'Сьогодні' : rel ? `${rel}, ${U.fmtDate(day)}` : U.fmtDate(day, { weekday: true });
    html += `<section class="day"><div class="day-h"><span>${title}</span><span class="num">${dayNet ? fmtMoney(dayNet, s.currency, { sign: true }) : ''}</span></div>
      <div class="card day-card">${items.map((t) => txRow(t, showAcc)).join('')}</div></section>`;
    n += items.length;
  }
  return html;
}

function txRow(t, showAcc) {
  const a = acc(t.accountId);
  if (t.type === 'transfer') {
    const to = acc(t.toAccountId);
    const inc = ui.accountId && t.toAccountId === ui.accountId;
    const amount = inc ? t.toAmount ?? t.amount : t.amount;
    const cur = inc ? to?.currency : a?.currency;
    return `<button class="row" data-a="editTx" data-id="${t.id}">
      <span class="ico ui">${catSvg('transfer')}</span>
      <span class="mid"><div class="t1">${esc(a?.name ?? '?')} → ${esc(to?.name ?? '?')}</div><div class="t2">${esc(t.note || 'Переказ')}</div></span>
      <span class="amt num muted">${fmtMoney(amount, cur)}</span></button>`;
  }
  const c = cat(t.categoryId) ?? NO_CAT;
  const sub = [t.note, showAcc ? a?.name : null].filter(Boolean).map(esc).join(' · ');
  return `<button class="row" data-a="editTx" data-id="${t.id}" style="--c:${catColor(c)}">
    <span class="ico">${catIco(c)}</span>
    <span class="mid"><div class="t1">${esc(c.name)}${t.bankId?.startsWith('mono:') ? ' <span class="bank-tag" title="З monobank">mono</span>' : ''}${t.recurringId ? ` <span class="bank-tag rec-tag" title="Регулярний платіж" aria-label="Регулярний платіж">${ic('repeat')}</span>` : ''}</div>${sub ? `<div class="t2">${sub}</div>` : ''}</span>
    <span class="amt num ${t.type === 'expense' ? 'exp' : 'inc'}">${state.settings.hideAmounts ? '' : t.type === 'expense' ? '−' : '+'}${fmtMoney(t.amount, a?.currency ?? base())}</span></button>`;
}

// ---------- Бюджети ----------
// «Інші категорії» — решта загального бюджету на категорії без свого бюджету (Денис, 2026-12-07); стоїть одразу після загального.
function withRest(items) {
  const r = restBudget(items);
  if (!r) return items;
  const i = items.findIndex((b) => !b.categoryId);
  return [...items.slice(0, i + 1), r, ...items.slice(i + 1)];
}
const REST_NAME = 'Інші категорії';
// Бюджети категорій забрали весь загальний: не червоне «перевищено», а сіре пояснення (Денис, 2026-12-07)
function restNoRoom(b, cur, cls) {
  const more = -b.amount;
  const txt = more > 0 ? `Бюджети категорій більші за загальний на ${fmtMoney(more, cur)}` : 'Бюджети категорій розписали весь загальний';
  const spent = b.spent > 0 ? ` · поза ними витрачено ${fmtMoney(b.spent, cur)}` : '';
  return cls === 'budget'
    ? `<button class="budget rest-none" style="display:block;width:100%;text-align:left" data-a="editBudget" data-id="${b.id}">
        <div class="top-l"><span class="ico total rest">${ic('grid')}</span><span class="nm">${REST_NAME}<small>${txt}${spent}</small></span></div></button>`
    : `<button class="s-bud rest-none" data-a="editBudget" data-id="${b.id}" style="--c:var(--muted)"><span class="ico">${ic('grid')}</span>
        <span class="mid"><span class="t"><span class="n">${REST_NAME}</span></span><span class="sub">${txt}${spent}</span></span></button>`;
}

function viewBudgets() {
  const r = U.periodRange('month', ui.budgetAnchor);
  const items = budgetProgress({ budgets: state.budgets, txs: state.txs, accounts: state.accounts, start: r.start, end: r.end, base: base(), rates: rates() })
    .sort((a, b) => (a.categoryId ? 1 : 0) - (b.categoryId ? 1 : 0) || b.ratio - a.ratio);
  const all = withRest(items);
  const t = U.today();
  const isCur = t >= r.start && t <= r.end;
  const daysLeft = isCur ? U.parseISO(r.end).getDate() - U.parseISO(t).getDate() + 1 : 0;
  const cur = base();

  const body = items.length ? `<div class="card">${all.map((b) => {
    if (b.noRoom) return restNoRoom(b, cur, 'budget');
    const c = b.rest ? { name: REST_NAME, rest: true } : b.categoryId ? cat(b.categoryId) ?? NO_CAT : { name: 'Загальний бюджет', total: true };
    const pct = Math.min(b.ratio, 1) * 100;
    const over = b.ratio > 1, near = !over && b.ratio >= 0.85; // ≥ 85% — «Майже вичерпано» (аудит 2.6)
    const color = over ? 'var(--exp)' : near ? 'var(--warn)' : c.total || c.rest ? 'var(--accent)' : catColor(c);
    const perDay = isCur && b.left > 0 ? ` · ≈${fmtMoney(Math.floor(b.left / daysLeft), cur, { short: true })}/день` : '';
    return `<button class="budget ${over ? 'over-row' : ''}" style="display:block;width:100%;text-align:left;--c:${c.total || c.rest ? 'var(--accent)' : catColor(c)}" data-a="editBudget" data-id="${b.id}">
      <div class="top-l">${c.rest ? `<span class="ico total rest">${ic('grid')}</span>` : c.total ? `<span class="ico total">${ic('target')}</span>` : `<span class="ico">${catIco(c)}</span>`}<span class="nm">${esc(c.name)}${c.rest ? '<small>решта загального бюджету</small>' : ''}</span><span class="num">${fmtMoney(b.spent, cur).replace(/\s?[^\d\s−+]+$/, '')} з ${fmtMoney(b.amount, cur)}</span></div>
      <div class="bar"><i style="width:${pct}%;background:${color}"></i></div>
      <div class="meta"><span class="${near ? 'near' : ''}">${Math.round(b.ratio * 100)}%${near ? ' · Майже вичерпано' : ''}</span><span class="${b.left < 0 ? 'over' : ''}">${b.left < 0 ? `Перевищено на ${fmtMoney(-b.left, cur)}` : `Залишилось ${fmtMoney(b.left, cur)}${perDay}`}</span></div>
    </button>`;
  }).join('')}</div>` : `<div class="empty"><div class="e-ico">${ic('target')}</div>Бюджетів ще немає.<br>Задайте місячний ліміт на категорію або загальний — і стежте, скільки ще можна витратити.</div>`;

  return `${glassHeader({ left: glassNav('budgetShift', `<span class="pill-mid">${esc(r.label)}</span>`), right: glassBtn('editBudget', 'plus', 'Додати бюджет'), title: 'Бюджети' })}
    ${body}
    <div class="btns"><button class="btn ghost" data-a="editBudget">${ic('plus')} Додати бюджет</button></div>
    <p class="hint" style="padding:0 20px">Ліміти — на календарний місяць, у базовій валюті (${cur}), враховуються витрати з усіх рахунків.</p>`;
}

// ---------- Рахунки ----------
function viewAccounts() {
  const bal = accountBalances(state.accounts, state.txs);
  let total = 0;
  for (const a of accounts()) if (!a.excludeFromTotal) total += convert(bal.get(a.id), a.currency, base(), base(), rates());
  return `${glassHeader({ right: glassBtn('editAccount', 'plus', 'Додати рахунок'), title: 'Рахунки' })}
  <div class="card card-pad"><div class="muted" style="font-size:14px">Усього</div><div class="num" style="font-size:30px;font-weight:700">${fmtMoney(total, base())}</div></div>
  <div class="card">${accounts().map((a) => {
    const b = bal.get(a.id);
    const other = a.currency !== base() ? `<small>≈ ${fmtMoney(convert(b, a.currency, base(), base(), rates()), base())}</small>` : '';
    return `<div class="row tap" style="--c:${a.color}" data-a="editAccount" data-id="${a.id}">
      <span class="ico">${a.icon}</span>
      <span class="mid"><div class="t1">${esc(a.name)}</div><div class="t2">${a.currency}${a.excludeFromTotal ? ' · не в загальному балансі' : ''}</div></span>
      <span class="amt num ${b < 0 ? 'exp' : ''}">${fmtMoney(b, a.currency)}${other}</span></div>`;
  }).join('')}</div>
  <div class="btns">
    <button class="btn ghost" data-a="transfer">${ic('swap')} Переказ</button>
    <button class="btn ghost" data-a="editAccount">${ic('plus')} Рахунок</button>
  </div>`;
}

// ---------- Шторки ----------
const sheets = [];

function openSheet({ render: r, full = false, cls = '', onClose }) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="backdrop" data-a="closeSheet"></div><div class="sheet ${full ? 'full' : ''} ${cls}"></div>`;
  document.body.appendChild(wrap);
  const sh = { wrap, el: wrap.querySelector('.sheet'), render: r, onClose };
  sheets.push(sh);
  refreshSheet(sh);
  void wrap.offsetHeight; // примусовий reflow, щоб спрацювала анімація появи
  wrap.classList.add('in');
  document.body.style.overflow = 'hidden';
  return sh;
}

function refreshSheet(sh = sheets[sheets.length - 1]) {
  if (!sh) return;
  const b = sh.el.querySelector('.sheet-b');
  const scroll = b?.scrollTop ?? 0;
  sh.el.innerHTML = sh.render();
  const nb = sh.el.querySelector('.sheet-b');
  if (nb) nb.scrollTop = scroll;
}

function closeSheet() {
  const sh = sheets.pop();
  if (!sh) return;
  sh.wrap.classList.remove('in');
  sh.wrap.style.pointerEvents = 'none';
  setTimeout(() => sh.wrap.remove(), 260);
  if (!sheets.length) document.body.style.overflow = '';
  sh.onClose?.();
  if (!sheets.length && ui.tab === 'home') fitHome();
}

const sheetHead = (title, right = '') => `<div class="grabber"></div><div class="sheet-h">
  <button class="icon-btn" data-a="closeSheet" aria-label="Закрити">${ic('x')}</button>
  <div class="ttl">${title}</div><div style="width:44px;display:flex;justify-content:flex-end">${right}</div></div>`;

let toastTimer;
function toast(msg, action) {
  const el = $('#toast');
  el.replaceChildren();
  const span = document.createElement('span');
  for (const part of Array.isArray(msg) ? msg : [msg]) {
    if (typeof part === 'string') span.append(part);
    else { const i = document.createElement('b'); i.className = part.cls; i.textContent = part.text; span.append(i); }
  }
  el.append(span);
  if (action) {
    const b = document.createElement('button');
    b.dataset.a = 'toastAction'; b.textContent = action.label;
    el.append(b);
  }
  el._action = action?.fn;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), action ? 5000 : 2200);
}

// ---------- Редактор операції ----------
let ed = null;

function openEditor({ type = 'expense', categoryId = null, tx = null, preset = null } = {}) {
  if (!accounts().length) { toast('Спочатку створіть рахунок'); return; }
  const defAcc = ui.accountId ?? state.settings.lastAccountId;
  ed = tx ? {
    id: tx.id, orig: tx, type: tx.type, expr: String(U.fromMinor(tx.amount)).replace('.', ','), categoryId: tx.categoryId,
    accountId: tx.accountId, date: tx.date, note: tx.note ?? '', step: 'amount',
  } : {
    id: null, type, expr: '', categoryId, accountId: acc(defAcc) && !acc(defAcc).archived ? defAcc : accounts()[0].id,
    date: ui.period.kind === 'day' && ui.period.anchor !== U.today() ? ui.period.anchor : U.today(), note: '', step: 'amount',
  };
  if (preset && !tx) Object.assign(ed, preset); // «Змінити суму» з картки «До сплати»: expr, note, date, accountId, rec
  openSheet({ render: renderEditor, full: true, cls: 'ed-sheet', onClose: () => { ed = null; } });
}

function edValue() { return U.calcExpr(ed.expr); }

// Нова витрата — шторка «Скло»: закрити · Витрата|Дохід · ✓; чип категорії, сума 64px, «Сьогодні»/«Коментар»,
// «Часто цього місяця» (4 найчастіші + «Усі»), клавіші-капсули, «Зберегти · N ₴».
function renderEditor() {
  if (ed.step === 'category') return renderCatStep();
  const a = acc(ed.accountId);
  const c = ed.categoryId ? cat(ed.categoryId) : null;
  const hasOp = /[+\-−×÷*/]/.test(ed.expr.replace(/^-/, ''));
  const v = edValue();
  const rel = U.relDay(ed.date);
  const k = (label, key, cls = '', aria = '') => `<button class="${cls}" data-a="key" data-k="${key}" ${aria ? `aria-label="${aria}"` : ''}>${label}</button>`;
  // найчастіші категорії цього місяця (порядок фіксуємо при відкритті, щоб не стрибав під пальцем)
  if (!ed.quick || ed.quickType !== ed.type) {
    ed.quick = categoryOrder(catsOf(ed.type), state.txs, { type: ed.type, today: U.today() }).slice(0, 4).map((x) => x.id);
    ed.quickType = ed.type;
  }
  const quick = ed.quick.map((id) => cat(id)).filter(Boolean);
  const ok = Number.isFinite(v) && v > 0;
  const sugg = edSuggestHtml();
  return `<div class="ed ${ed.type} ${sugg ? 'has-suggest' : ''}">
    <div class="grabber"></div>
    <div class="ed-bar">
      <button class="icon-btn glass" data-a="closeSheet" aria-label="Закрити">${ic('x')}</button>
      <div class="ed-types" role="tablist" aria-label="Тип операції">
        <button role="tab" aria-selected="${ed.type === 'expense'}" class="${ed.type === 'expense' ? 'on' : ''}" data-a="edType" data-type="expense">Витрата</button>
        <button role="tab" aria-selected="${ed.type === 'income'}" class="${ed.type === 'income' ? 'on' : ''}" data-a="edType" data-type="income">Дохід</button>
      </div>
      <button class="icon-btn ed-ok" data-a="edOk" aria-label="Зберегти">${ic('check')}</button>
    </div>
    <div class="ed-main">
      ${c ? `<button class="ed-cat" data-a="edPickCat" style="--c:${catColor(c)}"><span class="dot">${catIco(c)}</span><span class="n">${esc(c.name)}</span>${ic('chevD')}</button>`
    : `<button class="ed-cat none" data-a="edPickCat"><span class="n">Обрати категорію</span>${ic('chevD')}</button>`}
      <div class="ed-amount" id="ed-amount">${edAmountHtml(hasOp, v, a)}</div>
      <div id="ed-suggest">${sugg}</div>
      <div class="ed-chips">
        <label class="chip">${ic('cal')} ${rel ?? U.fmtDate(ed.date)}<input type="date" value="${ed.date}" data-in="edDate" max="2100-12-31"></label>
        <label class="chip note-chip">${ic('note')}<input type="text" placeholder="Коментар" aria-label="Коментар" value="${esc(ed.note)}" data-in="edNote" enterkeyhint="done" maxlength="200" size="${Math.max(8, Math.min(18, ed.note.length + 1))}"></label>
        ${multi() ? `<button class="chip" data-a="edPickAcc">${a.icon} ${esc(a.name)}</button>` : ''}
        ${ed.id && !ed.orig?.recurringId ? `<button class="chip" data-a="recFromTx">${ic('repeat')} Зробити регулярною</button>` : ''}
        ${ed.id ? `<button class="chip" data-a="edDelete">${ic('trash')} Видалити</button>` : ''}
      </div>
    </div>
    ${quick.length ? `<div class="ed-quick">
      <div class="lbl">Часто цього місяця</div>
      <div class="row5">${quick.map((q) => `<button class="${q.id === ed.categoryId ? 'on' : ''}" style="--c:${catColor(q)}" data-a="edQuick" data-id="${q.id}" aria-pressed="${q.id === ed.categoryId}"><span class="ico">${catIco(q)}</span><span class="n">${esc(q.name)}</span></button>`).join('')}
        <button data-a="edPickCat" style="--c:var(--muted)"><span class="ico">${ic('grid')}</span><span class="n">Усі</span></button></div>
    </div>` : ''}
    <div class="keypad">
      ${k('1', '1')}${k('2', '2')}${k('3', '3')}${k(ic('back'), 'back', 'op', 'Стерти')}
      ${k('4', '4')}${k('5', '5')}${k('6', '6')}${k('+', '+', 'op', 'Додати')}
      ${k('7', '7')}${k('8', '8')}${k('9', '9')}${k('−', '−', 'op', 'Відняти')}
      ${k('000', '000', 'k000', 'Три нулі')}${k('0', '0')}${k('×', '×', 'op', 'Помножити')}${k('÷', '÷', 'op', 'Поділити')}
    </div>
    <button class="ok-btn" data-a="edOk" id="ed-save">${edSaveLabel(c, ok, v, a)}</button>
  </div>`;
}
// P1: «Схоже на ‹іконка› Продукти» — категорія з історії за таким самим коментарем. Лише пропозиція: дотик обирає, мовчки не підставляємо.
function edSuggestHtml() {
  if (!ed?.note) return '';
  const id = suggestCategory(state.txs, { note: ed.note, type: ed.type });
  const c = id && id !== ed.categoryId ? cat(id) : null;
  if (!c || c.archived) return '';
  return `<button class="ed-suggest" data-a="edSuggest" data-id="${c.id}" style="--c:${catColor(c)}">Схоже на <span class="ico">${catIco(c)}</span><b>${esc(c.name)}</b></button>`;
}
let suggestT = 0;
function updateEdSuggest() {
  clearTimeout(suggestT);
  suggestT = setTimeout(() => {
    const el = $('#ed-suggest');
    if (!el || !ed) return;
    el.innerHTML = edSuggestHtml();
    el.closest('.ed')?.classList.toggle('has-suggest', !!el.innerHTML); // на невисоких екранах — без «Часто», щоб нічого не зсувалось
  }, 150);
}
const edSaveLabel = (c, ok, v, a) => !c ? `Обрати категорію ${ic('arrowR')}` : `Зберегти${ok ? ` · <span class="num">${edMoney(U.toMinor(v), a.currency)}</span>` : ''}`;

function edAmountHtml(hasOp, v, a) {
  const val = Number.isFinite(v) ? edMoney(U.toMinor(v), a.currency) : fmtMoney(0, a.currency, { reveal: true });
  // «245 ▍₴»: число, курсор brand, знак валюти другорядним
  const m = val.match(/^(.*?)\s*([^\d\s.,−-]+)$/);
  return `<div class="expr num">${hasOp ? esc(ed.expr) + ' =' : ''}</div>
    <div class="val num ${ed.expr ? '' : 'zero'}">${m ? `${esc(m[1])}<i class="caret"></i><span class="cur">${esc(m[2])}</span>` : esc(val)}</div>`;
}

// У редакторі копійки показуємо лише якщо вони справді є (напр. при редагуванні імпортованої операції).
// У редакторі сума, яку набираєш, видна завжди (reveal); для тостів — reveal = false, тоді діє «Сховати суми».
const edMoney = (m, cur, reveal = true) => (!reveal && state.settings.hideAmounts ? fmtMoney(m, cur) : m % 100 ? U.fmtMoney(m, cur) : fmtMoney(m, cur, { reveal: true }));

function updateEdAmount() {
  const el = $('#ed-amount');
  if (!el) return refreshSheet();
  const hasOp = /[+\-−×÷*/]/.test(ed.expr.replace(/^-/, ''));
  const v = edValue(), a = acc(ed.accountId);
  el.innerHTML = edAmountHtml(hasOp, v, a);
  const sv = $('#ed-save');
  if (sv) sv.innerHTML = edSaveLabel(ed.categoryId ? cat(ed.categoryId) : null, Number.isFinite(v) && v > 0, v, a);
}

function edKey(k) {
  if (!ed) return;
  const ops = '+−×÷';
  // «Змінити суму»: перша цифра замінює підставлену суму, оператор — продовжує вираз
  if (ed.fresh) { ed.fresh = false; if (k !== 'back' && !ops.includes(k)) ed.expr = ''; }
  let e = ed.expr;
  if (k === 'back') e = e.slice(0, -1);
  else if (ops.includes(k)) {
    if (!e) return;
    e = ops.includes(e.slice(-1)) || e.endsWith(',') ? e.slice(0, -1) + k : e + k;
  } else if (k === '000') {
    const last = e.split(/[+−×÷]/).pop();
    if (last === '' || last === '0' || last.includes(',') || last.length + 3 > 10) return;
    e += '000';
  } else if (k === ',') {
    const last = e.split(/[+−×÷]/).pop();
    if (last.includes(',')) return;
    e += last === '' ? '0,' : ',';
  } else {
    const last = e.split(/[+−×÷]/).pop();
    if (last.includes(',') && last.split(',')[1].length >= 2) return;
    if (last.replace(',', '').length >= 10) return;
    e = last === '0' ? e.slice(0, -1) + k : e + k;
  }
  ed.expr = e;
  updateEdAmount();
}

function renderCatStep() {
  // Порядок за частотою рахуємо один раз при відкритті сітки — під пальцем він не змінюється.
  if (!ed.catOrder || ed.catOrderType !== ed.type) {
    ed.catOrder = categoryOrder(catsOf(ed.type), state.txs, { type: ed.type, today: U.today() }).map((c) => c.id);
    ed.catOrderType = ed.type;
  }
  const pos = (c) => { const i = ed.catOrder.indexOf(c.id); return i < 0 ? 1e6 : i; }; // нові — в кінці, перед «Нова»
  const cats = [...catsOf(ed.type)].sort((a, b) => pos(a) - pos(b));
  const v = edValue(), a = acc(ed.accountId);
  // Сума видна перед останнім тапом (тап по плитці одразу записує) — аудит №2, N6
  const sum = Number.isFinite(v) && v > 0 ? ` · <span class="num ${ed.type === 'expense' ? 'exp' : 'inc'}">${ed.type === 'expense' ? '−' : '+'}${edMoney(U.toMinor(v), a.currency)}</span>` : '';
  return `${sheetHead((ed.type === 'expense' ? 'Категорія витрати' : 'Категорія доходу') + sum)}
  <div class="sheet-b"><div class="cat-grid">
    ${cats.map((c) => `<button class="cat-tile ${c.id === ed.categoryId ? 'sel' : ''}" style="--c:${catColor(c)}" data-a="edCat" data-id="${c.id}"><span class="ico">${catIco(c)}</span><span>${esc(c.name)}</span></button>`).join('')}
    <button class="cat-tile add" data-a="editCategory" data-type="${ed.type}"><span class="ico">${ic('plus')}</span><span>Нова</span></button>
  </div></div>`;
}

// P1: після запису витрати — попередження, якщо бюджет місяця операції перетнув 85 % або 100 %.
// Пріоритет — бюджет категорії; загальний — лише коли категорійного немає. Повертає частини тексту для тосту або null.
function budgetWarn(t, orig) {
  const r = U.periodRange('month', t.date);
  const own = state.budgets.find((b) => b.categoryId === t.categoryId);
  const b = own ?? state.budgets.find((x) => !x.categoryId);
  if (!b) return null;
  const others = state.txs.filter((x) => x.id !== t.id);
  const spentOf = (list) => budgetProgress({ budgets: [b], txs: list, accounts: state.accounts, start: r.start, end: r.end, base: base(), rates: rates() })[0].spent;
  const before = spentOf(others), after = spentOf([...others, t]);
  const kind = budgetCrossing({ before, after, limit: b.amount });
  if (!kind) return null;
  const name = own ? (cat(b.categoryId)?.name ?? 'Бюджет') : 'Загальний бюджет';
  const cur = base();
  if (kind === 'over') return [`${name}: `, { text: `перевищено на ${fmtMoney(after - b.amount, cur)}`, cls: 'warn' }];
  const da = dailyAllowance({ limit: b.amount, spent: after, today: U.today(), monthEnd: r.end });
  return [`${name}: `, { text: `${Math.round((after / b.amount) * 100)} %`, cls: 'warn' },
    ` · ще ${fmtMoney(b.amount - after, cur)}${da ? ` на ${da.daysLeft} ${plural(da.daysLeft, 'день', 'дні', 'днів')}` : ''}`];
}

async function saveEditor() {
  const v = edValue();
  if (!(v > 0)) {
    $('#ed-amount')?.classList.add('shake'); // лише похитування, без тосту (DS Keypad)
    setTimeout(() => $('#ed-amount')?.classList.remove('shake'), 300);
    return;
  }
  if (!ed.categoryId || cat(ed.categoryId)?.type !== ed.type) {
    ed.step = 'category'; ed.pending = true; refreshSheet(); return;
  }
  const t = {
    ...(ed.orig ?? {}), id: ed.id ?? U.uid(), type: ed.type, amount: U.toMinor(v), accountId: ed.accountId,
    categoryId: ed.categoryId, date: ed.date, note: ed.note.trim(), createdAt: ed.orig?.createdAt ?? Date.now(),
  };
  delete t.toAccountId; delete t.toAmount;
  const rec = ed.rec && recById(ed.rec.id);
  if (rec) t.recurringId = rec.id;
  const warn = t.type === 'expense' ? budgetWarn(t, ed.orig) : null; // P1: «до» — без старої версії, «після» — з новою
  await put('txs', t);
  if (rec && (!rec.lastDate || ed.rec.date > rec.lastDate)) await put('recurring', { ...rec, lastDate: ed.rec.date });
  if (!ed.id) { state.settings.lastAccountId = ed.accountId; saveSettings(); }
  const c = cat(t.categoryId);
  const isNew = !ed.id;
  closeSheet();
  render();
  toast(warn ?? `${c.name}: ${state.settings.hideAmounts ? '' : t.type === 'expense' ? '−' : '+'}${edMoney(t.amount, acc(t.accountId).currency, false)}${isNew ? '' : ' · збережено'}`, { label: 'Підсумок', fn: () => openSummary() });
  persistStorage();
}

async function deleteTx(id) {
  const t = state.txs.find((x) => x.id === id);
  if (!t) return;
  await remove('txs', id);
  render();
  toast('Операцію видалено', { label: 'Повернути', fn: async () => { await put('txs', t); render(); } });
}

// ---------- Вибір рахунку / періоду ----------
function pickAccountSheet({ title = 'Рахунок', allowAll = false, selected, onPick }) {
  const bal = accountBalances(state.accounts, state.txs);
  openSheet({
    render: () => `${sheetHead(title)}<div class="sheet-b"><div class="card" style="margin-top:4px">
      ${allowAll ? `<button class="row" data-a="pickAcc" data-id=""><span class="ico" style="--c:var(--accent-soft)">💼</span><span class="mid"><div class="t1">Усі рахунки</div></span>${!selected ? ic('check') : ''}</button>` : ''}
      ${accounts().map((a) => `<button class="row" data-a="pickAcc" data-id="${a.id}" style="--c:${a.color}"><span class="ico">${a.icon}</span>
        <span class="mid"><div class="t1">${esc(a.name)}</div><div class="t2 num">${fmtMoney(bal.get(a.id), a.currency)}</div></span>${selected === a.id ? ic('check') : ''}</button>`).join('')}
    </div></div>`,
  });
  pickAccCb = onPick;
}
let pickAccCb = null;

function pickPeriodSheet() {
  const p = ui.period;
  const custom = p.custom ?? { start: U.periodRange('month', U.today()).start, end: U.today() };
  openSheet({
    render: () => `${sheetHead('Період')}<div class="sheet-b"><div class="card" style="margin-top:4px">
      ${U.PERIODS.filter(([k]) => k !== 'custom').map(([k, l]) => `<button class="row" data-a="setPeriod" data-kind="${k}"><span class="mid"><div class="t1">${l}</div></span>${p.kind === k ? ic('check') : ''}</button>`).join('')}
      <button class="row" data-a="goToday"><span class="mid"><div class="t1">Повернутись до сьогодні</div></span></button>
    </div>
    <div class="section-t">Довільний інтервал</div>
    <div class="form"><div class="two">
      <div class="field"><label>З</label><input type="date" id="pc-start" value="${custom.start}"></div>
      <div class="field"><label>По</label><input type="date" id="pc-end" value="${custom.end}"></div>
    </div><button class="btn block" data-a="setCustom">Показати інтервал</button></div></div>`,
  });
}

// ---------- Переказ ----------
let tr = null;

function openTransfer(tx = null) {
  const accs = accounts();
  if (accs.length < 2) { toast('Для переказу потрібно щонайменше 2 рахунки'); return; }
  tr = tx ? { id: tx.id, orig: tx, from: tx.accountId, to: tx.toAccountId, amount: U.fromMinor(tx.amount), toAmount: U.fromMinor(tx.toAmount ?? tx.amount), date: tx.date, note: tx.note ?? '', toTouched: true }
    : { id: null, from: accs[0].id, to: accs[1].id, amount: '', toAmount: '', date: U.today(), note: '', toTouched: false };
  openSheet({ render: renderTransfer, onClose: () => { tr = null; } });
}

function renderTransfer() {
  const f = acc(tr.from), t = acc(tr.to);
  const diff = f && t && f.currency !== t.currency;
  const opts = (sel) => accounts().map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${a.icon} ${esc(a.name)} (${a.currency})</option>`).join('');
  return `${sheetHead(tr.id ? 'Переказ' : 'Новий переказ', tr.id ? `<button class="icon-btn" data-a="trDelete" aria-label="Видалити">${ic('trash')}</button>` : '')}
  <div class="sheet-b"><div class="form">
    <div class="field"><label>З рахунку</label><select data-in="trFrom">${opts(tr.from)}</select></div>
    <div class="field"><label>На рахунок</label><select data-in="trTo">${opts(tr.to)}</select></div>
    <div class="${diff ? 'two' : ''}">
      <div class="field"><label>Сума${diff ? `, ${f.currency}` : ''}</label><input inputmode="decimal" data-in="trAmount" value="${tr.amount === '' ? '' : String(tr.amount).replace('.', ',')}" placeholder="0,00"></div>
      ${diff ? `<div class="field"><label>Зараховано, ${t.currency}</label><input inputmode="decimal" data-in="trToAmount" id="tr-to" value="${tr.toAmount === '' ? '' : String(tr.toAmount).replace('.', ',')}" placeholder="0,00"></div>` : ''}
    </div>
    ${diff ? `<p class="hint" style="margin-top:-8px">Сума зарахування рахується за курсом із налаштувань, можна змінити вручну.</p>` : ''}
    <div class="field"><label>Дата</label><input type="date" data-in="trDate" value="${tr.date}"></div>
    <div class="field"><label>Нотатка</label><input type="text" data-in="trNote" value="${esc(tr.note)}" maxlength="200"></div>
    <button class="btn block" data-a="trSave">${ic('check')} Зберегти</button>
  </div></div>`;
}

function trAutoTo() {
  const f = acc(tr.from), t = acc(tr.to);
  if (!f || !t || f.currency === t.currency || tr.toTouched) return;
  const v = U.calcExpr(String(tr.amount));
  tr.toAmount = v > 0 ? U.fromMinor(convert(U.toMinor(v), f.currency, t.currency, base(), rates())) : '';
  const el = $('#tr-to');
  if (el) el.value = tr.toAmount === '' ? '' : String(tr.toAmount).replace('.', ',');
}

async function saveTransfer() {
  const num = (x) => U.calcExpr(String(x));
  const amount = num(tr.amount);
  if (tr.from === tr.to) return toast('Оберіть різні рахунки');
  if (!(amount > 0)) return toast('Введіть суму');
  const f = acc(tr.from), t = acc(tr.to);
  const toAmount = f.currency === t.currency ? amount : num(tr.toAmount);
  if (!(toAmount > 0)) return toast('Введіть суму зарахування');
  const rec = {
    ...(tr.orig ?? {}), id: tr.id ?? U.uid(), type: 'transfer', amount: U.toMinor(amount), accountId: tr.from, toAccountId: tr.to,
    toAmount: U.toMinor(toAmount), date: tr.date || U.today(), note: tr.note.trim(), createdAt: tr.orig?.createdAt ?? Date.now(),
  };
  delete rec.categoryId;
  await put('txs', rec);
  closeSheet();
  render();
  toast(`${f.name} → ${t.name}: ${fmtMoney(rec.amount, f.currency)}`);
}

// ---------- Рахунок: редагування ----------
const ACC_ICONS = ['👛', '💳', '🏦', '💵', '💶', '🪙', '🐷', '💰', '📈', '🏠', '🚗', '🎁', '🧳', '🛡️', '💎', '🧾'];

let accEd = null;
function openAccountEditor(id) {
  const a = id ? acc(id) : null;
  accEd = a ? { ...a, initial: U.fromMinor(a.initialBalance || 0) } : {
    id: null, name: '', icon: '💳', currency: base(), initial: 0, color: U.PALETTE[(state.accounts.length * 5) % U.PALETTE.length], excludeFromTotal: false,
  };
  openSheet({ render: renderAccEditor, onClose: () => { accEd = null; } });
}

function renderAccEditor() {
  const e = accEd;
  const nTx = e.id ? state.txs.filter((t) => t.accountId === e.id || t.toAccountId === e.id).length : 0;
  return `${sheetHead(e.id ? 'Рахунок' : 'Новий рахунок')}
  <div class="sheet-b"><div class="form">
    <div class="field"><label>Назва</label><input type="text" data-in="accName" value="${esc(e.name)}" placeholder="Напр. Монобанк" maxlength="40"></div>
    <div class="two">
      <div class="field"><label>Валюта</label><select data-in="accCur" ${nTx ? 'disabled' : ''}>${U.CURRENCIES.map((c) => `<option ${c === e.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
      <div class="field"><label>Початковий баланс</label><input inputmode="decimal" data-in="accInit" value="${String(e.initial).replace('.', ',')}"></div>
    </div>
    <div class="field"><label>Іконка</label><div class="emoji-grid">${ACC_ICONS.map((x) => `<button class="${x === e.icon ? 'sel' : ''}" data-a="accIcon" data-v="${x}">${x}</button>`).join('')}</div></div>
    <div class="field"><label>Колір</label><div class="color-grid">${U.PALETTE.slice(0, 12).map((c) => `<button class="${c === e.color ? 'sel' : ''}" style="--c:${c}" data-a="accColor" data-v="${c}" aria-label="${c}"></button>`).join('')}</div></div>
    ${nTx ? '<p class="hint" style="margin-top:-8px">Валюту не можна змінити, поки на рахунку є операції.</p>' : ''}
    <label class="check"><input type="checkbox" data-in="accExcl" ${e.excludeFromTotal ? 'checked' : ''}> Не враховувати в загальному балансі</label>
    <button class="btn block" data-a="accSave">${ic('check')} Зберегти</button>
    ${e.id ? `<button class="btn block ghost" data-a="accShow">Показати операції рахунку</button>
      <button class="btn block danger" data-a="accDelete">${ic('trash')} Видалити рахунок${nTx ? ` і ${nTx} операцій` : ''}</button>` : ''}
  </div></div>`;
}

async function saveAccount() {
  const e = accEd;
  if (!e.name.trim()) return toast('Введіть назву рахунку');
  const init = U.calcExpr(String(e.initial || 0));
  const rec = {
    ...(e.id ? acc(e.id) : { order: state.accounts.length }), id: e.id ?? U.uid(), name: e.name.trim(), icon: e.icon, currency: e.currency,
    initialBalance: Number.isFinite(init) ? U.toMinor(init) : 0, color: e.color, excludeFromTotal: !!e.excludeFromTotal,
  };
  ensureRate(rec.currency);
  await put('accounts', rec);
  closeSheet();
  render();
}

const DEFAULT_RATES = { USD: 45.5, EUR: 51, PLN: 12, GBP: 59, CHF: 54, CZK: 2.05 };

function ensureRate(cur) {
  if (cur !== base() && !rates()[cur]) {
    rates()[cur] = DEFAULT_RATES[cur] ?? 1;
    saveSettings();
    toast(`Додано валюту ${cur} — перевірте курс у налаштуваннях`);
  }
}

// ---------- Категорії ----------
let catEd = null;
function openCategoryEditor({ id, type = 'expense' } = {}) {
  const c = id ? cat(id) : null;
  catEd = c ? { ...c, icon: catKey(c), color: U.CAT_HEX[Math.max(catColorIdx(c), 0)] }
    : { id: null, name: '', icon: type === 'income' ? 'coins' : 'uncategorized', type, color: freeColor(type), autoIcon: true };
  openSheet({ render: renderCatEditor, onClose: () => { catEd = null; } });
}

// Колір нової категорії: перший cat-01…14, не зайнятий категоріями того ж типу; якщо всі зайняті — найрідший (аудит №2, N2).
function freeColor(type) {
  const n = U.CAT_HEX.map(() => 0);
  for (const c of catsOf(type)) { const i = catColorIdx(c); if (i >= 0) n[i]++; }
  return U.CAT_HEX[n.indexOf(Math.min(...n))];
}
// Іконка нової категорії підбирається за назвою під час набору, поки її не обрали вручну (аудит №2, N3).
function autoIcon(e, sh) {
  if (!e.autoIcon) return;
  const g = NAME_KEY.find(([re]) => re.test(e.name));
  e.icon = g ? g[1] : e.type === 'income' ? 'coins' : 'uncategorized';
  const tile = sh?.querySelector('.cat-tile .ico');
  if (tile) tile.innerHTML = catSvg(e.icon);
  sh?.querySelectorAll('.icon-grid button').forEach((b) => b.classList.toggle('sel', b.dataset.v === e.icon));
}

function renderCatEditor() {
  const e = catEd;
  const used = e.id ? state.txs.filter((t) => t.categoryId === e.id).length : 0;
  const others = state.categories.filter((c) => c.type === e.type && c.id !== e.id);
  return `${sheetHead(e.id ? 'Категорія' : 'Нова категорія')}
  <div class="sheet-b"><div class="form">
    <div style="display:flex;justify-content:center"><span class="cat-tile" style="--c:${catColor(e)}"><span class="ico" style="width:72px;height:72px">${catIco(e)}</span></span></div>
    ${e.id ? '' : `<div class="seg" style="margin:0"><button class="${e.type === 'expense' ? 'on' : ''}" data-a="catType" data-v="expense">Витрата</button><button class="${e.type === 'income' ? 'on' : ''}" data-a="catType" data-v="income">Дохід</button></div>`}
    <div class="field"><label>Назва</label><input type="text" data-in="catName" value="${esc(e.name)}" placeholder="Напр. Кава" maxlength="30"></div>
    <div class="field"><label>Іконка</label>
      <div class="icon-grid">${PICK_ICONS.map((k) => `<button class="${k === catKey(e) ? 'sel' : ''}" data-a="catIconPick" data-v="${k}" aria-label="${k}">${catSvg(k)}</button>`).join('')}</div></div>
    <div class="field"><label>Колір</label><div class="color-grid">${U.CAT_HEX.map((h, i) => `<button class="${i === catColorIdx(e) ? 'sel' : ''}" style="--c:var(--cat-${String(i + 1).padStart(2, '0')})" data-a="catColor" data-v="${h}" aria-label="Колір ${i + 1}"></button>`).join('')}</div></div>
    <button class="btn block" data-a="catSave">${ic('check')} Зберегти</button>
    ${e.id ? `<div class="field" style="margin-top:8px"><label>Видалення${used ? ` · ${used} операцій` : ''}</label>
      ${used && others.length ? `<select id="cat-move">${others.map((c) => `<option value="${c.id}">Перенести операції в: ${esc(c.name)}</option>`).join('')}<option value="">Видалити операції разом із категорією</option></select>` : ''}
      <button class="btn block danger" style="margin-top:8px" data-a="catDelete">${ic('trash')} Видалити категорію</button></div>` : ''}
  </div></div>`;
}

async function saveCategory() {
  const e = catEd;
  if (!e.name.trim()) return toast('Введіть назву категорії');
  const rec = { ...(e.id ? cat(e.id) : { order: catsOf(e.type).length }), id: e.id ?? U.uid(), name: e.name.trim(), icon: U.cleanIcon(e.icon), type: e.type, color: U.cleanColor(e.color) };
  await put('categories', rec);
  const fromEditor = ed && ed.step === 'category' && !e.id;
  closeSheet();
  if (fromEditor && rec.type === ed.type) {
    // Нова категорія з сітки вибору: якщо сума вже введена — одразу записуємо операцію (аудит 2.4)
    ed.categoryId = rec.id; ed.step = 'amount';
    if (ed.pending && edValue() > 0) return saveEditor();
  }
  refreshSheet();
  render();
}

async function deleteCategory() {
  const e = catEd;
  const used = state.txs.filter((t) => t.categoryId === e.id);
  const moveTo = $('#cat-move')?.value;
  const msg = used.length ? (moveTo ? `Перенести ${used.length} операцій в «${cat(moveTo).name}» і видалити «${e.name}»?` : `Видалити «${e.name}» разом із ${used.length} операціями?`) : `Видалити категорію «${e.name}»?`;
  if (!confirm(msg)) return;
  if (used.length) {
    if (moveTo) {
      const moved = used.map((t) => ({ ...t, categoryId: moveTo }));
      await putMany('txs', moved);
      const byId = new Map(moved.map((t) => [t.id, t]));
      state.txs = state.txs.map((t) => byId.get(t.id) ?? t);
    } else await removeMany('txs', used.map((t) => t.id));
  }
  const b = state.budgets.filter((x) => x.categoryId === e.id);
  if (b.length) await removeMany('budgets', b.map((x) => x.id));
  await remove('categories', e.id);
  closeSheet();
  refreshSheet();
  render();
  toast('Категорію видалено');
}

function categoriesSheet() {
  openSheet({
    full: true,
    render: () => {
      const list = state.categories.filter((c) => c.type === ui.catTab);
      return `${sheetHead('Категорії', `<button class="icon-btn" data-a="editCategory" data-type="${ui.catTab}" aria-label="Додати">${ic('plus')}</button>`)}
      <div class="seg"><button class="${ui.catTab === 'expense' ? 'on' : ''}" data-a="catTab" data-v="expense">Витрати</button><button class="${ui.catTab === 'income' ? 'on' : ''}" data-a="catTab" data-v="income">Доходи</button></div>
      <div class="sheet-b"><div class="card">${list.map((c, i) => `<div class="row" style="--c:${catColor(c)}">
        <span class="ico">${catIco(c)}</span><button class="mid" style="text-align:left" data-a="editCategory" data-id="${c.id}"><div class="t1">${esc(c.name)}</div></button>
        <button class="icon-btn" data-a="catMove" data-id="${c.id}" data-dir="-1" ${i === 0 ? 'disabled style="opacity:.25"' : ''} aria-label="Вгору">${ic('chevU')}</button>
        <button class="icon-btn" data-a="catMove" data-id="${c.id}" data-dir="1" ${i === list.length - 1 ? 'disabled style="opacity:.25"' : ''} aria-label="Вниз">${ic('chevD')}</button>
      </div>`).join('')}</div>
      <p class="hint" style="padding:0 20px">${ui.catTab === 'expense' ? 'Перші 14 стоять навколо кільця на «Огляді» (решта — через «Ще»). Дотик до кола — швидко додати витрату.' : ''} Стрілками змінюється порядок.</p></div>`;
    },
  });
}

async function moveCategory(id, dir) {
  const list = state.categories.filter((c) => c.type === ui.catTab);
  const i = list.findIndex((c) => c.id === id), j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  list.forEach((c, k) => { c.order = k; });
  await putMany('categories', list);
  sortAll();
  refreshSheet();
  render();
}

// ---------- Бюджет: редагування ----------
let bEd = null;
function openBudgetEditor(id) {
  const b = id ? state.budgets.find((x) => x.id === id) : null;
  const usedCats = new Set(state.budgets.map((x) => x.categoryId ?? '__total'));
  const free = [{ id: '', name: 'Загальний бюджет', icon: '🎯' }, ...catsOf('expense')].filter((c) => !usedCats.has(c.id || '__total'));
  if (!b && !free.length) return toast('Бюджети вже задано для всіх категорій');
  bEd = b ? { id: b.id, categoryId: b.categoryId ?? '', amount: U.fromMinor(b.amount) } : { id: null, categoryId: free[0].id, amount: '' };
  openSheet({
    render: () => {
      const options = b ? [b.categoryId ? cat(b.categoryId) ?? NO_CAT : { id: '', name: 'Загальний бюджет', icon: '🎯' }] : free;
      return `${sheetHead(b ? 'Бюджет' : 'Новий бюджет')}<div class="sheet-b"><div class="form">
        <div class="field"><label>Категорія</label><select data-in="bCat" ${b ? 'disabled' : ''}>${options.map((c) => `<option value="${c.id ?? ''}" ${(c.id ?? '') === bEd.categoryId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Ліміт на місяць, ${base()}</label><input inputmode="decimal" data-in="bAmount" value="${bEd.amount === '' ? '' : String(bEd.amount).replace('.', ',')}" placeholder="0"></div>
        <button class="btn block" data-a="bSave">${ic('check')} Зберегти</button>
        ${b ? `<button class="btn block danger" data-a="bDelete">${ic('trash')} Видалити бюджет</button>` : ''}
      </div></div>`;
    },
    onClose: () => { bEd = null; },
  });
}

// ---------- Налаштування ----------
function settingsSheet() {
  openSheet({
    full: true,
    render: () => {
      const s = state.settings;
      const usedCur = [...new Set([...state.accounts.map((a) => a.currency), ...Object.keys(s.rates)])].filter((c) => c !== s.baseCurrency);
      return `${sheetHead('Налаштування')}<div class="sheet-b">
      ${backupReminder()}
      <div class="section-t">Дані</div>
      <div class="card">
        <label class="row tap"><span class="ico ui">${ic('wallet')}</span><span class="mid"><div class="t1">Кілька рахунків</div><div class="t2">Готівка, картки, валюти, перекази</div></span><input type="checkbox" class="switch" data-in="multiAcc" ${multi() ? 'checked' : ''}></label>
        <label class="row tap"><span class="ico ui">${ic('eyeOff')}</span><span class="mid"><div class="t1">Сховати суми</div><div class="t2">Суми показуються як •••. Графіки й відсотки лишаються</div></span><input type="checkbox" class="switch" data-in="hideAmounts" ${state.settings.hideAmounts ? 'checked' : ''}></label>
        <button class="row" data-a="openRecurring"><span class="ico ui">${ic('repeat')}</span><span class="mid"><div class="t1">Регулярні платежі</div><div class="t2">${recSummary()}</div></span>${ic('chevR')}</button>
        <button class="row" data-a="openCategories"><span class="ico ui">${ic('grid')}</span><span class="mid"><div class="t1">Категорії</div><div class="t2">${catsOf('expense').length} витрат · ${catsOf('income').length} доходів</div></span>${ic('chevR')}</button>
        <button class="row" data-a="openImport"><span class="ico ui">${ic('import')}</span><span class="mid"><div class="t1">Імпорт з Monefy</div><div class="t2">CSV-файл з Monefy → Налаштування → Експорт</div></span>${ic('chevR')}</button>
      </div>
      <div class="section-t">Експерименти</div>
      <div class="card">
        <button class="row" data-a="openMono"><span class="ico ui">${ic('card')}</span><span class="mid"><div class="t1">Імпорт з monobank <span class="exp-badge">експеримент</span></div><div class="t2">${state.mono?.token ? (state.mono.lastSync ? `Останнє завантаження: ${U.fmtDate(new Date(state.mono.lastSync * 1000).toISOString().slice(0, 10))}` : 'Токен збережено') : 'Операції з картки за токеном'}</div></span>${ic('chevR')}</button>
      </div>
      <div class="section-t">Валюти</div>
      <div class="card"><div class="form" style="padding:14px 16px">
        <div class="field"><label>Базова валюта (загальний баланс, бюджети)</label><select data-in="baseCur">${U.CURRENCIES.map((c) => `<option ${c === s.baseCurrency ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        ${usedCur.length ? `<div class="field"><label>Курси: скільки ${s.baseCurrency} за 1 одиницю</label>
          <div class="two">${usedCur.map((c) => `<label class="rate-box"><b>${c}</b><input inputmode="decimal" data-in="rate" data-cur="${c}" value="${String(s.rates[c] ?? '').replace('.', ',')}"></label>`).join('')}</div>
          <p class="hint">${s.autoRates !== false ? `Оновлюються автоматично щодня за курсом НБУ${s.ratesDate ? ` (на ${U.fmtDate(s.ratesDate, { year: true })})` : ''}.` : 'Курс задано вручну — автооновлення вимкнено.'}</p></div>
          <button class="btn ghost block" data-a="nbuRates">${ic('refresh')} Оновити курси НБУ</button>` : ''}
      </div></div>
      <div class="section-t">Резервна копія</div>
      <div class="card">
        <button class="row" data-a="exportJson"><span class="ico ui">${ic('save')}</span><span class="mid"><div class="t1">Зберегти резервну копію</div><div class="t2">Усі дані в один JSON-файл</div></span>${ic('down')}</button>
        <label class="row tap"><span class="ico ui">${ic('restore')}</span><span class="mid"><div class="t1">Відновити з копії</div><div class="t2">Замінить поточні дані</div></span>${ic('up')}<input type="file" accept=".json,application/json" data-in="restoreJson" hidden></label>
        <button class="row" data-a="exportCsv"><span class="ico ui">${ic('table')}</span><span class="mid"><div class="t1">Експорт у CSV</div><div class="t2">Для Excel; формат як у Monefy</div></span>${ic('down')}</button>
      </div>
      <p class="hint" style="padding:0 20px">Дані зберігаються тільки на цьому телефоні. Робіть резервну копію раз на тиждень-місяць (наприклад, у Файли → iCloud).</p>
      <div class="section-t">Вигляд</div>
      <div class="seg">${[['auto', 'Авто'], ['light', 'Світла'], ['dark', 'Темна']].map(([k, l]) => `<button class="${s.theme === k ? 'on' : ''}" data-a="theme" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="section-t">Небезпечна зона</div>
      <div class="card"><button class="row" data-a="wipe"><span class="ico ui danger">${ic('trash')}</span><span class="mid"><div class="t1 exp">Стерти всі дані</div><div class="t2">Повернути стандартні категорії й рахунки</div></span></button></div>
      <p class="hint" style="text-align:center;padding:16px">Гаманець ${APP_VERSION} · ${state.txs.length} операцій</p>
      </div>`;
    },
  });
}

async function changeBase(newBase) {
  const s = state.settings, old = s.baseCurrency;
  if (newBase === old) return;
  const k = s.rates[newBase];
  if (!k) { toast(`Спочатку задайте курс ${newBase}`); refreshSheet(); return; }
  const nr = {};
  for (const [c, r] of Object.entries(s.rates)) if (c !== newBase) nr[c] = Math.round((r / k) * 10000) / 10000;
  nr[old] = Math.round((1 / k) * 10000) / 10000;
  const budgets = state.budgets.map((b) => ({ ...b, amount: convert(b.amount, old, newBase, newBase, nr) }));
  await commit({ meta: [{ ...s, rates: nr, baseCurrency: newBase }], budgets });
  s.rates = nr; s.baseCurrency = newBase;
  state.budgets = budgets;
  refreshSheet();
  render();
}

async function fetchNbu({ silent = false } = {}) {
  try {
    if (!silent) toast('Завантажую курси…');
    const res = await fetch('https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json');
    const data = await res.json();
    const uah = Object.fromEntries(data.map((x) => [x.cc, x.rate]));
    uah.UAH = 1;
    const s = state.settings, b = uah[s.baseCurrency];
    const curs = new Set([...Object.keys(s.rates), ...state.accounts.map((a) => a.currency)]);
    for (const c of curs) if (c !== s.baseCurrency && uah[c] && b) s.rates[c] = Math.round((uah[c] / b) * 10000) / 10000;
    const d = data[0]?.exchangedate?.split('.');
    s.ratesDate = d ? `${d[2]}-${d[1]}-${d[0]}` : U.today();
    s.ratesFetched = U.today();
    if (!silent) s.autoRates = true;
    await saveSettings();
    refreshSheet(); render();
    if (!silent) toast('Курси оновлено');
  } catch {
    if (!silent) toast('Не вдалося завантажити курси. Перевірте інтернет.');
  }
}

// ---------- Імпорт Monefy ----------
let imp = null;
function importSheet() {
  imp = { stage: 'pick' };
  openSheet({ full: true, render: renderImport, onClose: () => { imp = null; } });
}

function renderImport() {
  if (imp.stage === 'pick') {
    return `${sheetHead('Імпорт з Monefy')}<div class="sheet-b"><div class="form">
      <div class="card card-pad" style="margin:0">
        <b>Як вивантажити з Monefy</b>
        <ol style="margin:8px 0 0;padding-left:20px;line-height:1.6">
          <li>Monefy → меню (☰) → <b>Налаштування</b></li>
          <li><b>Експорт у файл</b> (CSV) → «Зберегти у Файли»</li>
          <li>Тут натисніть кнопку нижче й оберіть цей файл</li>
        </ol>
      </div>
      <label class="btn block">${ic('up')} Обрати CSV-файл<input type="file" accept=".csv,text/csv,text/plain,text/comma-separated-values" data-in="importFile" hidden></label>
      <p class="hint">Операції з тією ж датою, сумою й категорією, що вже були імпортовані раніше, пропускаються — файл можна імпортувати повторно.</p>
    </div></div>`;
  }
  const { res, errors, records, wipe } = imp;
  const st = res.stats;
  return `${sheetHead('Перевірка імпорту')}<div class="sheet-b"><div class="form">
    <div class="card card-pad" style="margin:0">Файл: <b>${esc(imp.fileName)}</b><br><span class="muted">${records.length} рядків · ${st.from ? `${U.fmtDate(st.from, { year: true })} – ${U.fmtDate(st.to, { year: true })}` : ''}</span></div>
    <div class="imp-stats">
      <div><b class="exp">${st.expense}</b><small>витрат</small></div>
      <div><b class="inc">${st.income}</b><small>доходів</small></div>
      <div><b>${st.transfer}</b><small>переказів</small></div>
      <div><b>${st.duplicates}</b><small>вже є (пропущено)</small></div>
      <div><b>${res.accounts.length}</b><small>нових рахунків</small></div>
      <div><b>${res.categories.length}</b><small>нових категорій</small></div>
    </div>
    ${res.accounts.length ? `<div class="hint">Рахунки: ${res.accounts.map((a) => `${a.icon} ${esc(a.name)} (${a.currency})`).join(', ')}</div>` : ''}
    ${res.categories.length ? `<div class="hint">Категорії: ${res.categories.map((c) => esc(c.name)).join(', ')}</div>` : ''}
    ${st.initial ? `<div class="hint">Початкових балансів: ${st.initial}</div>` : ''}
    ${errors.length ? `<div class="errs">Пропущено рядків з помилками: ${errors.length}<br>${errors.slice(0, 8).map(esc).join('<br>')}</div>` : ''}
    ${imp.dateAmbiguous || imp.dateOrder === 'mdy' ? `<div class="field"><label>Формат дат у файлі (не вдалося визначити напевно)</label>
      <select data-in="impDateOrder"><option value="dmy" ${imp.dateOrder === 'dmy' ? 'selected' : ''}>День/Місяць/Рік (31/12/2026)</option>
      <option value="mdy" ${imp.dateOrder === 'mdy' ? 'selected' : ''}>Місяць/День/Рік (12/31/2026)</option></select></div>` : ''}
    <label class="check"><input type="checkbox" data-in="impWipe" ${wipe ? 'checked' : ''}> Спочатку видалити поточні рахунки, категорії й операції</label>
    <p class="hint" style="margin-top:-8px">Рекомендовано при першому перенесенні — тоді будуть лише ваші категорії й рахунки з Monefy.</p>
    <button class="btn block" data-a="impGo" ${st.expense + st.income + st.transfer + st.initial === 0 && !wipe ? 'disabled' : ''}>${ic('check')} Імпортувати</button>
  </div></div>`;
}

function prepareImport() {
  const existing = imp.wipe ? { accounts: [], categories: [], txs: [], importKeys: [] }
    : { accounts: state.accounts, categories: state.categories, txs: state.txs, importKeys: state.importKeys };
  imp.res = buildImport(imp.records, existing, { baseCurrency: base(), rates: rates() });
}

async function runImport() {
  const { res, wipe } = imp;
  if (wipe && !confirm('Видалити всі поточні дані й замінити їх даними з Monefy?')) return;
  // Рахунки з урахуванням початкових балансів (копії, щоб state не змінився до запису)
  const accs = new Map(res.accounts.map((a) => [a.id, { ...a }]));
  for (const [id, delta] of res.accountInitial) {
    const a = accs.get(id) ?? { ...acc(id) };
    a.initialBalance = (a.initialBalance || 0) + delta;
    accs.set(id, a);
  }
  const settings = { ...state.settings, rates: { ...state.settings.rates } };
  for (const a of accs.values()) if (a.currency !== settings.baseCurrency && !settings.rates[a.currency]) settings.rates[a.currency] = DEFAULT_RATES[a.currency] ?? 1;
  if (wipe) {
    const first = [...accs.values()][0];
    await replaceAll({
      accounts: [...accs.values()], categories: res.categories, txs: res.txs, budgets: [],
      settings: { ...settings, lastAccountId: first?.id }, importKeys: res.extraKeys,
    });
  } else {
    const importKeys = [...state.importKeys, ...res.extraKeys];
    await commit({ accounts: [...accs.values()], categories: res.categories, txs: res.txs, meta: [settings, { id: 'importKeys', keys: importKeys }] });
    for (const a of accs.values()) { const i = state.accounts.findIndex((x) => x.id === a.id); if (i >= 0) state.accounts[i] = a; else state.accounts.push(a); }
    state.categories.push(...res.categories);
    state.txs.push(...res.txs);
    state.importKeys = importKeys;
    state.settings = settings;
    sortAll();
  }
  ui.accountId = null;
  const n = res.txs.length;
  closeSheet(); closeSheet();
  if (state.txs.length) { ui.period = { kind: 'month', anchor: state.txs[0].date, custom: null }; }
  render();
  toast(`Імпортовано ${n} операцій`);
  persistStorage();
}

// ---------- Імпорт з monobank (експеримент #16) ----------
// Токен — лише на цьому телефоні (meta 'mono'), не потрапляє в резервну копію, експорт і консоль.
// Для перевірки без токена: window.__monoFixture = { client: {...}, statements: { [accountId]: [...] } }.
let mono = null; // стан шторки
const MONO_TYPE = { black: 'Чорна', white: 'Біла', platinum: 'Platinum', iron: 'Iron', fop: 'ФОП', yellow: 'Жовта', eAid: 'єПідтримка', madeInUkraine: 'Made in Ukraine' };

async function monoFetch(path, token) {
  const fx = window.__monoFixture;
  if (fx) {
    await new Promise((r) => setTimeout(r, 200));
    if (path === '/personal/client-info') return fx.client;
    const [, , acc, from, to] = path.split('/').filter(Boolean).length ? path.split('/').filter(Boolean) : [];
    return (fx.statements?.[acc] ?? []).filter((x) => x.time >= +from && x.time <= +to).sort((a, b) => b.time - a.time);
  }
  let r;
  try { r = await fetch(MONO_API + path, { headers: { 'X-Token': token } }); } catch { throw new Error('Немає інтернету — monobank недоступний'); }
  if (r.status === 429) throw new Error('monobank просить зачекати хвилину — спробуйте трохи пізніше');
  if (r.status === 401 || r.status === 403) throw new Error('monobank не прийняв токен — перевірте, чи скопійовано повністю');
  if (!r.ok) throw new Error(`monobank відповів помилкою ${r.status}`);
  return r.json();
}

function monoSheet() {
  const m = state.mono;
  mono = { stage: m?.token ? 'cards' : 'token', token: '', client: m?.client ?? null, busy: false, err: '', since: 'auto', cands: [], wait: 0 };
  openSheet({ full: true, cls: 'mono-sheet', render: renderMono, onClose: () => { if (mono) mono.cancel = true; clearInterval(mono?.timer); mono = null; } });
  if (m?.token && !m.client) monoCheck(m.token);
}

function renderMono() {
  const m = state.mono;
  const err = mono.err ? `<div class="errs">${esc(mono.err)}</div>` : '';
  if (mono.stage === 'token') {
    return `${sheetHead('Імпорт з monobank')}<div class="sheet-b"><div class="form">
      <div class="card card-pad" style="margin:0"><span class="exp-badge">експеримент</span>
        <p style="margin:8px 0 0">Отримайте токен на <b>api.monobank.ua</b> (вхід через застосунок monobank). Токен дає лише перегляд виписки, платити ним не можна. Зберігається тільки на цьому телефоні й не потрапляє в резервну копію.</p></div>
      <a class="btn ghost block" href="https://api.monobank.ua/" target="_blank" rel="noopener noreferrer">${ic('arrowR')} Відкрити api.monobank.ua</a>
      <div class="field"><label>Токен</label><input type="password" autocomplete="off" autocapitalize="off" spellcheck="false" data-in="monoToken" placeholder="u3Kd…" value=""></div>
      ${err}
      <button class="btn block" data-a="monoCheck" ${mono.busy ? 'disabled' : ''}>${mono.busy ? 'Перевіряю…' : `${ic('check')} Перевірити`}</button>
    </div></div>`;
  }
  if (mono.stage === 'cards') {
    const accs = (mono.client?.accounts ?? []);
    const sel = new Set(m?.cards ?? []);
    const since = m?.lastSync ? `від останнього завантаження (${U.fmtDate(new Date(m.lastSync * 1000).toISOString().slice(0, 10))})` : 'з 1-го числа цього місяця';
    return `${sheetHead('Імпорт з monobank')}<div class="sheet-b"><div class="form">
      ${mono.client ? `<div class="section-t" style="padding:0 4px">Картки</div>
      <div class="card" style="margin:0">${accs.map((a) => {
        const pan = (a.maskedPan?.[0] ?? '').slice(-4);
        const cur = MONO_CUR[a.currencyCode] ?? '?';
        return `<label class="row tap"><span class="ico ui">${ic('card')}</span><span class="mid"><div class="t1">${MONO_TYPE[a.type] ?? esc(a.type ?? 'Рахунок')}${pan ? ` ·· ${pan}` : ''}</div><div class="t2">${cur}${a.iban ? '' : ''}</div></span>
          ${multi() ? `<select data-in="monoMap" data-id="${esc(a.id)}" style="max-width:110px">${accounts().map((x) => `<option value="${x.id}" ${(m?.cardMap?.[a.id] ?? defaultAccId()) === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : ''}
          <input type="checkbox" class="switch" data-in="monoCard" data-id="${esc(a.id)}" ${sel.has(a.id) ? 'checked' : ''}></label>`;
      }).join('')}</div>
      <div class="field"><label>Період</label><select data-in="monoSince">
        <option value="auto" ${mono.since === 'auto' ? 'selected' : ''}>${since}</option>
        <option value="1" ${mono.since === '1' ? 'selected' : ''}>Раніше: з 1-го числа минулого місяця</option>
        <option value="2" ${mono.since === '2' ? 'selected' : ''}>Раніше: 2 місяці тому</option>
        <option value="3" ${mono.since === '3' ? 'selected' : ''}>Раніше: 3 місяці тому</option></select></div>
      ${err}
      <button class="btn block" data-a="monoLoad" ${!sel.size ? 'disabled' : ''}>${ic('down')} Завантажити операції</button>
      <p class="hint">monobank дозволяє 1 запит на хвилину, тож за кілька місяців або карток це займе кілька хвилин. Шторку можна закрити — завантаження зупиниться.</p>`
      : `${err || '<p class="hint">Отримую список карток…</p>'}`}
      <button class="btn block danger" data-a="monoForget">${ic('trash')} Видалити токен</button>
    </div></div>`;
  }
  if (mono.stage === 'loading') {
    return `${sheetHead('Імпорт з monobank')}<div class="sheet-b"><div class="form">
      <div class="card card-pad" style="margin:0"><b>Завантажую виписку…</b>
        <p class="muted" style="margin:6px 0 0">Запит ${mono.step} з ${mono.total}${mono.wait > 0 ? ` · наступний через <span class="num" id="mono-wait">${mono.wait}</span> с` : ''}</p>
        <p class="muted" style="margin:4px 0 0">Отримано операцій: ${mono.got}</p></div>
      ${err}
      <button class="btn block ghost" data-a="closeSheet">Скасувати</button>
    </div></div>`;
  }
  // попередній перегляд
  const c = mono.cands;
  const on = c.filter((x) => x.on && !x.linked);
  const n = (f) => c.filter(f).length;
  return `${sheetHead('Перевірка імпорту')}<div class="sheet-b"><div class="form">
    <div class="imp-stats">
      <div><b>${n((x) => x.kind === 'fresh')}</b><small>нових</small></div>
      <div><b>${mono.existing}</b><small>вже є</small></div>
      <div><b>${n((x) => x.kind === 'similar')}</b><small>схожих на внесені вручну</small></div>
      <div><b>${n((x) => x.transfer)}</b><small>переказів</small></div>
    </div>
    ${mono.skipped ? `<p class="hint">Пропущено ${mono.skipped} (невідома валюта або нульова сума).</p>` : ''}
    ${err}
    ${c.length ? `<div class="card mono-list" style="margin:0">${c.map((x, i) => monoRow(x, i)).join('')}</div>` : '<div class="empty">Нових операцій немає</div>'}
    <button class="btn block" data-a="monoAdd" ${on.length || c.some((x) => x.linked) ? '' : 'disabled'}>${ic('check')} Додати ${on.length}${c.some((x) => x.linked) ? ` · зв'язати ${n((x) => x.linked)}` : ''}</button>
  </div></div>`;
}

function monoRow(x, i) {
  const t = x.tx, cat0 = t.categoryId ? cat(t.categoryId) : null, a = acc(t.accountId);
  const sim = x.kind === 'similar' ? state.txs.find((y) => y.id === x.txId) : null;
  const note = x.transfer ? 'схоже на переказ' : x.curMismatch ? `валюта картки ${x.curMismatch} ≠ рахунку` : '';
  return `<div class="mono-row ${x.on ? 'on' : ''} ${x.needsCat && !t.categoryId ? 'need' : ''}">
    <label class="mono-chk"><input type="checkbox" data-in="monoOn" data-i="${i}" ${x.on ? 'checked' : ''} ${x.linked ? 'disabled' : ''} aria-label="Додати"></label>
    <div class="mid"><div class="t1">${esc(t.note || '—')}</div>
      <div class="t2">${U.fmtDate(t.date)}${note ? ` · ${note}` : ''}</div>
      <button class="chip mono-cat" data-a="monoCat" data-i="${i}" ${cat0 ? `style="--c:${catColor(cat0)}"` : ''}>${cat0 ? `<span class="dot">${catIco(cat0)}</span>${esc(cat0.name)}` : 'Оберіть категорію'}</button>
      ${sim ? `<div class="mono-sim">Схоже на вашу: ${esc((cat(sim.categoryId) ?? NO_CAT).name)}, ${fmtMoney(sim.amount, acc(sim.accountId)?.currency ?? base())}, ${U.fmtDate(sim.date)}
        <button class="chip ${x.linked ? 'on' : ''}" data-a="monoLink" data-i="${i}">${x.linked ? `${ic('check')} Зв'язано` : "Зв'язати"}</button></div>` : ''}
    </div>
    <span class="amt num ${t.type === 'expense' ? 'exp' : 'inc'}">${state.settings.hideAmounts ? '' : t.type === 'expense' ? '−' : '+'}${fmtMoney(t.amount, x.curMismatch ?? a?.currency ?? base())}</span>
  </div>`;
}

// Автоперевірка при відкритті (Денис, 2026-12-07): не частіше разу на годину, лише перша обрана картка, один запит
// (від lastSync, але не далі 31 доби). Нічого не записує — показує тост «N нових з monobank» → «Переглянути» (без нового запиту).
let monoLastCall = 0;
async function monoAutoCheck() {
  const m = state.mono;
  if (!m?.token || !m.cards?.length || sheets.length || !navigator.onLine) return;
  const now = Math.floor(Date.now() / 1000);
  if (m.lastCheck && now - m.lastCheck < 3600) return;
  m.lastCheck = now; saveMono();
  const d = new Date();
  const from = Math.max(m.lastSync ? m.lastSync + 1 : Math.floor(new Date(d.getFullYear(), d.getMonth(), 1).getTime() / 1000), now - 31 * 86400 + 3600);
  try {
    monoLastCall = Date.now();
    const items = await monoFetch(`/personal/statement/${m.cards[0]}/${from}/${now}`, m.token);
    const raw = items.map((it) => ({ it, card: m.cards[0] }));
    const cands = raw.map(({ it, card }) => monoToTx(it, { accountId: m.cardMap?.[card] ?? defaultAccId(), cats: state.categories, txs: state.txs, keyOf: catKey })).filter((c) => !c.skip);
    const r = monoMatch(cands, state.txs);
    const n = r.fresh.length + r.similar.length;
    if (!n || sheets.length) return;
    toast(`${n} ${plural(n, 'нова операція', 'нові операції', 'нових операцій')} з monobank`, { label: 'Переглянути', fn: () => { monoSheet(); monoPrepare(raw); } });
  } catch { /* тихо: офлайн, 429, токен — покаже ручне завантаження */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(monoAutoCheck, 1500); });

const defaultAccId = () => (acc(state.settings.lastAccountId) && !acc(state.settings.lastAccountId).archived ? state.settings.lastAccountId : accounts()[0]?.id);

async function monoCheck(tokenArg) {
  const token = (tokenArg ?? mono.token).trim();
  if (!token) { mono.err = 'Вставте токен'; return refreshSheet(); }
  mono.busy = true; mono.err = ''; refreshSheet();
  try {
    const client = await monoFetch('/personal/client-info', token);
    const accs = client.accounts ?? [];
    const prev = state.mono ?? {};
    const black = accs.find((a) => a.type === 'black' && a.currencyCode === 980) ?? accs.find((a) => a.currencyCode === 980) ?? accs[0];
    state.mono = { ...prev, token, client: { accounts: accs.map((a) => ({ id: a.id, type: a.type, currencyCode: a.currencyCode, maskedPan: a.maskedPan })) },
      cards: prev.cards?.length ? prev.cards.filter((id) => accs.some((a) => a.id === id)) : black ? [black.id] : [], cardMap: prev.cardMap ?? {} };
    await saveMono();
    if (!mono) return;
    mono.client = state.mono.client; mono.stage = 'cards';
  } catch (e) { if (mono) mono.err = e.message; }
  if (mono) { mono.busy = false; refreshSheet(); }
}

async function monoLoad() {
  const m = state.mono;
  const now = Math.floor(Date.now() / 1000);
  const d = new Date();
  const back = mono.since === 'auto' ? 0 : +mono.since;
  let from = mono.since === 'auto' && m.lastSync ? m.lastSync + 1 : Math.floor(new Date(d.getFullYear(), d.getMonth() - back, 1).getTime() / 1000);
  const jobs = [];
  for (const id of m.cards) for (const [a, b] of monoRanges(from, now)) jobs.push({ id, a, b });
  Object.assign(mono, { stage: 'loading', step: 0, total: jobs.length, got: 0, err: '', cancel: false });
  refreshSheet();
  const raw = [];
  let lastCall = monoLastCall;
  try {
    while (jobs.length) {
      const j = jobs.shift();
      const gap = window.__monoFixture?.gapMs ?? MONO_GAP_MS; // фікстура для перевірки може скоротити паузу
      const left = lastCall ? gap - (Date.now() - lastCall) : 0;
      if (left > 0) await monoWait(left);
      if (!mono || mono.cancel) return;
      mono.step++; refreshSheet();
      lastCall = monoLastCall = Date.now();
      const items = await monoFetch(`/personal/statement/${j.id}/${j.a}/${j.b}`, m.token);
      if (!mono || mono.cancel) return;
      for (const it of items) raw.push({ it, card: j.id });
      mono.got = raw.length;
      // 500 — ліміт однієї відповіді: дозапит до часу найстарішої
      if (items.length >= 500) { jobs.unshift({ id: j.id, a: j.a, b: Math.min(...items.map((x) => x.time)) - 1 }); mono.total++; }
    }
  } catch (e) { if (mono) { mono.err = e.message; mono.stage = 'cards'; refreshSheet(); } return; }
  monoPrepare(raw);
}

function monoWait(ms) {
  return new Promise((res) => {
    const end = Date.now() + ms;
    mono.wait = Math.ceil(ms / 1000); refreshSheet();
    mono.timer = setInterval(() => {
      if (!mono || mono.cancel) { clearInterval(mono?.timer); return res(); }
      mono.wait = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      const el = $('#mono-wait'); if (el) el.textContent = mono.wait;
      if (Date.now() >= end) { clearInterval(mono.timer); mono.wait = 0; res(); }
    }, 1000);
  });
}

function monoPrepare(raw) {
  const m = state.mono;
  let skipped = 0;
  const cands = [];
  for (const { it, card } of raw) {
    const accountId = multi() ? (m.cardMap?.[card] ?? defaultAccId()) : defaultAccId();
    const c = monoToTx(it, { accountId, currency: acc(accountId)?.currency, cats: state.categories, txs: state.txs, keyOf: catKey });
    if (c.skip) { skipped++; continue; }
    cands.push({ ...c, time: it.time });
  }
  const r = monoMatch(cands, state.txs);
  const all = [...r.fresh.map((c) => ({ ...c, kind: 'fresh' })), ...r.similar.map((c) => ({ ...c, kind: 'similar' }))]
    .sort((a, b) => b.time - a.time)
    .map((c) => ({ ...c, on: c.kind === 'fresh' && !c.transfer && !c.needsCat && !c.curMismatch, linked: false }));
  const maxTime = Math.max(0, ...raw.map((x) => x.it.time));
  Object.assign(mono, { stage: 'preview', cands: all, existing: r.existing.length, skipped, maxTime });
  refreshSheet();
}

async function monoAdd() {
  const add = mono.cands.filter((x) => x.on && !x.linked && x.tx.categoryId).map((x) => ({ ...x.tx, id: U.uid() }));
  const miss = mono.cands.filter((x) => x.on && !x.linked && !x.tx.categoryId).length;
  if (miss) { mono.err = `Оберіть категорію для ${miss} позначених операцій або зніміть з них галочку`; return refreshSheet(); }
  const links = mono.cands.filter((x) => x.linked).map((x) => ({ ...state.txs.find((t) => t.id === x.txId), bankId: x.tx.bankId }));
  const lastSync = Math.max(state.mono.lastSync ?? 0, mono.maxTime || 0) || state.mono.lastSync;
  const meta = { ...state.mono, id: 'mono', lastSync };
  await commit({ txs: [...add, ...links], meta: [meta] });
  for (const t of links) { const i = state.txs.findIndex((x) => x.id === t.id); if (i >= 0) state.txs[i] = t; }
  state.txs.push(...add);
  state.mono = meta;
  sortAll();
  closeSheet(); closeSheet();
  render();
  toast(`Додано ${add.length} ${plural(add.length, 'операцію', 'операції', 'операцій')} з monobank${links.length ? ` · зв'язано ${links.length}` : ''}`);
  persistStorage();
}

// вибір категорії для рядка попереднього перегляду
function monoCatSheet(i) {
  const x = mono.cands[i];
  openSheet({ full: true, render: () => `${sheetHead(x.tx.type === 'expense' ? 'Категорія витрати' : 'Категорія доходу')}
    <div class="sheet-b"><div class="cat-grid">${catsOf(x.tx.type).map((c) => `<button class="cat-tile ${c.id === x.tx.categoryId ? 'sel' : ''}" style="--c:${catColor(c)}" data-a="monoCatSet" data-i="${i}" data-id="${c.id}"><span class="ico">${catIco(c)}</span><span>${esc(c.name)}</span></button>`).join('')}</div></div>` });
}

// ---------- Регулярні платежі (P2-4, v1.8.0) ----------
// Нічого не записується саме: у день платежу на Огляді — картка «Записати N ₴». Якщо оплата вже є (monobank, вручну) — картки немає,
// а lastDate тихо оновлюється (recSync). Операція з платежу має tx.recurringId.
const recConv = (t, item) => convert(t.amount, acc(t.accountId)?.currency ?? base(), item.currency ?? base(), base(), rates());
const recDue = () => dueRecurring(state.recurring, state.txs, U.today(), { conv: recConv });
const recById = (id) => state.recurring.find((r) => r.id === id);
const recCur = (r) => r.currency ?? base();
const recMoney = (r) => fmtMoney(r.amount, recCur(r), r.amount % 100 ? { whole: false } : {}); // 9,99 $ — з центами
const recName = (r) => { const n = r.name?.trim(); const c = cat(r.categoryId); return n || c?.name || 'Платіж'; };
// «Зв'язок · Kyivstar»; у компактній картці категорію ховаємо (.cn), лишається назва
const recTitle = (r, html = false) => { const n = r.name?.trim(), c = cat(r.categoryId); return c && n && normNote(n) !== normNote(c.name) ? (html ? `<span class="cn">${esc(c.name)} · </span>${esc(n)}` : `${c.name} · ${n}`) : html ? esc(recName(r)) : recName(r); };
const recNote = (r) => r.note?.trim() || (r.name?.trim() && normNote(r.name) !== normNote(cat(r.categoryId)?.name) ? r.name.trim() : '');
const WD_SHORT = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'];
const WD_FULL = ['понеділок', 'вівторок', 'середа', 'четвер', "п'ятниця", 'субота', 'неділя'];
function recEvery(r) {
  if (r.every === 'week') return `щотижня, ${WD_SHORT[(r.day || 1) - 1]}`;
  if (r.every === 'year') return `щороку ${r.day} ${U.MONTHS_GEN[(r.month || 1) - 1]}`;
  return `щомісяця ${r.day}-го`;
}
// Наступна дата, яку ще треба закрити (сьогоднішня теж, якщо не записана)
const recNext = (r) => { const y = U.addDays(U.today(), -1); return nextDue(r, r.lastDate && r.lastDate > y ? r.lastDate : y); };
const recWhen = (x) => (x.status === 'overdue' ? `Прострочено з ${U.fmtDate(x.date)}` : 'Сьогодні');
const recSign = (type) => (state.settings.hideAmounts ? '' : type === 'expense' ? '−' : '+');

// Огляд: одна картка (найважливіший платіж) + «ще N» → шторка зі списком
function dueCard() {
  const list = recDue();
  if (!list.length) return '';
  const x = list[0], r = x.item, c = cat(r.categoryId) ?? NO_CAT;
  const m = recMoney(r);
  return `<div class="due-card ${x.status}" style="--c:${catColor(c)}">
    <button class="due-main" ${list.length > 1 ? 'data-a="recDueAll"' : `data-a="recMenu" data-id="${r.id}" data-date="${x.date}"`}>
      <span class="ico">${catIco(c)}${list.length > 1 ? `<i class="due-plus">+${list.length - 1}</i>` : ''}</span>
      <span class="mid"><span class="t1">${recTitle(r, true)}</span><span class="t2 ${x.status === 'overdue' ? 'warn' : ''}">${recWhen(x)}</span></span>
    </button>
    <b class="amt num">${m}</b>
    <span class="due-btns">
      <button class="due-pay" data-a="recPay" data-id="${r.id}" data-date="${x.date}" aria-label="Записати ${m}">${ic('check')}<span class="lbl">Записати </span><span class="num">${m}</span></button>
      ${list.length > 1 ? `<button class="due-n" data-a="recDueAll" aria-label="Ще ${list.length - 1} до сплати">ще ${list.length - 1}</button>` : ''}
      <button class="icon-btn glass due-more" data-a="recMenu" data-id="${r.id}" data-date="${x.date}" aria-label="Інші дії">${ic('dots')}</button>
    </span>
  </div>`;
}

function recDueSheet() {
  openSheet({
    render: () => {
      const list = recDue();
      if (!list.length) { setTimeout(() => sheets.length && closeSheet(), 0); return sheetHead('До сплати'); }
      return `${sheetHead('До сплати')}<div class="sheet-b"><div class="card">${list.map((x) => {
        const r = x.item, c = cat(r.categoryId) ?? NO_CAT, m = recMoney(r);
        return `<div class="row due-row" style="--c:${catColor(c)}"><span class="ico">${catIco(c)}</span>
          <span class="mid"><div class="t1">${esc(recTitle(r))}</div><div class="t2 ${x.status === 'overdue' ? 'warn' : ''}">${recWhen(x)}</div></span>
          <button class="due-pay" data-a="recPay" data-id="${r.id}" data-date="${x.date}"><span class="num">${m}</span></button>
          <button class="icon-btn due-more" data-a="recMenu" data-id="${r.id}" data-date="${x.date}" aria-label="Інші дії">${ic('dots')}</button></div>`;
      }).join('')}</div><p class="hint" style="padding:0 20px 16px">Дотик до суми — записати операцію на дату платежу.</p></div>`;
    },
  });
}

function recMenu(id, date) {
  const r = recById(id);
  if (!r) return;
  const next = nextDue(r, date);
  openSheet({
    render: () => `${sheetHead(esc(recName(r)))}<div class="sheet-b"><div class="card">
      <button class="row" data-a="recChange" data-id="${id}" data-date="${date}"><span class="ico ui">${ic('note')}</span><span class="mid"><div class="t1">Змінити суму</div><div class="t2">Записати з іншою сумою, датою чи коментарем</div></span>${ic('chevR')}</button>
      <button class="row" data-a="recSkip" data-id="${id}" data-date="${date}"><span class="ico ui">${ic('arrowR')}</span><span class="mid"><div class="t1">Пропустити цього разу</div><div class="t2">${next ? `Наступний — ${U.fmtDate(next)}` : 'Нічого не записувати'}</div></span></button>
      <button class="row" data-a="recEdit" data-id="${id}"><span class="ico ui">${ic('sliders')}</span><span class="mid"><div class="t1">Редагувати платіж</div><div class="t2">${esc(recEvery(r))} · ${recMoney(r)}</div></span>${ic('chevR')}</button>
    </div></div>`,
  });
}

function recAccount(r) {
  const a = acc(r.accountId);
  return a && !a.archived ? a : acc(defaultAccId());
}

async function recRecord(t, r, date) {
  const warn = t.type === 'expense' ? budgetWarn(t) : null;
  const prev = r.lastDate;
  const nr = { ...r, lastDate: !r.lastDate || date > r.lastDate ? date : r.lastDate };
  await commit({ txs: [t], recurring: [nr] });
  state.txs.push(t);
  state.recurring = state.recurring.map((x) => (x.id === r.id ? nr : x));
  sortAll();
  while (sheets.length) closeSheet();
  render();
  const c = cat(t.categoryId) ?? NO_CAT;
  toast(warn ? ['Записано. ', ...warn] : `Записано: ${c.name} ${recSign(t.type)}${edMoney(t.amount, acc(t.accountId)?.currency ?? base(), false)}`, {
    label: 'Скасувати',
    fn: async () => { await remove('txs', t.id); await put('recurring', { ...nr, lastDate: prev }); render(); },
  });
  persistStorage();
}

async function recPay(id, date) {
  const r = recById(id);
  if (!r) return;
  const a = recAccount(r);
  if (!a) return toast('Спочатку створіть рахунок');
  const t = {
    id: U.uid(), type: r.type, amount: convert(r.amount, recCur(r), a.currency, base(), rates()), accountId: a.id,
    categoryId: r.categoryId, date, note: recNote(r), recurringId: r.id, createdAt: Date.now(),
  };
  return recRecord(t, r, date);
}

// «Змінити суму» — звичайна шторка «Нова витрата» з підставленими полями; після збереження операція отримує recurringId
function recChange(id, date) {
  const r = recById(id);
  const a = r && recAccount(r);
  if (!a) return;
  while (sheets.length) closeSheet();
  const amount = convert(r.amount, recCur(r), a.currency, base(), rates());
  openEditor({
    type: r.type, categoryId: cat(r.categoryId) ? r.categoryId : null,
    preset: { expr: String(U.fromMinor(amount)).replace('.', ','), note: recNote(r), date, accountId: a.id, rec: { id, date }, fresh: true },
  });
}

async function recSkip(id, date) {
  const r = recById(id);
  if (!r) return;
  const prev = r.lastDate;
  await put('recurring', { ...r, lastDate: date });
  while (sheets.length) closeSheet();
  render();
  toast(`Пропущено: ${recName(r)}`, { label: 'Скасувати', fn: async () => { await put('recurring', { ...recById(id), lastDate: prev }); render(); } });
}

// Оплата вже є (monobank, вручну) — тихо закриваємо дату, щоб наступного разу не перевіряти її знову
async function recSync() {
  const paid = dueRecurring(state.recurring, state.txs, U.today(), { conv: recConv, withPaid: true }).filter((x) => x.status === 'paid');
  if (!paid.length) return;
  const upd = paid.map((x) => ({ ...x.item, lastDate: x.date }));
  await commit({ recurring: upd });
  const m = new Map(upd.map((r) => [r.id, r]));
  state.recurring = state.recurring.map((r) => m.get(r.id) ?? r);
}

// Налаштування → «Регулярні платежі»
const recSummary = () => {
  const act = state.recurring.filter((r) => r.active);
  if (!act.length) return 'Підписки, зв\'язок, комуналка — нагадування в день оплати';
  const t = recurringTotals(state.recurring, rates(), base());
  return `${act.length} ${plural(act.length, 'активний', 'активні', 'активних')}${t.month ? ` · ${fmtMoney(t.month, base())}/міс` : ''}`;
};
let recGuessList = [];
function recListSheet() {
  openSheet({
    full: true,
    render: () => {
      const t = recurringTotals(state.recurring, rates(), base());
      recGuessList = guessRecurring(state.txs, U.today(), state.recurring).slice(0, 6);
      const row = (r) => {
        const c = cat(r.categoryId) ?? NO_CAT, next = r.active ? recNext(r) : null;
        return `<button class="row ${r.active ? '' : 'off'}" data-a="recEdit" data-id="${r.id}" style="--c:${catColor(c)}"><span class="ico">${catIco(c)}</span>
          <span class="mid"><div class="t1">${esc(recName(r))}</div><div class="t2">${r.active ? `${esc(recEvery(r))}${next ? ` · ${next === U.today() ? 'сьогодні' : U.fmtDate(next)}` : ''}` : 'Вимкнено'}</div></span>
          <span class="amt num ${r.type === 'income' ? 'inc' : ''}">${recMoney(r)}</span></button>`;
      };
      return `${sheetHead('Регулярні платежі', `<button class="icon-btn" data-a="recNew" aria-label="Додати платіж">${ic('plus')}</button>`)}<div class="sheet-b">
        ${state.recurring.length ? `<div class="card rec-total"><div><small>На місяць</small><b class="num">${fmtMoney(t.month, base())}</b></div><div><small>На рік</small><b class="num">${fmtMoney(t.year, base())}</b></div></div>
        <div class="card">${state.recurring.map(row).join('')}</div>`
    : `<div class="empty"><div class="e-ico">${ic('repeat')}</div>Інтернет, телефон, комуналка, підписки. Додайте раз — і в день оплати на Огляді з'явиться «Записати».</div>`}
        <div style="padding:4px 16px"><button class="btn ghost block" data-a="recNew">${ic('plus')} Додати платіж</button></div>
        ${recGuessList.length ? `<div class="section-t">Схоже на регулярні</div>
        <div class="chips">${recGuessList.map((g, i) => `<button class="chip rec-guess" data-a="recGuess" data-i="${i}">${ic('plus')} ${esc(g.name)} <span class="num">${fmtMoney(g.amount, acc(g.accountId)?.currency ?? base())}</span></button>`).join('')}</div>
        <p class="hint" style="padding:0 20px">Щомісяця приблизно того ж дня й на ту саму суму. Дотик — відкрити з заповненими полями.</p>` : ''}
        <p class="hint" style="padding:12px 20px 20px">Нічого не записується саме. Якщо оплата вже прийшла з monobank або внесена вручну (сума ±5 %, дата ±3 дні) — картки на Огляді не буде.</p>
      </div>`;
    },
  });
}

// Редактор платежу
let recEd = null;
function openRecEditor({ id, preset } = {}) {
  const r = id ? recById(id) : null;
  const today = U.today();
  const a = acc(preset?.accountId) ?? acc(defaultAccId());
  recEd = r ? { ...r } : {
    id: null, name: '', type: 'expense', categoryId: null, accountId: a?.id, currency: a?.currency ?? base(), every: 'month',
    day: +today.slice(8, 10), month: +today.slice(5, 7), start: today, active: true, note: '', ...preset,
  };
  recEd.amountStr = recEd.amount ? String(U.fromMinor(recEd.amount)).replace('.', ',') : '';
  if (recEd.every === 'week' && recEd.day > 7) recEd.day = 1;
  openSheet({ full: true, render: renderRecEditor, onClose: () => { recEd = null; } });
}

function recPreview() {
  const v = U.calcExpr(String(recEd.amountStr || ''));
  const probe = { ...recEd, amount: v > 0 ? U.toMinor(v) : 1, month: recEd.every === 'year' ? recEd.month : undefined };
  return recNext(probe);
}

function renderRecEditor() {
  const e = recEd, c = cat(e.categoryId);
  const seg = (act, cur, opts) => `<div class="seg rec-seg">${opts.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" data-a="${act}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const opt = (v, l, sel) => `<option value="${v}" ${sel ? 'selected' : ''}>${l}</option>`;
  const days = Array.from({ length: 31 }, (_, i) => opt(i + 1, i + 1, e.day === i + 1)).join('');
  const next = recPreview();
  const curs = [...new Set([...U.CURRENCIES, e.currency])];
  return `${sheetHead(e.id ? 'Регулярний платіж' : 'Новий платіж')}<div class="sheet-b"><div class="form rec-form">
    ${seg('recType', e.type, [['expense', 'Витрата'], ['income', 'Дохід']])}
    <div class="field"><label>Назва</label><input data-in="recName" value="${esc(e.name ?? '')}" maxlength="60" placeholder="Напр. Kyivstar, Netflix, оренда" enterkeyhint="done"></div>
    <div class="field"><label>Категорія</label>${c ? `<button class="rec-cat" data-a="recPickCat" style="--c:${catColor(c)}"><span class="dot">${catIco(c)}</span><span class="n">${esc(c.name)}</span>${ic('chevD')}</button>`
    : `<button class="rec-cat none" data-a="recPickCat"><span class="n">Обрати категорію</span>${ic('chevD')}</button>`}</div>
    <div class="field"><label>Сума</label><div class="rec-two"><input inputmode="decimal" data-in="recAmount" value="${esc(e.amountStr)}" placeholder="0" enterkeyhint="done">
      <select data-in="recCur" aria-label="Валюта">${curs.map((k) => opt(k, k, k === e.currency)).join('')}</select></div></div>
    ${multi() ? `<div class="field"><label>Рахунок</label><select data-in="recAcc">${accounts().map((a) => opt(a.id, `${a.icon} ${esc(a.name)}`, a.id === e.accountId)).join('')}</select></div>` : ''}
    <div class="field"><label>Як часто</label>${seg('recEvery', e.every, [['month', 'Щомісяця'], ['year', 'Щороку'], ['week', 'Щотижня']])}</div>
    <div class="field"><label>${e.every === 'week' ? 'День тижня' : 'Число'}</label>${e.every === 'week'
    ? `<select data-in="recDay">${WD_FULL.map((w, i) => opt(i + 1, w, e.day === i + 1)).join('')}</select>`
    : e.every === 'year' ? `<div class="two"><select data-in="recDay" aria-label="Число">${days}</select><select data-in="recMonth" aria-label="Місяць">${U.MONTHS_GEN.map((m, i) => opt(i + 1, m, e.month === i + 1)).join('')}</select></div>`
      : `<select data-in="recDay">${days}</select>`}
      ${e.every !== 'week' && e.day > 28 ? '<p class="hint">У коротших місяцях — останній день місяця.</p>' : ''}</div>
    <div class="field"><label>Починаючи з</label><input type="date" data-in="recStart" value="${e.start ?? ''}" max="2100-12-31"></div>
    <div class="field"><label>Коментар до операції</label><input data-in="recNote" value="${esc(e.note ?? '')}" maxlength="200" placeholder="Необов'язково" enterkeyhint="done"></div>
    <div class="card rec-on"><label class="row tap"><span class="mid"><div class="t1">Активний</div><div class="t2">${e.active && next ? `Наступний платіж — ${next === U.today() ? 'сьогодні' : U.fmtDate(next)}` : 'Нагадувань не буде'}</div></span><input type="checkbox" class="switch" data-in="recActive" ${e.active ? 'checked' : ''}></label></div>
    <button class="btn block" data-a="recSave">${ic('check')} Зберегти</button>
    ${e.id ? `<button class="btn block danger" data-a="recDelete">${ic('trash')} Видалити платіж</button><p class="hint">Уже записані операції лишаться.</p>` : ''}
  </div></div>`;
}

function recCatSheet() {
  openSheet({ full: true, render: () => `${sheetHead(recEd.type === 'expense' ? 'Категорія витрати' : 'Категорія доходу')}
    <div class="sheet-b"><div class="cat-grid">${catsOf(recEd.type).map((c) => `<button class="cat-tile ${c.id === recEd.categoryId ? 'sel' : ''}" style="--c:${catColor(c)}" data-a="recCatSet" data-id="${c.id}"><span class="ico">${catIco(c)}</span><span>${esc(c.name)}</span></button>`).join('')}</div></div>` });
}

async function recSave() {
  const e = recEd;
  const v = U.calcExpr(String(e.amountStr || ''));
  if (!(v > 0)) return toast('Введіть суму');
  if (!e.categoryId || cat(e.categoryId)?.type !== e.type) return toast('Оберіть категорію');
  const r = {
    id: e.id ?? U.uid(), name: String(e.name ?? '').trim().slice(0, 60), type: e.type, categoryId: e.categoryId, accountId: e.accountId,
    amount: U.toMinor(v), currency: e.currency, every: e.every, day: e.day, start: e.start || U.today(), active: !!e.active,
    note: String(e.note ?? '').trim(), createdAt: e.createdAt ?? Date.now(),
  };
  if (e.every === 'year') r.month = e.month;
  if (e.lastDate) r.lastDate = e.lastDate;
  if (r.currency !== base()) ensureRate(r.currency);
  await put('recurring', r);
  closeSheet();
  refreshSheet();
  render();
  toast(e.id ? 'Платіж збережено' : `Додано: ${recName(r)} · ${recEvery(r)}`);
}

// ---------- Резервні копії ----------
async function shareOrDownload(name, text, mime) {
  const file = new File([text], name, { type: mime });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}

async function exportJson() {
  if (!await shareOrDownload(`hamanets-backup-${U.today()}.json`, JSON.stringify(snapshot(), null, 1), 'application/json')) return;
  state.settings.lastBackup = U.today();
  await saveSettings();
  render();
}

function exportCsv() {
  const q = (v) => /[",\n;]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
  const lines = ['date,account,category,amount,currency,description'];
  const d = (iso) => iso.split('-').reverse().join('/');
  for (const t of [...state.txs].reverse()) {
    const a = acc(t.accountId);
    if (t.type === 'transfer') {
      const to = acc(t.toAccountId);
      lines.push([d(t.date), a?.name, `To '${to?.name}'`, -U.fromMinor(t.amount), a?.currency, t.note ?? ''].map(q).join(','));
      lines.push([d(t.date), to?.name, `From '${a?.name}'`, U.fromMinor(t.toAmount ?? t.amount), to?.currency, t.note ?? ''].map(q).join(','));
    } else {
      lines.push([d(t.date), a?.name, (cat(t.categoryId) ?? NO_CAT).name, (t.type === 'expense' ? -1 : 1) * U.fromMinor(t.amount), a?.currency, t.note ?? ''].map(q).join(','));
    }
  }
  shareOrDownload(`hamanets-${U.today()}.csv`, '﻿' + lines.join('\n'), 'text/csv');
}

async function restoreJson(file) {
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.txs) || !Array.isArray(data.accounts)) throw new Error('bad');
    if (!confirm(`Відновити копію від ${data.exportedAt?.slice(0, 10) ?? '?'}: ${data.txs.length} операцій, ${data.accounts.length} рахунків? Поточні дані буде замінено.`)) return;
    await replaceAll(data);
    const dropped = data.txs.length - state.txs.length;
    if (dropped > 0) console.warn(`Пропущено пошкоджених операцій: ${dropped}`);
    ui.accountId = null;
    closeSheet();
    render();
    toast('Дані відновлено');
  } catch {
    toast('Це не схоже на резервну копію Гаманця');
  }
}

let persistAsked = false;
function persistStorage() {
  if (persistAsked) return;
  persistAsked = true;
  navigator.storage?.persist?.().catch(() => { });
}

// ---------- Обробники подій ----------
const actions = {
  tab: (d) => { if (tabCollapsed) return setTabCollapsed(false); ui.tab = d.id; if (d.id !== 'ops') { ui.opsCat = null; ui.opsType = null; } render(); scrollTo(0, 0); },
  settings: () => settingsSheet(),
  closeSheet: () => closeSheet(),
  toastAction: () => { const el = $('#toast'); el.classList.remove('show'); const f = el._action; el._action = null; return f?.(); },

  pickAccount: () => pickAccountSheet({
    title: 'Показати рахунок', allowAll: true, selected: ui.accountId,
    onPick: (id) => { ui.accountId = id || null; closeSheet(); render(); },
  }),
  pickAcc: (d) => pickAccCb?.(d.id),
  pickPeriod: () => pickPeriodSheet(),
  setPeriod: (d) => { ui.period.kind = d.kind; ui.period.custom = null; saveUi(); closeSheet(); render(); },
  goToday: () => { ui.period.anchor = U.today(); if (ui.period.kind === 'custom') ui.period.kind = 'month'; closeSheet(); render(); },
  setCustom: () => {
    let s = $('#pc-start').value, e = $('#pc-end').value;
    if (!s || !e) return toast('Оберіть обидві дати');
    if (s > e) [s, e] = [e, s];
    ui.period = { kind: 'custom', anchor: s, custom: { start: s, end: e } };
    closeSheet(); render();
  },
  periodShift: (d) => { ui.period.anchor = U.shiftAnchor(ui.period.kind, ui.period.anchor, +d.dir); render(); },
  openSummary: () => openSummary(),
  goOps: (d) => { while (sheets.length) closeSheet(); ui.tab = 'ops'; ui.opsCat = d.cat || null; ui.opsSearch = ''; render(); scrollTo(0, 0); },
  clearOpsCat: () => { ui.opsCat = null; render(); },
  opsCatPick: () => opsCatSheet(),
  opsCatSet: (d) => { ui.opsCat = d.id || null; closeSheet(); render(); },
  opsType: (d) => { ui.opsType = d.type || null; render(); },
  tabExpand: () => setTabCollapsed(false),
  openMono: () => monoSheet(),
  monoCheck: () => monoCheck(),
  monoLoad: () => monoLoad(),
  monoForget: async () => { if (!confirm('Видалити токен monobank з цього телефона?')) return; state.mono = null; await saveMono(); closeSheet(); refreshSheet(); toast('Токен видалено'); },
  monoCat: (d) => monoCatSheet(+d.i),
  monoCatSet: (d) => { const x = mono.cands[+d.i]; x.tx.categoryId = d.id; x.needsCat = false; if (!x.transfer) x.on = true; closeSheet(); refreshSheet(); },
  monoLink: (d) => { const x = mono.cands[+d.i]; x.linked = !x.linked; if (x.linked) x.on = false; refreshSheet(); },
  monoAdd: () => monoAdd(),
  openRecurring: () => recListSheet(),
  recNew: () => openRecEditor(),
  recEdit: (d) => openRecEditor({ id: d.id }),
  recGuess: (d) => { const g = recGuessList[+d.i]; if (g) openRecEditor({ preset: { name: g.name, type: g.type, categoryId: g.categoryId, accountId: g.accountId, currency: acc(g.accountId)?.currency ?? base(), amount: g.amount, day: g.day } }); },
  recPay: (d) => recPay(d.id, d.date),
  recMenu: (d) => recMenu(d.id, d.date),
  recDueAll: () => recDueSheet(),
  recChange: (d) => recChange(d.id, d.date),
  recSkip: (d) => recSkip(d.id, d.date),
  recType: (d) => { if (recEd.type === d.v) return; recEd.type = d.v; if (cat(recEd.categoryId)?.type !== d.v) recEd.categoryId = null; refreshSheet(); },
  recEvery: (d) => { recEd.every = d.v; if (d.v === 'week' && recEd.day > 7) recEd.day = 1; refreshSheet(); },
  recPickCat: () => recCatSheet(),
  recCatSet: (d) => { recEd.categoryId = d.id; closeSheet(); refreshSheet(); },
  recSave: () => recSave(),
  recDelete: async () => { if (!confirm(`Видалити платіж «${recName(recEd)}»? Записані операції лишаться.`)) return; await remove('recurring', recEd.id); closeSheet(); refreshSheet(); render(); toast('Платіж видалено'); },
  recFromTx: () => {
    const t = ed.orig, a = acc(t.accountId);
    closeSheet();
    openRecEditor({ preset: { name: t.note || '', type: t.type, categoryId: t.categoryId, accountId: t.accountId, currency: a?.currency ?? base(), amount: t.amount,
      day: +t.date.slice(8, 10), month: +t.date.slice(5, 7), start: t.date, lastDate: t.date } });
  },
  toggleHide: () => { state.settings.hideAmounts = !state.settings.hideAmounts; saveSettings(); render(); },

  addTx: (d) => openEditor({ type: d.type, categoryId: d.cat || null }),
  editTx: (d) => {
    const t = state.txs.find((x) => x.id === d.id);
    if (t?.type === 'transfer') openTransfer(t); else if (t) openEditor({ tx: t });
  },
  key: (d) => edKey(d.k),
  edType: (d) => { if (ed.type === d.type) return; ed.type = d.type; if (cat(ed.categoryId)?.type !== d.type) ed.categoryId = null; refreshSheet(); },
  edPickCat: () => { ed.step = 'category'; ed.pending = false; refreshSheet(); },
  edQuick: (d) => { ed.categoryId = d.id; refreshSheet(); },
  edSuggest: (d) => { ed.categoryId = d.id; refreshSheet(); },
  edCat: (d) => {
    ed.categoryId = d.id; ed.step = 'amount';
    if (ed.pending && edValue() > 0) return saveEditor();
    refreshSheet();
  },
  edPickAcc: () => pickAccountSheet({ selected: ed.accountId, onPick: (id) => { ed.accountId = id; closeSheet(); refreshSheet(); } }),
  edOk: () => saveEditor(),
  edDelete: () => { const id = ed.id; closeSheet(); return deleteTx(id); },

  transfer: () => openTransfer(),
  trSave: () => saveTransfer(),
  trDelete: () => { const id = tr.id; closeSheet(); return deleteTx(id); },

  editAccount: (d) => openAccountEditor(d.id),
  accIcon: (d) => { accEd.icon = d.v; refreshSheet(); },
  accColor: (d) => { accEd.color = d.v; refreshSheet(); },
  accSave: () => saveAccount(),
  accShow: () => { ui.accountId = accEd.id; ui.tab = 'ops'; closeSheet(); render(); },
  accDelete: async () => {
    const id = accEd.id;
    const linked = state.txs.filter((t) => t.accountId === id || t.toAccountId === id);
    if (accounts().length <= 1) return toast('Має лишитися хоча б один рахунок');
    const nTr = linked.filter((t) => t.type === 'transfer').length;
    if (!confirm(`Видалити рахунок «${accEd.name}»${linked.length ? ` і ${linked.length} його операцій` : ''}?${nTr ? `\n\nСеред них ${nTr} переказів — баланс інших рахунків теж зміниться.` : ''}`)) return;
    await removeMany('txs', linked.map((t) => t.id));
    await remove('accounts', id);
    if (ui.accountId === id) ui.accountId = null;
    closeSheet(); render(); toast('Рахунок видалено');
  },

  openCategories: () => categoriesSheet(),
  catTab: (d) => { ui.catTab = d.v; refreshSheet(); },
  catMove: (d) => moveCategory(d.id, +d.dir),
  editCategory: (d) => openCategoryEditor({ id: d.id, type: d.type }),
  catType: (d) => { catEd.type = d.v; if (!catEd.id) { catEd.color = freeColor(d.v); autoIcon(catEd); } refreshSheet(); },
  catIconPick: (d) => { catEd.icon = d.v; catEd.autoIcon = false; refreshSheet(); },
  catColor: (d) => { catEd.color = d.v; refreshSheet(); },
  catSave: () => saveCategory(),
  catDelete: () => deleteCategory(),

  editBudget: (d) => openBudgetEditor(d.id),
  statsShift: (d) => {
    if (ui.statsMode === 'year') ui.statsYear += +d.dir;
    else { const [y, m] = ui.statsMonth.split('-').map(Number); const t = new Date(y, m - 1 + +d.dir, 1); ui.statsMonth = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`; }
    render();
  },
  statsMode: (d) => { ui.statsMode = d.m; if (d.m === 'year') ui.statsYear = +ui.statsMonth.slice(0, 4); render(); scrollTo(0, 0); },
  statsCatM: (d) => { ui.period = { kind: 'month', anchor: `${ui.statsMonth}-01`, custom: null }; saveUi(); ui.tab = 'ops'; ui.opsCat = d.cat; ui.opsSearch = ''; render(); scrollTo(0, 0); },
  statsMonth: (d) => { ui.period = { kind: 'month', anchor: `${d.m}-01`, custom: null }; saveUi(); ui.tab = 'home'; render(); scrollTo(0, 0); },
  statsCat: (d) => {
    ui.period = { kind: 'year', anchor: `${ui.statsYear}-01-01`, custom: null };
    ui.tab = 'ops'; ui.opsCat = d.cat; ui.opsSearch = ''; render(); scrollTo(0, 0);
  },
  budgetShift: (d) => { ui.budgetAnchor = U.shiftAnchor('month', ui.budgetAnchor, +d.dir); render(); },
  bSave: async () => {
    const v = U.calcExpr(String(bEd.amount));
    if (!(v > 0)) return toast('Введіть ліміт');
    await put('budgets', { id: bEd.id ?? U.uid(), categoryId: bEd.categoryId || null, amount: U.toMinor(v) });
    closeSheet(); render();
  },
  bDelete: async () => { await remove('budgets', bEd.id); closeSheet(); render(); },

  openImport: () => importSheet(),
  impGo: () => runImport(),
  nbuRates: () => fetchNbu(),
  exportJson: () => exportJson(),
  exportCsv: () => exportCsv(),
  theme: (d) => { state.settings.theme = d.v; saveSettings(); applyTheme(); refreshSheet(); },
  wipe: async () => {
    if (!confirm('Стерти ВСІ операції, рахунки, категорії й бюджети? Це не можна скасувати.')) return;
    if (!confirm('Точно? Радимо спершу зберегти резервну копію.')) return;
    await resetToDefaults();
    ui.accountId = null;
    closeSheet(); render(); toast('Дані стерто');
  },
};

const inputs = {
  opsSearch: (el) => { ui.opsSearch = el.value; $('#ops-list').innerHTML = opsList(); },
  edNote: (el) => { ed.note = el.value; updateEdSuggest(); }, // без перерендеру поля — фокус і клавіатура лишаються
  edDate: (el) => { if (el.value) { ed.date = el.value; refreshSheet(); } },
  trFrom: (el) => { tr.from = el.value; tr.toTouched = false; if (tr.from === tr.to) tr.to = accounts().find((a) => a.id !== tr.from)?.id; refreshSheet(); trAutoTo(); },
  trTo: (el) => { tr.to = el.value; tr.toTouched = false; refreshSheet(); trAutoTo(); },
  trAmount: (el) => { tr.amount = el.value; trAutoTo(); },
  trToAmount: (el) => { tr.toAmount = el.value; tr.toTouched = true; },
  trDate: (el) => { tr.date = el.value; },
  trNote: (el) => { tr.note = el.value; },
  accName: (el) => { accEd.name = el.value; },
  accCur: (el) => { accEd.currency = el.value; },
  accInit: (el) => { accEd.initial = el.value; },
  accExcl: (el) => { accEd.excludeFromTotal = el.checked; },
  catName: (el) => { catEd.name = el.value; autoIcon(catEd, el.closest('.sheet')); },
  catIcon: (el) => { catEd.icon = el.value.trim(); const i = el.closest('.sheet').querySelector('.cat-tile .ico'); if (i) i.textContent = catEd.icon; },
  bCat: (el) => { bEd.categoryId = el.value; },
  bAmount: (el) => { bEd.amount = el.value; },
  baseCur: (el) => { changeBase(el.value).catch((e) => toast('Помилка: ' + e.message)); },
  rate: (el) => {
    const v = U.calcExpr(el.value);
    if (v > 0) { state.settings.rates[el.dataset.cur] = v; state.settings.autoRates = false; saveSettings(); render(); refreshSheet(); }
  },
  monoToken: (el) => { mono.token = el.value; },
  monoCard: async (el) => { const s = new Set(state.mono.cards ?? []); if (el.checked) s.add(el.dataset.id); else s.delete(el.dataset.id); state.mono.cards = [...s]; await saveMono(); refreshSheet(); },
  monoMap: async (el) => { state.mono.cardMap = { ...(state.mono.cardMap ?? {}), [el.dataset.id]: el.value }; await saveMono(); },
  monoSince: (el) => { mono.since = el.value; },
  monoOn: (el) => { const x = mono.cands[+el.dataset.i]; x.on = el.checked; refreshSheet(); },
  recName: (el) => { recEd.name = el.value; },
  recAmount: (el) => { recEd.amountStr = el.value; },
  recCur: (el) => { recEd.currency = el.value; },
  recAcc: (el) => { recEd.accountId = el.value; },
  recDay: (el) => { recEd.day = +el.value; refreshSheet(); },
  recMonth: (el) => { recEd.month = +el.value; refreshSheet(); },
  recStart: (el) => { recEd.start = el.value; refreshSheet(); },
  recNote: (el) => { recEd.note = el.value; },
  recActive: (el) => { recEd.active = el.checked; refreshSheet(); },
  hideAmounts: async (el) => { state.settings.hideAmounts = el.checked; await saveSettings(); refreshSheet(); render(); },
  multiAcc: async (el) => {
    state.settings.multiAccount = el.checked;
    await saveSettings();
    refreshSheet(); render();
  },
  impWipe: (el) => { imp.wipe = el.checked; prepareImport(); refreshSheet(); },
  impDateOrder: (el) => {
    const r = parseMonefy(imp.text, { dateOrder: el.value });
    Object.assign(imp, { records: r.records, errors: r.errors, dateOrder: el.value });
    prepareImport(); refreshSheet();
  },
  importFile: async (el) => {
    const f = el.files[0];
    if (!f) return;
    const text = await readText(f);
    const { records, errors, dateOrder, dateAmbiguous } = parseMonefy(text);
    if (!records.length) { toast(errors[0] ?? 'Не вдалося прочитати файл'); return; }
    imp = { stage: 'preview', fileName: f.name, text, records, errors, dateOrder, dateAmbiguous, wipe: state.txs.length === 0 };
    prepareImport();
    refreshSheet();
  },
  restoreJson: (el) => { if (el.files[0]) restoreJson(el.files[0]); },
};

// Monefy може зберегти CSV у UTF-16 або Windows-1251 — пробуємо кілька кодувань.
async function readText(file) {
  const buf = await file.arrayBuffer();
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1251').decode(buf); }
}

// Поки виконується async-дія (збереження, імпорт…), інші тапи ігноруємо — інакше подвійний тап дублює дані.
let busy = false;
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-a]');
  if (!el || el.disabled || busy) return;
  const fn = actions[el.dataset.a];
  if (!fn) return;
  const r = fn(el.dataset, el, e);
  if (r instanceof Promise) {
    busy = true;
    try { await r; } catch (err) { console.error(err); toast('Помилка: ' + (err?.message ?? err)); } finally { busy = false; }
  }
});

const onInput = (e) => {
  const el = e.target.closest('[data-in]');
  if (!el) return;
  const type = el.type;
  // select/checkbox/file/date — на change; текст — на input
  const wantsChange = el.tagName === 'SELECT' || ['checkbox', 'file', 'date'].includes(type) || el.dataset.in === 'rate';
  if ((e.type === 'change') !== wantsChange) return;
  inputs[el.dataset.in]?.(el, e);
};
document.addEventListener('input', onInput);
document.addEventListener('change', onInput);

// Помітний відгук на натискання (зауваження Дениса Д2): клас .pressed тримається ще 150 мс після відпускання,
// бо :active на швидкому тапі iPhone майже не видно, а вібрації в PWA на iOS немає.
const PRESSABLE = '.keypad button, .ring-cat, .ring-center, .cat-tile, .big, .ok-btn, .btn, .chip, .tab, .row, .budget, .icon-btn, .period-label, .big-title-btn, .btn-mid, .balance-bar, .pill-btn, .s-bud, .ed-suggest, .seg-glass button, .seg button, .ed-types button, .ed-quick button, .ed-cat, .due-pay, .due-n, .rec-cat, .icon-grid button, .color-grid button';
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest(PRESSABLE);
  if (!el || el.disabled) return;
  el.classList.add('pressed');
  const release = () => setTimeout(() => el.classList.remove('pressed'), 150);
  el.addEventListener('pointerup', release, { once: true });
  el.addEventListener('pointercancel', release, { once: true });
}, { passive: true });

// Клавіатура (зручно на комп'ютері)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheets.length) { closeSheet(); return; }
  if (!ed || ed.step !== 'amount' || sheets[sheets.length - 1]?.render !== renderEditor) return;
  if (e.target.matches('input, textarea, select')) { if (e.key === 'Enter') e.target.blur(); return; }
  const map = { '*': '×', '/': '÷', '-': '−', '+': '+', '.': ',', ',': ',', Backspace: 'back' };
  if (/^\d$/.test(e.key)) edKey(e.key);
  else if (map[e.key]) edKey(map[e.key]);
  else if (e.key === 'Enter') saveEditor();
  else return;
  e.preventDefault();
});

// Свайп по діаграмі — попередній/наступний період
let touchX = null, touchY = null;
document.addEventListener('touchstart', (e) => {
  if (!e.target.closest('#ring')) { touchX = null; return; }
  touchX = e.touches[0].clientX; touchY = e.touches[0].clientY;
}, { passive: true });
document.addEventListener('touchend', (e) => {
  if (touchX === null || ui.period.kind === 'all' || ui.period.kind === 'custom') return;
  const dx = e.changedTouches[0].clientX - touchX, dy = e.changedTouches[0].clientY - touchY;
  touchX = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    ui.period.anchor = U.shiftAnchor(ui.period.kind, ui.period.anchor, dx < 0 ? 1 : -1);
    render();
  }
}, { passive: true });

// Якщо застосунок повернувся з фону вже наступного дня — «сьогодні» має зсунутися.
let lastToday = U.today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const t = U.today();
  if (t === lastToday) return;
  if (ui.period.anchor === lastToday) ui.period.anchor = t;
  if (ui.budgetAnchor === lastToday) ui.budgetAnchor = t;
  lastToday = t;
  if (!sheets.length) render();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
document.addEventListener('visibilitychange', async () => { if (document.hidden) return; await recSync().catch(() => { }); if (!sheets.length && ui.tab === 'home') render(); });

// Автооновлення: на сайті лежить version.json; якщо версія новіша — перезавантажуємось
// (лише коли не відкрито жодної шторки, і не частіше ніж раз на 5 хв, щоб не зациклитись).
let lastUpdateCheck = 0;
async function checkUpdate() {
  if (location.protocol === 'file:' || !navigator.onLine || Date.now() - lastUpdateCheck < 60e3) return;
  lastUpdateCheck = Date.now();
  try {
    const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    const { version } = await res.json();
    if (!version || version === APP_VERSION || sheets.length) return;
    let last = 0;
    try { last = +localStorage.getItem('hamanets-reload') || 0; } catch { }
    if (Date.now() - last < 5 * 60e3) return;
    try { localStorage.setItem('hamanets-reload', String(Date.now())); } catch { }
    await (await navigator.serviceWorker?.getRegistration())?.update().catch(() => { });
    location.reload();
  } catch { /* офлайн або файлу ще немає */ }
}

// ---------- Старт ----------
(async () => {
  try {
    await load();
  } catch (err) {
    $('#app').innerHTML = `<div class="empty">Не вдалося відкрити сховище даних.<br><small>${esc(err?.message ?? err)}</small></div>`;
    return;
  }
  await recSync().catch(() => { });
  render();
  // Раз на день тихо оновлюємо курси НБУ, якщо є рахунки в іншій валюті
  const st = state.settings;
  if (st.autoRates !== false && st.ratesFetched !== U.today() && state.accounts.some((a) => a.currency !== st.baseCurrency) && navigator.onLine) {
    fetchNbu({ silent: true });
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => { });
    checkUpdate();
  }
  setTimeout(monoAutoCheck, 1500);
})();

// Для налагодження в консолі
window.__hamanets = { state, ui, render };
