// Дата праздника: [месяц, число]. Сейчас 25 декабря. Для 7 января (православное Рождество) замените на [1, 7].
const GOAL = [12, 25], WINDOW = 25, RU = "ru", DATE = { weekday: "short", day: "numeric", month: "long" };
// from start.js, as it is
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const nextOccurrence = (month, n, now, zone) => { const today = dayOf(now, zone), year = partsOf(today).year; for (let y = year; y <= year + 8; y++) { const day = dayAt(y, +month, +n); if (day >= today && partsOf(day).n === +n) return day; } return undefined; };
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const draw = (d, w, h, paint) => Path({ d, width: w, height: h, ...paint });
const system = ({ ground, well, ink, gray, accent }) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }), gray,
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, design: "rounded", ...FULL } }; };

const P = (light, dark) => ({ light, dark }), INK = "#FFFFFF", GOLD = "#FFD166", TREE = "#3DBE6C", WOOD = "#C58A4B", LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const { t, second, gray, root: base } = system({ ground: P("#0F3D2E", "#0A2A20"), well: P("#17503C", "#103A2B"), ink: INK, gray: "#FFFFFFC2", accent: INK });
const word = n => { const a = n % 100, b = n % 10; return a > 10 && a < 15 ? "дней" : b === 1 ? "день" : b > 1 && b < 5 ? "дня" : "дней"; };
const info = ctx => {
  const today = dayOf(ctx.now, ctx.timeZone), xmas = nextOccurrence(GOAL[0], GOAL[1], ctx.now, ctx.timeZone), left = xmas - today;
  let weekend = 0; for (let d = today; d < xmas && weekend < 200; d++) if ([0, 6].includes(partsOf(d).weekday)) weekend++;
  return { today, xmas, left, weekend, opened: Math.min(Math.max(WINDOW - left, 0), WINDOW) };
};
// The motif: a fir tree of 3 flat tiers. The fill rises from the bottom as the days pass: 25 days before the date it is empty, on the day it is full and the star is gold.
const TIERS = [[0.13, 0.44, 0.27], [0.32, 0.67, 0.37], [0.53, 0.9, 0.47]];
const tier = (apex, base, hw, top = apex) => { const k = hw * (top - apex) / (base - apex); return [["M", 0.5 - k, top], ["L", 0.5 + k, top], ["L", 0.5 + hw, base], ["L", 0.5 - hw, base], ["Z"]]; };
const tree = (h, i) => {
  const w = h * 0.8, cut = 0.9 - 0.77 * i.opened / WINDOW, fill = TIERS.flatMap(([a, b, hw]) => (cut >= b ? [] : tier(a, b, hw, Math.max(cut, a))));
  return ZStack({ align: "top", width: w, height: h, label: "Ёлка: открыто " + i.opened + " дней из " + WINDOW },
    draw(TIERS.flatMap(([a, b, hw]) => tier(a, b, hw)), w, h, { fill: { color: INK, opacity: 0.18 } }),
    fill.length ? draw(fill, w, h, { fill: TREE }) : null,
    draw([["M", 0.43, 0.9], ["L", 0.57, 0.9], ["L", 0.57, 1], ["L", 0.43, 1], ["Z"]], w, h, { fill: WOOD }),
    Icon("star", { font: h < 160 ? 17 : 28, style: "fill", color: i.left === 0 ? GOLD : { color: INK, opacity: 0.55 } }));
};
const value = i => (i.left === 0 ? "Сегодня" : i.left + " " + word(i.left));
const facts = (i, h) => VStack({ spacing: 0, maxWidth: "infinity" }, [["Сегодня", sayDay(i.today, RU, DATE)], ["Рождество", sayDay(i.xmas, RU, DATE)], ["Суббот и воскресений", i.weekend]]
  .map(([k, v]) => HStack({ height: h, spacing: 8 }, second(k, 15, LEFT), t(v, 15, "semibold", { minScale: 0.8 }))));
const year = (i, w, rows = 7) => {
  const y = partsOf(i.today).year, first = dayAt(y, 1, 1), n = dayAt(y + 1, 1, 1) - first, cols = Math.ceil(n / rows), xm = dayAt(y, GOAL[0], GOAL[1]) - first, k = i.today - first;
  return VStack({ align: "leading", spacing: 8, ...LEFT }, second(y + " год · день " + (k + 1) + " из " + n, 15),
    Dots({ data: Array.from({ length: n }, (_, d) => (d <= k ? 1 : d === xm ? 0.5 : 0)), rows, gap: 0.3, shape: "rounded", color: INK, today: k, width: w, height: Math.floor(w / cols * rows), label: "Год по дням, прошедшие дни закрашены, Рождество отмечено полутоном" }));
};

widget = {
  layout: 2,
  initialState: {},
  refreshMinutes: 720,
  timeline(ctx) { return midnights(ctx.now); },   // the count goes down at midnight, with no code that runs then
  render(ctx) {
    const i = info(ctx), f = ctx.family, W = ctx.width - 40, H = ctx.height - 40, now = i.left === 0, root = { ...base, align: "leading", spacing: 8 };
    const lab = second(now ? "Рождество" : "До Рождества", 15), date = sayDay(i.xmas, RU, DATE);
    const num = (big, o = {}) => t(now ? "Сегодня" : i.left, big, "bold", { minScale: 0.6, contentTransition: "numericText", accentable: true, ...o });
    const numWord = (big, small) => VStack({ align: "leading", spacing: 2, ...LEFT }, num(now ? 28 : big), now ? null : t(word(i.left), small, "semibold", { color: gray }));
    if (f === "small") {
      if (now) return VStack({ ...root, spacing: 6 }, t("Рождество", 20, "bold", { minScale: 0.8, accentable: true }), second("Сегодня", 15), ZStack({ height: 64, maxWidth: "infinity" }, tree(64, i)));
      return VStack({ ...root, spacing: 6 }, lab, HStack({ spacing: 6 }, numWord(34, 15), tree(76, i)));
    }
    if (f === "medium")
      return HStack({ ...root, spacing: 12, align: "center" }, VStack({ align: "leading", spacing: 4, ...LEFT }, lab, t(value(i), 48, "bold", { minScale: 0.5, contentTransition: "numericText", accentable: true }), second(date, 15)), tree(H, i));
    if (f === "large") return VStack({ ...root, spacing: 12 }, lab, HStack({ spacing: 12, height: H - 150 }, numWord(48, 20), tree(H - 150, i)), facts(i, 36));
    if (f === "extraLarge") {
      const th = 170;
      return VStack({ ...root, spacing: 16 }, lab, HStack({ spacing: 12, height: th }, numWord(48, 20), tree(th, i)), facts(i, 44), year(i, W, 10), Spacer());
    }
    // extraWide: 2 columns of equal width, 32 apart
    const cw = (W - 32) / 2;
    return HStack({ ...root, spacing: 32, align: "top" }, VStack({ align: "leading", spacing: 8, width: cw }, lab, HStack({ spacing: 12, height: H - 26 }, numWord(48, 20), tree(H - 26, i))),
      VStack({ align: "leading", spacing: 16, width: cw }, facts(i, 56), year(i, cw)));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const i = info(ctx); return Gauge({ value: i.opened, min: 0, max: WINDOW, valueLabel: String(i.left), label: "дн.", style: "circularCapacity" }); },
    rectangular: ctx => { const i = info(ctx); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      Text("До Рождества", { font: 15, weight: "semibold", lineLimit: 1 }), Text(value(i), { font: 15, lineLimit: 1 }), Progress({ value: i.opened, total: WINDOW })); },
    inline: ctx => { const i = info(ctx); return Text(i.left === 0 ? "Сегодня Рождество" : "До Рождества: " + value(i), { lineLimit: 1, minScale: 0.6 }); },
  },
};
