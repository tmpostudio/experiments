/* Embedded app demo behaviour (demo/portfolio.html, shown in the homepage hero iframe).
   Ported from the compiled React route demo.portfolio-*.js (the server HTML is missing everything
   rendered on the client). Covers:
   - the portfolio chart (Recharts in the source): generated history, Value / Return / Allocation tabs,
     the 1D-All range switcher, axis ticks and labels, the 300ms Recharts draw-in
   - the swap card's scripted "play" (types 250 USDC, fetches a quote, unfolds the price banner),
     driven by postMessage from the hero (demoMessages), plus manual typing, Half / Max and flip
   - the spotlight that clicks on app links open ("Open Swap on Kamino")
   - dismissing "For you" cards and the Positions / Rewards / Activity tabs
   Not ported: chart hover tooltips and the hide-balance toggle. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const flag = (el, name, on) => (on ? el.setAttribute(name, '') : el.removeAttribute(name));
  const SVGNS = 'http://www.w3.org/2000/svg';

  /* ---------- Formatting (bp.formatUsdFull, formatPercent, Tp significant digits) ---------- */
  const nf = {};
  const num = (v, min, max) =>
    (nf[`${min}:${max}`] ||= new Intl.NumberFormat('en-US', { minimumFractionDigits: min, maximumFractionDigits: max })).format(v);
  const usd = (v) => (v === 0 ? '$0.00' : `${v < 0 ? '-' : ''}$${num(Math.abs(v), 2, 2)}`);
  const plusUsd = (v) => (v > 0 ? `+${usd(v)}` : usd(v));
  const plusPct = (v) => `${v > 0 ? '+' : v < 0 ? '-' : ''}${num(Math.abs(v), 2, 2)}%`;
  // Round to `digits` significant digits counted across the whole number (mode 'total'), trim zeros
  const sig = (v, digits = 6) => {
    if (!v) return '0';
    const e = Math.floor(Math.log10(Math.abs(v)));
    const dp = e + 1 >= digits ? 0 : e >= 0 ? digits - (e + 1) : -e - 1 + (digits - 1);
    return String(Number(v.toFixed(dp)));
  };
  const toneClass = (v) => (v === 0 ? 'text-muted-foreground' : v < 0 ? 'text-destructive' : 'text-success');

  /* ---------- Demo data (fh / gh / vh / yh) ---------- */
  const TOTAL = 72120.1; // ph
  const END = Date.UTC(2026, 0, 31, 16, 0) / 1e3; // mh
  const DAY = 86400;
  const RANGES = {
    '1d': { label: '1D', points: 96, span: DAY, gain: 0.006, vol: 0.0012, seed: 11 },
    '1w': { label: '1W', points: 84, span: 7 * DAY, gain: 0.018, vol: 0.003, seed: 23 },
    '1m': { label: '1M', points: 120, span: 30 * DAY, gain: 0.042, vol: 0.006, seed: 37 },
    '1y': { label: '1Y', points: 140, span: 365 * DAY, gain: 0.38, vol: 0.016, seed: 41 },
    all: { label: 'All', points: 160, span: 540 * DAY, gain: 0.72, vol: 0.02, seed: 53 },
  };
  const RANGE_KEYS = ['1d', '1w', '1m', '1y', 'all'];
  const rng = (seed) => {
    let t = seed >>> 0;
    return () => {
      t = (t + 1831565813) >>> 0;
      let e = t;
      e = Math.imul(e ^ (e >>> 15), e | 1);
      e ^= e + Math.imul(e ^ (e >>> 7), e | 61);
      return ((e ^ (e >>> 14)) >>> 0) / 4294967296;
    };
  };
  // A seeded random walk, bent so it starts at TOTAL / (1 + gain) and ends exactly at TOTAL
  const history = (key) => {
    const { points, span, gain, vol, seed } = RANGES[key];
    const rand = rng(seed), last = points - 1, walk = [0];
    for (let i = 1; i < points; i++) {
      const jump = rand() < 0.05 ? 4 : 1;
      walk.push(walk[i - 1] + (rand() + rand() - 1) * vol * jump);
    }
    const lo = Math.log(TOTAL / (1 + gain)), hi = Math.log(TOTAL);
    const values = walk.map((w, i) => {
      const p = i / last;
      return i === last ? TOTAL : Math.round(Math.exp(w - p * walk[last] + lo + p * (hi - lo)) * 100) / 100;
    });
    return values.map((v, i) => ({ t: Math.round(END - span * (1 - i / last)) * 1000, value: v, ret: v - values[0] }));
  };
  const netReturn = (pts) => {
    const first = pts[0].value, diff = pts.at(-1).value - first;
    return { usd: diff, ratio: diff / first };
  };
  // Sh: allocation slices
  const SLICES = [
    ['Earn', 46, 'bg-success'],
    ['Multiply', 31, 'bg-chart-5'],
    ['Borrowing', 23, 'bg-secondary'],
  ].map(([title, pct, color]) => ({ title, pct, color, value: Math.round(TOTAL * pct) / 100 }));

  /* ---------- Axis scale (Zp) and tick labels (jp) ---------- */
  const fix = (v) => {
    const n = Number(v.toPrecision(14));
    return Object.is(n, -0) ? 0 : n;
  };
  const NICE = [1, 2, 2.5, 5, 10];
  const niceStep = (v) => {
    const p = 10 ** Math.floor(Math.log10(v));
    const m = NICE.reduce((a, n) => (Math.abs(n - v / p) <= Math.abs(a - v / p) ? n : a));
    return fix(m * p);
  };
  const nextStep = (v) => {
    const p = 10 ** Math.floor(Math.log10(v)), n = (v * (1 + 2 ** -52)) / p;
    return fix((NICE.find((x) => x >= n) ?? 10) * p);
  };
  const tickIdx = (min, max, lo, hi, step) => {
    const a = Math.ceil(lo / step - 1e-12), b = Math.floor(hi / step + 1e-12);
    const run = Array.from({ length: b - a + 1 }, (_, i) => a + i);
    return [...new Set([...run, Math.floor(min / step), Math.ceil(max / step)])].sort((x, y) => x - y);
  };
  const MIN_TICKS = 5, MAX_TICKS = 6;
  function scale(values) {
    const min = Math.min(...values), max = Math.max(...values);
    const span = max - min || Math.max(Math.abs(max) * 0.1, 1);
    const lo = min < 0 ? min - span / 7 : Math.max(0, min - span / 7);
    const hi = max + (2 * span) / 7;
    let step = niceStep((hi - lo) / 5), idx = tickIdx(min, max, lo, hi, step);
    while (idx.length > MAX_TICKS) {
      step = nextStep(step);
      idx = tickIdx(min, max, lo, hi, step);
    }
    while (idx.length < MIN_TICKS) {
      const down = idx[0] - 1, up = idx.at(-1) + 1;
      const dv = fix(down * step), uv = fix(up * step);
      const costDown = min >= 0 && dv < 0 ? Infinity : Math.max(0, lo - dv);
      if (costDown < Math.max(0, uv - hi)) idx.unshift(down);
      else idx.push(up);
    }
    const ticks = idx.map((i) => fix(i * step));
    return { ticks, step, domain: [Math.min(lo, ticks[0]), Math.max(hi, ticks.at(-1))] };
  }
  const decimals = (v) => {
    const s = String(fix(v)), i = s.indexOf('.');
    return Math.min(8, i < 0 ? 0 : s.length - i - 1);
  };
  const UNITS = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K'], [1, '']];
  function axisLabel(v, step, axisMax) {
    const cur = (min, max) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: min, maximumFractionDigits: max });
    if (axisMax < 10 || step < 1) return cur(2, Math.max(2, decimals(step))).format(v);
    if (step < 1000) return cur(0, decimals(step)).format(v);
    if (v === 0) return '$0';
    const a = Math.abs(v), sign = v < 0 ? '-' : '';
    const unit = (x) => UNITS.find(([u]) => x >= u) ?? [1, ''];
    const dp = decimals(step / unit(a)[0]);
    if (a <= 1) return `${sign}$${num(a, 0, dp)}`;
    const [u, sym] = unit(a);
    return `${sign}$${num(a / u, 0, dp)}${sym}`;
  }

  /* ---------- X-axis labels (nm, overlay placement) ---------- */
  const CHAR_W = 7; // Yf: estimated px per label character
  const labelW = (labels) => Math.max(0, ...labels.map((l) => l.length)) * CHAR_W;
  const spread = (len, n) => {
    n = Math.min(n, len);
    return n <= 0 ? [] : n === 1 ? [0] : Array.from({ length: n }, (_, i) => Math.round((i * (len - 1)) / (n - 1)));
  };
  const fitCount = (width, labels, n) => {
    const w = labelW(labels);
    if (!width || n <= 2 || w === 0) return n;
    return Math.min(n, Math.max(2, 1 + Math.floor(width / (w / 2 + w + 12))));
  };
  const multiYear = (ts) => new Set(ts.map((t) => new Date(t).getUTCFullYear())).size > 1;
  const dateFmt = (ts) => {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', ...(multiYear(ts) ? { year: 'numeric' } : {}) });
    return (t) => f.format(new Date(t));
  };
  const timeFmt = (ts, withDate) => {
    const f = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
      ...(withDate ? { month: 'short', day: 'numeric', ...(multiYear(ts) ? { year: 'numeric' } : {}) } : {}),
    });
    return (t) => f.format(new Date(t));
  };
  const MAX_LABELS = 5;
  function xLabels(ts, timeOfDay, width) {
    const full = timeOfDay ? timeFmt(ts, true) : dateFmt(ts);
    const first = fitCount(width, spread(ts.length, MAX_LABELS).map((i) => full(ts[i])), MAX_LABELS);
    const short = timeOfDay && first < MAX_LABELS;
    const fmt = short ? timeFmt(ts, false) : full;
    const sameDay = timeOfDay && ts.length > 1 && fmt(ts[0]) === fmt(ts.at(-1));
    const make = (n) => spread(ts.length, n).map((i, k) => (k === 0 && sameDay ? full(ts[i]) : fmt(ts[i])));
    let n = short ? fitCount(width, make(MAX_LABELS), MAX_LABELS) : first;
    while (n > 2 && width) {
      const labels = make(n);
      const boxes = spread(ts.length, n).map((i, k) => {
        const w = labelW([labels[k]]), p = ts.length === 1 ? 0.5 : i / (ts.length - 1);
        const left = p * width - (p === 0 ? 0 : p === 1 ? 1 : 0.5) * w;
        return { left, right: left + w };
      });
      if (boxes.every((b, k) => k === 0 || b.left - boxes[k - 1].right >= 12)) break;
      n--;
    }
    return spread(ts.length, n).map((i, k) => ({ p: ts.length === 1 ? 0.5 : i / (ts.length - 1), text: make(n)[k] }));
  }

  /* ---------- Time-series chart (gm + lm, drawn by Recharts in the source) ---------- */
  const ANIM_MS = 300; // animationDuration
  const easeCss = (x1, y1, x2, y2) => {
    const bx = (t) => 3 * x1 * t * (1 - t) ** 2 + 3 * x2 * t * t * (1 - t) + t ** 3;
    const by = (t) => 3 * y1 * t * (1 - t) ** 2 + 3 * y2 * t * t * (1 - t) + t ** 3;
    return (x) => {
      let lo = 0, hi = 1;
      for (let i = 0; i < 20; i++) {
        const m = (lo + hi) / 2;
        if (bx(m) < x) lo = m;
        else hi = m;
      }
      return by((lo + hi) / 2);
    };
  };
  const ease = easeCss(0.25, 0.1, 0.25, 1); // Recharts' default 'ease'
  const PAD_Y = 8, TICK_GAP = 14; // YAxis padding {top:8,bottom:8}; tickSize 6 + tickMargin 8
  let uid = 0;

  // series: { key, color, halo(lastValue), negative? }
  function createChart(host, series) {
    const id = `demo-chart-${++uid}`;
    const wrap = host.querySelector('.recharts-wrapper') || host;
    wrap.replaceChildren();
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'recharts-surface');
    svg.style.cssText = 'width:100%;height:100%;display:block';
    wrap.append(svg);
    const axisBox = host.parentElement.querySelector('[data-slot="chart-axis-labels"]');
    let prev = null, raf = 0, data = null, timeOfDay = false;

    function draw(points, { reveal = 1, from = null, t = 1, done = true }) {
      const W = host.clientWidth, H = host.clientHeight;
      if (!W || !H) return null;
      wrap.style.width = `${W}px`;
      wrap.style.height = `${H}px`;
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const values = points.map((p) => p[series.key]);
      const sc = scale(values);
      const [d0, d1] = sc.domain;
      const labels = sc.ticks.map((v) => axisLabel(v, sc.step, d1));
      const axisW = Math.max(60, labelW(labels) + 8);
      const plotW = W - axisW;
      const yOf = (v) => PAD_Y + (1 - (v - d0) / (d1 - d0)) * (H - 2 * PAD_Y);
      const xOf = (i) => (points.length > 1 ? (i / (points.length - 1)) * plotW : plotW / 2);
      const target = values.map((v, i) => [xOf(i), yOf(v)]);
      // Recharts interpolates each point from the old point at the same relative index
      const pts = from
        ? target.map(([x, y], i) => {
            const p = from[Math.floor((i * from.length) / target.length)] || [x, y];
            return [p[0] + (x - p[0]) * t, p[1] + (y - p[1]) * t];
          })
        : target;
      const r = (n) => Math.round(n * 1000) / 1000;
      const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${r(x)},${r(y)}`).join('');
      const base = r(yOf(d0));
      const area = `${line}L${r(pts.at(-1)[0])},${base}L${r(pts[0][0])},${base}Z`;
      const k = series.key, last = values.at(-1);
      const lineColor = series.negative && last < 0 ? series.negative : `var(--color-${k})`;
      let stroke = lineColor, defs = '';
      if (series.negative && !values.every((v) => v === values[0])) {
        const hiV = Math.max(0, ...values), loV = Math.min(0, ...values);
        const off = hiV === loV ? 1 : hiV / (hiV - loV);
        defs += `<linearGradient id="${id}-stroke" x1="0" y1="0" x2="0" y2="1"><stop offset="${off}" stop-color="var(--color-${k})"/><stop offset="${off}" stop-color="${series.negative}"/></linearGradient>`;
        stroke = `url(#${id}-stroke)`;
      }
      defs +=
        `<pattern id="${id}-dots" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="0.8" fill="var(--color-${k})" fill-opacity="0.35"/></pattern>` +
        `<linearGradient id="${id}-ramp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="white"/><stop offset="100%" stop-color="black"/></linearGradient>` +
        `<mask id="${id}-fade" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#${id}-ramp)"/></mask>` +
        `<clipPath id="${id}-clip"><rect x="0" y="0" height="${H}" width="${r(plotW * reveal)}"/></clipPath>`;
      const [ex, ey] = pts.at(-1);
      const dot = done
        ? `<g data-slot="chart-end-dot"><circle cx="${r(ex)}" cy="${r(ey)}" r="4" fill="${series.halo(last)}"/><circle cx="${r(ex)}" cy="${r(ey)}" r="2.5" fill="${lineColor}" stroke="var(--background)"/></g>`
        : '';
      const ticks = sc.ticks
        .map((v, i) => `<g class="recharts-layer recharts-cartesian-axis-tick"><text data-slot="time-series-y-axis-tick" x="${r(plotW + TICK_GAP)}" y="${r(yOf(v))}" dy="0.355em" text-anchor="start" class="fill-muted-foreground font-mono text-xs tracking-[-0.02em] opacity-60">${labels[i]}</text></g>`)
        .join('');
      svg.innerHTML =
        `<defs>${defs}</defs>` +
        `<g class="recharts-layer recharts-area" clip-path="url(#${id}-clip)">` +
        `<path data-slot="time-series-chart-dots" class="recharts-curve recharts-area-area" d="${area}" fill="url(#${id}-dots)" mask="url(#${id}-fade)" stroke="none"/>` +
        `<path data-slot="time-series-chart-area" class="recharts-curve recharts-area-curve" d="${line}" fill="none" stroke="${stroke}" stroke-width="1.5"/>` +
        `</g>${dot}<g class="recharts-layer recharts-cartesian-axis recharts-yAxis yAxis">${ticks}</g>`;
      if (axisBox) {
        axisBox.style.paddingRight = `${axisW}px`;
        axisBox.replaceChildren(
          ...xLabels(points.map((p) => p.t), timeOfDay, W - axisW).map(({ p, text }) => {
            const s = document.createElement('span');
            s.className = 'absolute';
            s.style.left = `calc(${p * 100}% - ${p * axisW}px)`;
            s.style.transform = `translateX(${p === 0 ? 0 : p === 1 ? -100 : -50}%)`;
            s.textContent = text;
            return s;
          })
        );
      }
      return target;
    }

    // Mount: Recharts reveals the area left to right with a growing clip rect.
    // Update: points slide from their old positions. The end dot appears when the animation ends.
    function set(points, opts = {}) {
      cancelAnimationFrame(raf);
      data = points;
      timeOfDay = !!opts.timeOfDay;
      const from = prev;
      if (opts.instant || (opts.respectReduced && reduced())) {
        prev = draw(points, {});
        return;
      }
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - t0) / ANIM_MS), e = ease(p), done = p >= 1;
        const out = from ? draw(points, { from, t: e, done }) : draw(points, { reveal: e, done });
        if (done) prev = out;
        else raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    if ('ResizeObserver' in window) {
      let w = 0, h = 0;
      new ResizeObserver(() => {
        if (!data || (host.clientWidth === w && host.clientHeight === h)) return;
        w = host.clientWidth;
        h = host.clientHeight;
        if (prev) prev = draw(data, {});
      }).observe(host);
    }
    return { set, reset: () => (prev = null) };
  }

  /* ---------- Portfolio summary: tabs, ranges, headers (Lg, Xh, Ig, hg, ig) ---------- */
  const setTabs = (list, active) =>
    $$('[role="tab"]', list).forEach((tab) => {
      const on = tab === active;
      flag(tab, 'data-active', on);
      flag(tab, 'data-composite-item-active', on);
      tab.setAttribute('aria-selected', String(on));
    });

  function summary() {
    const lists = $$('[role="tablist"][aria-label="Portfolio chart"], [role="tablist"][aria-label="Chart range"]');
    const viewList = lists.find((l) => l.getAttribute('aria-label') === 'Portfolio chart');
    const rangeList = lists.find((l) => l.getAttribute('aria-label') === 'Chart range');
    const panel = viewList && $('[data-slot="tabs-content"]', viewList.closest('[data-slot="portfolio-summary-chart"]') || document);
    if (!viewList || !rangeList || !panel) return;
    const rangeRoot = rangeList.parentElement; // the range Tabs root (made invisible on Allocation)

    // The server renders the Value panel: [header, chart box]
    const valueHeader = panel.children[0];
    const valueChartBox = panel.children[1];
    const netRow = $('[data-slot="portfolio-net-return"]', valueHeader);

    // Return panel: same header with a different label, figure and detail line, and its own chart box
    const returnHeader = valueHeader.cloneNode(true);
    $('h1', returnHeader)?.removeAttribute('id');
    $('p', returnHeader).textContent = 'Total return';
    const returnFig = $('h1 [style]', returnHeader);
    const detail = $('[data-slot="portfolio-net-return"]', returnHeader).parentElement;
    detail.innerHTML = '<p data-slot="portfolio-return-detail" class="h-5 text-sm leading-5 font-medium"><span class="inline-flex items-center gap-1"><span></span></span></p>';
    const returnPct = $('[data-slot="portfolio-return-detail"] span span', detail);
    const returnChartBox = valueChartBox.cloneNode(true);
    const returnHost = $('[data-chart]', returnChartBox);
    returnHost.setAttribute('data-chart', 'chart-demo-return');
    returnHost.setAttribute('aria-label', 'Portfolio return history');
    $('style', returnHost)?.remove();
    returnHost.style.setProperty('--color-returnUsd', 'var(--success)');

    // Allocation panel: header ("Across 3 categories"), segmented bar, category list
    const allocHeader = valueHeader.cloneNode(true);
    $('h1', allocHeader)?.removeAttribute('id');
    $('[data-slot="portfolio-net-return"]', allocHeader).parentElement.outerHTML =
      `<p class="text-sm leading-5 font-medium text-muted-foreground">Across ${SLICES.length} categories</p>`;
    const top = Math.max(...SLICES.map((s) => s.pct));
    const minW = `min(8px, calc((100% - ${SLICES.length - 1} * 0.25rem) / ${SLICES.length}))`;
    const allocBody = document.createElement('div');
    allocBody.setAttribute('data-slot', 'reveal');
    allocBody.className = 'grid *:col-start-1 *:row-start-1 items-start';
    allocBody.innerHTML =
      '<div style="opacity:1;filter:none"><div class="flex w-full flex-col gap-4">' +
      `<div data-slot="portfolio-allocation-bar" class="flex w-full gap-1 h-2.5">${SLICES.map(
        (s) => `<span data-slot="allocation-segment" data-muted="false" class="basis-0 rounded-full ${s.color}" style="flex-grow:${Math.max(1, Math.round((s.pct / top) * 1e6))};min-width:${minW}"></span>`
      ).join('')}</div>` +
      `<ul class="flex flex-col gap-2">${SLICES.map(
        (s) => `<li class="flex items-center gap-3 rounded-2xl bg-card px-4 py-2 text-base leading-6 font-medium text-accent-foreground"><span aria-hidden="true" class="size-2 shrink-0 rounded-full ${s.color}"></span><span class="flex-1">${s.title}</span><span class="whitespace-nowrap">${usd(s.value)} <span class="font-normal text-muted-foreground">(${s.pct}%)</span></span></li>`
      ).join('')}</ul></div></div>`;

    const valueChart = createChart($('[data-chart]', valueChartBox), {
      key: 'valueUsd',
      halo: () => 'var(--secondary-foreground)',
    });
    const returnChart = createChart(returnHost, {
      key: 'returnUsd',
      negative: 'var(--destructive)',
      halo: (v) => (v < 0 ? 'var(--destructive-foreground)' : 'var(--success-foreground)'),
    });

    let view = 'value', range = 'all';
    const pointsFor = (key) => history(key).map((p) => ({ t: p.t, valueUsd: p.value, returnUsd: p.ret }));

    const paintHeaders = () => {
      const ret = netReturn(history(range));
      // Value: "Net return (1D) +$430.14 (+0.60%)"
      netRow.innerHTML =
        `<span class="font-normal text-muted-foreground">Net return (${RANGES[range].label})</span>` +
        `<span class="inline-flex items-center gap-1"><span class="${toneClass(ret.usd)}">${plusUsd(ret.usd)} (${plusPct(ret.ratio * 100)})</span></span>`;
      // Return: "$30,189.81" split into $ / integer / fraction, then "+72.00%"
      const [int, frac] = usd(Math.abs(ret.usd)).slice(1).split('.');
      returnFig.innerHTML =
        `${ret.usd < 0 ? '-' : ''}<span data-slot="usd-value-currency" class="text-subtle-foreground">$</span>` +
        `<span data-slot="usd-value-integer">${int}</span><span data-slot="usd-value-fraction" class="text-subtle-foreground">.${frac}</span>`;
      returnPct.className = toneClass(ret.usd);
      returnPct.textContent = plusPct(ret.ratio * 100);
    };

    const showView = (next) => {
      view = next;
      const pts = pointsFor(range), tod = range === '1d';
      if (next === 'value') {
        panel.replaceChildren(valueHeader, valueChartBox);
        valueChart.reset();
        valueChart.set(pts, { timeOfDay: tod });
      } else if (next === 'return') {
        panel.replaceChildren(returnHeader, returnChartBox);
        returnChart.reset();
        returnChart.set(pts, { timeOfDay: tod, respectReduced: true });
      } else {
        panel.replaceChildren(allocHeader, allocBody);
      }
      // the range picker stays in place but hides on Allocation
      rangeRoot.classList.toggle('invisible', next === 'allocation');
      if (next === 'allocation') rangeRoot.setAttribute('aria-hidden', 'true');
      else rangeRoot.removeAttribute('aria-hidden');
    };

    const showRange = (next) => {
      range = next;
      paintHeaders();
      const pts = pointsFor(range), tod = range === '1d';
      if (view === 'value') valueChart.set(pts, { timeOfDay: tod });
      if (view === 'return') returnChart.set(pts, { timeOfDay: tod, respectReduced: true });
    };

    const viewKeys = ['value', 'return', 'allocation'];
    $$('[role="tab"]', viewList).forEach((tab, i) =>
      tab.addEventListener('click', () => {
        if (viewKeys[i] === view) return;
        setTabs(viewList, tab);
        showView(viewKeys[i]);
      })
    );
    $$('[role="tab"]', rangeList).forEach((tab, i) =>
      tab.addEventListener('click', () => {
        if (RANGE_KEYS[i] === range) return;
        setTabs(rangeList, tab);
        showRange(RANGE_KEYS[i]);
      })
    );

    paintHeaders();
    showView('value');
  }

  /* ---------- Positions / Rewards / Activity tabs (Qg): the last two panels are empty ---------- */
  function positionsTabs() {
    const root = $('[data-slot="portfolio-positions"]');
    const list = root && $('[role="tablist"]', root);
    const panel = root && $('[role="tabpanel"]', root);
    if (!list || !panel) return;
    $$('[role="tab"]', list).forEach((tab, i) =>
      tab.addEventListener('click', () => {
        setTabs(list, tab);
        panel.hidden = i !== 0;
      })
    );
  }

  /* ---------- "For you" cards: dismiss (Dh) ---------- */
  function promoCards() {
    $$('[data-slot="for-you"] button[aria-label^="Dismiss"]').forEach((btn) =>
      btn.addEventListener('click', () => btn.parentElement.remove())
    );
  }

  /* ---------- Spotlight on app links (Ih + Mh) ---------- */
  const APP = 'https://kamino.com';
  const SPOT_LABELS = { earn: 'Open Earn on Kamino', borrow: 'Open Borrow on Kamino', multiply: 'Open Multiply on Kamino', swap: 'Open Swap on Kamino' };
  const HOLE_PAD = 6, CALLOUT_GAP = 12, RIGHT_EDGE = 160, CALLOUT_H = 56; // Oh, kh, Ah, jh
  const ARROW_ICON = '<svg class="size-4" aria-hidden="true" width="24px" height="24px" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M7 17L17 7M17 7H8M17 7V16" stroke="currentColor" stroke-width="2" stroke-linecap="square"></path></svg>';
  const spotlight = (() => {
    let root = null, hole = null, callout = null, target = null, open = false;
    const place = () => {
      if (!target || !root) return;
      const r = target.getBoundingClientRect();
      const side = r.left + r.width / 2 < RIGHT_EDGE ? 'right' : r.bottom + CALLOUT_GAP + CALLOUT_H > innerHeight ? 'above' : 'below';
      Object.assign(hole.style, {
        left: `${r.left - HOLE_PAD}px`, top: `${r.top - HOLE_PAD}px`,
        width: `${r.width + 2 * HOLE_PAD}px`, height: `${r.height + 2 * HOLE_PAD}px`,
        borderRadius: `${parseFloat(getComputedStyle(target).borderRadius) + HOLE_PAD}px`,
      });
      callout.dataset.side = side;
      const pos = side === 'right'
        ? { left: r.right + CALLOUT_GAP, top: r.top + r.height / 2 }
        : side === 'above'
          ? { left: r.left + r.width / 2, top: r.top - CALLOUT_GAP }
          : { left: r.left + r.width / 2, top: r.bottom + CALLOUT_GAP };
      callout.style.left = `${pos.left}px`;
      callout.style.top = `${pos.top}px`;
    };
    const show = (el, path) => {
      target?.removeAttribute('data-demo-lit');
      target = el;
      if (!root) {
        root = document.createElement('div');
        root.className = 'demo-spotlight';
        root.setAttribute('data-slot', 'demo-spotlight');
        hole = document.createElement('div');
        hole.className = 'demo-spotlight-hole';
        root.append(hole);
        document.body.append(root);
        addEventListener('resize', place);
        addEventListener('scroll', place, { passive: true });
      }
      // a fresh callout each time, so its entry transition replays (keyed by click count)
      callout?.remove();
      callout = document.createElement('a');
      callout.className = 'demo-spotlight-callout';
      callout.href = APP + path;
      callout.target = '_blank';
      callout.rel = 'noopener';
      callout.innerHTML = `${SPOT_LABELS[path.split('/')[1]] ?? 'Open in Kamino'}${ARROW_ICON}`;
      root.append(callout);
      place();
      open = true;
      flag(root, 'data-open', true);
      callout.removeAttribute('tabindex');
      callout.removeAttribute('aria-hidden');
      target.setAttribute('data-demo-lit', '');
    };
    const hide = () => {
      if (!open) return;
      open = false;
      flag(root, 'data-open', false);
      callout.tabIndex = -1;
      callout.setAttribute('aria-hidden', 'true');
      target?.removeAttribute('data-demo-lit');
    };
    document.addEventListener('click', (e) => {
      const el = e.target instanceof Element ? e.target : null;
      if (!el || el.closest('[data-slot="demo-spotlight"]')) return;
      const link = el.closest('[data-to]');
      if (!link?.dataset.to) return;
      e.preventDefault();
      if (el.closest('[aria-disabled="true"]') || link.querySelector(':scope > [aria-disabled="true"]')) return;
      show(link.closest('[data-slot="promo-card"]') ?? link, link.dataset.to);
    });
    document.addEventListener('pointerdown', (e) => {
      const el = e.target instanceof Element ? e.target : null;
      if (!el?.closest('[data-to], [data-slot="demo-spotlight"] a')) hide();
    }, true);
    document.addEventListener('keydown', (e) => e.key === 'Escape' && hide());
    return { hide };
  })();

  /* ---------- Swap card (W_ / F_ / T_) ---------- */
  const TOKENS = {
    USDC: { price: 1, balance: 9144.13, decimals: 2, icon: '../assets/app/tokens/usdc.svg' },
    SOL: { price: 182.4, balance: 42.1873, decimals: 4, icon: '../assets/app/tokens/sol.svg' },
  };
  const DEMO_AMOUNT = '250'; // z_
  const TYPE_AT = [600, 780, 900]; // B_: one keystroke per entry
  const SETTLE_MS = 1100; // V_: typing -> played after the quote lands
  const quoteDelay = (n) => 1300 + ((n * 389) % 600); // b_
  const REQUOTE_MS = 4500; // x_
  const DRIFT = [0, 11e-5, 4e-5, -6e-5, 9e-5, -2e-5]; // S_
  const EDGE_PCT = 0.06, IMPACT_PCT = 0.01; // C_, w_
  const AMOUNT_RE = /^\d*\.?\d*$/;
  function quote(amount, sell, buy, tick) {
    const drift = DRIFT[tick % DRIFT.length] ?? 0;
    const receivedUsd = amount * TOKENS[sell].price * (1 - IMPACT_PCT / 100) * (1 + drift);
    const edge = `${(Math.round((EDGE_PCT + drift * 100) * 100) / 100).toFixed(2)}%`;
    const buying = buy === 'SOL';
    return {
      received: receivedUsd / TOKENS[buy].price,
      receivedUsd,
      edge,
      banner: `${buying ? 'Buying' : 'Selling'} SOL at ${edge} ${buying ? 'discount' : 'premium'} vs exchanges`,
    };
  }

  // Stand-in for the text morph (torph): characters that change slide and fade in
  function morph(el, text, { reveal = false } = {}) {
    const old = el._text ?? '';
    el._text = text;
    el.setAttribute('aria-label', text);
    const kids = [...el.children];
    el.replaceChildren(
      ...[...text].map((ch, i) => {
        const keep = !reveal && kids[i] && old[i] === ch;
        if (keep) return kids[i];
        const s = document.createElement('span');
        s.textContent = ch;
        s.setAttribute('aria-hidden', 'true');
        s.style.display = 'inline-block';
        s.style.whiteSpace = 'pre';
        if (!reduced()) {
          // first appearance mirrors demo-reveal (v_): staggered 30ms rise with blur
          const opts = reveal
            ? { duration: 400, delay: i * 30, easing: 'cubic-bezier(.2,0,0,1)', fill: 'both' }
            : { duration: 350, easing: 'cubic-bezier(.2,0,0,1)', fill: 'both' };
          s.animate(
            reveal
              ? [{ opacity: 0, filter: 'blur(4px)', translate: '0 12px' }, { opacity: 1, filter: 'blur(0)', translate: '0 0' }]
              : [{ opacity: 0, translate: '0 0.35em' }, { opacity: 1, translate: '0 0' }],
            opts
          );
        }
        return s;
      })
    );
  }

  const SPINNER =
    '<svg aria-hidden="true" class="shrink-0 text-current size-4 animate-spin motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-50 motion-safe:duration-300" data-slot="spinner" data-icon="inline-start" fill="none" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg">' +
    '<path d="M8 14.4444C11.5592 14.4444 14.4444 11.5592 14.4444 8C14.4444 4.44084 11.5592 1.55556 8 1.55556" stroke="url(#demo-spin-r)" stroke-width="1.33"/>' +
    '<path d="M8 14.4444C4.44084 14.4444 1.55556 11.5592 1.55556 8C1.55556 4.44084 4.44084 1.55556 8 1.55556" stroke="url(#demo-spin-l)" stroke-width="1.33"/>' +
    '<circle cx="8" cy="14.4444" fill="currentColor" r="0.666667"/><defs>' +
    '<linearGradient gradientUnits="userSpaceOnUse" id="demo-spin-r" x1="8" x2="8" y1="2.22222" y2="14.4444"><stop stop-color="currentColor" stop-opacity="0.5"/><stop offset="1" stop-color="currentColor"/></linearGradient>' +
    '<linearGradient gradientUnits="userSpaceOnUse" id="demo-spin-l" x1="8" x2="8" y1="2.22222" y2="14.4444"><stop stop-color="currentColor" stop-opacity="0.5"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs></svg>';
  const AMOUNT_TEXT = 'font-mono text-3xl font-medium leading-9 tracking-[-0.6px] tabular-nums md:text-3xl'; // j_
  const MUTED = ['text-muted-foreground', 'opacity-70']; // M_

  function swap() {
    const card = $('[data-slot="portfolio-swap-card"]');
    if (!card) return;
    const side = (name) => {
      const root = $(`[data-slot="swap-token-card"][data-side="${name}"]`, card);
      const amountBox = $('[data-slot="token-input-amount"]', root);
      const input = $('input', amountBox);
      // the morph layer the source draws over the input while the demo is running
      const skeleton = document.createElement('span');
      skeleton.setAttribute('aria-hidden', 'true');
      skeleton.className = 'demo-amount-skeleton pointer-events-none absolute top-1/2 left-0 -translate-y-1/2';
      skeleton.innerHTML = '<div data-slot="skeleton" class="animate-pulse rounded-md bg-accent motion-reduce:animate-none h-9 w-28"></div>';
      const overlay = document.createElement('span');
      overlay.setAttribute('aria-hidden', 'true');
      overlay.className = `pointer-events-none absolute inset-y-0 left-0 flex items-center whitespace-pre ${AMOUNT_TEXT}`;
      const text = document.createElement('span');
      const caret = document.createElement('span');
      caret.className = 'demo-caret';
      overlay.append(text);
      return {
        root, amountBox, input, skeleton, overlay, text, caret,
        secondary: $('[data-slot="token-input-secondary"]', root),
        chip: $('[data-slot="token-input-token-chip"]', root),
        available: $('[data-slot="token-input-available"] > span', root),
      };
    };
    const sellSide = side('sell'), buySide = side('buy');
    const toggleIcon = $('[data-slot="swap-unit-toggle"] svg', sellSide.secondary).outerHTML;
    const rateRow = $('[data-slot="swap-form-rate"]', card);
    const rateBar = rateRow.closest('.flex.items-center');
    const unfold = $('.demo-unfold', card);
    const bannerText = $('[data-slot="tooltip-trigger"]', unfold);
    const btn = $('[data-to="/swap"] > a', card);
    const btnLabel = $('span', btn);
    const routing = document.createElement('div');
    routing.className = 'ms-auto flex shrink-0 items-center gap-3 ps-3 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-300';
    routing.innerHTML =
      '<button type="button" data-slot="routing-engine-indicator" class="flex items-center gap-1.5">' +
      '<span class="flex shrink-0 items-center justify-center rounded-full border border-current p-0.5 text-card-foreground" aria-hidden="true"><span class="size-1.5 animate-pulse rounded-full bg-current motion-reduce:animate-none"></span></span>' +
      '<span class="text-xs font-medium text-card-foreground">Routing engine</span></button>';

    // state (useState in W_)
    let sell = 'USDC', amount = '', quotedKey = '', phase = 'idle', tick = 0, fetches = 0;
    let timers = [], fetchTimer = 0, settleTimer = 0, requote = 0;
    const buyOf = () => (sell === 'USDC' ? 'SOL' : 'USDC');
    const amt = () => {
      const n = parseFloat(amount);
      return Number.isFinite(n) && n > 0 ? n : 0;
    };
    const key = () => `${sell}:${amount}`;

    const stopDemo = () => {
      timers.forEach(clearTimeout);
      timers = [];
      clearTimeout(settleTimer);
      phase = 'idle';
      render();
    };

    const setAmount = (v) => {
      amount = v;
      // a new amount triggers a fresh quote after a short, varying delay
      clearTimeout(fetchTimer);
      if (amt()) {
        fetches += 1;
        const k = key();
        fetchTimer = setTimeout(() => {
          quotedKey = k;
          render();
        }, quoteDelay(fetches));
      }
      render();
    };

    const unitHtml = (inner) => `<span data-slot="swap-unit-toggle" class="inline-flex items-center gap-1">${inner}${toggleIcon}</span>`;
    let lastBuy = '', lastSellUsd = '', lastBuyUsd = '';

    function render() {
      const buy = buyOf(), a = amt(), has = a > 0;
      const fetching = has && quotedKey !== key();
      const quoted = has && !fetching;
      const q = quote(a, sell, buy, tick);
      const short = a > TOKENS[sell].balance;
      const ready = quoted && !short;
      const live = phase !== 'idle';

      // Re-quote every 4.5s while a quote is showing (the drift cycles through S_)
      if (quoted && !requote) requote = setInterval(() => { tick += 1; render(); }, REQUOTE_MS);
      if (!quoted && requote) {
        clearInterval(requote);
        requote = 0;
      }
      // typing -> played, 1.1s after the demo amount has its quote
      if (phase === 'typing' && amount === DEMO_AMOUNT && quoted && !settleTimer) {
        settleTimer = setTimeout(() => {
          settleTimer = 0;
          phase = 'played';
          render();
        }, SETTLE_MS);
      }

      // Sell amount
      const S = sellSide;
      if (S.input.value !== amount) S.input.value = amount;
      S.input.classList.toggle('text-foreground', amount !== '');
      MUTED.forEach((c) => S.input.classList.toggle(c, amount === ''));
      S.input.classList.toggle('text-transparent', live);
      if (live) {
        if (!S.overlay.isConnected) S.amountBox.append(S.skeleton, S.overlay);
        S.overlay.classList.toggle('text-foreground', amount !== '');
        MUTED.forEach((c) => S.overlay.classList.toggle(c, amount === ''));
        if (S.text._text !== amount) morph(S.text, amount);
        if (phase === 'typing') S.overlay.append(S.caret);
        else S.caret.remove();
      } else {
        S.skeleton.remove();
        S.overlay.remove();
        S.text._text = undefined;
      }
      const sellUsd = usd(a * TOKENS[sell].price);
      if (sellUsd !== lastSellUsd || !$('[data-slot="swap-unit-toggle"]', S.secondary)) {
        lastSellUsd = sellUsd;
        S.secondary.innerHTML = unitHtml(`<span></span>`);
        const t = $('[data-slot="swap-unit-toggle"] > span', S.secondary);
        if (live) morph(t, sellUsd);
        else t.textContent = sellUsd;
      }

      // Buy amount
      const B = buySide;
      const buyText = has ? sig(q.received) : '';
      B.input.value = fetching && !live ? '' : buyText;
      B.input.classList.toggle('text-foreground', buyText !== '');
      MUTED.forEach((c) => B.input.classList.toggle(c, buyText === ''));
      B.input.classList.toggle('text-transparent', live);
      if (live) {
        if (!B.overlay.isConnected) {
          B.amountBox.append(B.skeleton, B.overlay);
          B.text._text = undefined;
          lastBuy = '';
        }
        flag(B.skeleton, 'data-show', fetching);
        B.overlay.classList.toggle('text-foreground', buyText !== '');
        const shown = fetching ? '' : buyText;
        if (shown !== lastBuy) {
          morph(B.text, shown, { reveal: lastBuy === '' && shown !== '' });
          lastBuy = shown;
        }
      } else {
        B.overlay.remove();
        // outside the demo the input itself is swapped for a skeleton while fetching
        B.input.style.display = fetching ? 'none' : '';
        if (fetching) {
          B.amountBox.append(B.skeleton);
          flag(B.skeleton, 'data-show', true);
        } else B.skeleton.remove();
        lastBuy = '';
      }
      const buyUsd = fetching ? 'loading' : quoted ? usd(q.receivedUsd) : '$0.00';
      if (buyUsd !== lastBuyUsd) {
        const first = !lastBuyUsd.startsWith('$') || lastBuyUsd === '$0.00';
        lastBuyUsd = buyUsd;
        if (fetching) {
          B.secondary.innerHTML = '<div data-slot="swap-buy-value-loading" class="animate-pulse rounded-md bg-accent motion-reduce:animate-none h-3 w-14"></div>';
        } else if (quoted) {
          B.secondary.innerHTML =
            `<button type="button" class="underline decoration-dotted underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"><span data-slot="swap-buy-impact">(-${IMPACT_PCT}%)</span><span class="sr-only"> price impact, show details</span></button>` +
            unitHtml('<span></span>');
          const t = $('[data-slot="swap-unit-toggle"] > span', B.secondary);
          if (live) morph(t, buyUsd, { reveal: first });
          else t.textContent = buyUsd;
        } else {
          B.secondary.innerHTML = unitHtml('$0.00');
        }
      }

      // Rate row: the routing-engine badge fades in once there is an amount
      if (has && !routing.isConnected) rateBar.append(routing);
      if (!has) routing.remove();

      // Price banner unfolds when a quote is ready
      flag(unfold, 'data-open', ready);
      flag(unfold, 'inert', !ready);
      if (live) {
        const [before, after] = q.banner.split(q.edge);
        bannerText.innerHTML = `${before}<span class="[&_*]:underline [&_*]:decoration-dotted [&_*]:underline-offset-2"></span>${after ?? ''}`;
        const edge = bannerText.children[0];
        edge.textContent = q.edge;
      } else bannerText.textContent = q.banner;

      // Swap button
      const label = fetching ? 'Fetching Quotes…' : short ? 'Insufficient Balance' : 'Swap';
      flag(btn, 'data-disabled', !ready);
      if (ready) btn.removeAttribute('aria-disabled');
      else btn.setAttribute('aria-disabled', 'true');
      btn.tabIndex = ready ? 0 : -1;
      const spin = $('[data-slot="spinner"]', btn);
      if (fetching && !spin) btn.insertAdjacentHTML('afterbegin', SPINNER);
      if (!fetching && spin) spin.remove();
      if (btnLabel.textContent !== label) {
        btnLabel.textContent = label;
        if (!reduced()) btnLabel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'ease-out' });
      }
    }

    // Demo sequence (onPlay / onReset)
    const play = () => {
      stopDemo();
      if (sell !== 'USDC') flip();
      if (reduced()) {
        amount = DEMO_AMOUNT;
        quotedKey = key();
        phase = 'played';
        render();
        return;
      }
      amount = '';
      phase = 'typing';
      render();
      TYPE_AT.forEach((ms, i) => timers.push(setTimeout(() => setAmount(DEMO_AMOUNT.slice(0, i + 1)), ms)));
    };

    // Any pointer or key press outside the swap button ends the demo (values stay)
    const interrupt = (e) => {
      if (phase === 'idle') return;
      const el = e.target instanceof Element ? e.target : null;
      if (!el?.closest('[data-to="/swap"], [data-slot="demo-spotlight"] a')) stopDemo();
    };
    document.addEventListener('pointerdown', interrupt, true);
    document.addEventListener('keydown', interrupt, true);

    // Manual use: typing, Half / Max, flip, invert rate
    sellSide.input.addEventListener('input', () => {
      const v = sellSide.input.value;
      if (AMOUNT_RE.test(v)) setAmount(v);
      else sellSide.input.value = amount;
    });
    const [half, max] = $$('[data-slot="token-input-actions"] button', sellSide.root);
    const portion = (p) => {
      const t = TOKENS[sell], f = 10 ** t.decimals;
      setAmount(String(Math.floor(t.balance * p * f) / f));
    };
    half?.addEventListener('click', () => portion(0.5));
    max?.addEventListener('click', () => portion(1));
    function flip() {
      sell = buyOf();
      // swap the token chips and balances between the two cards
      const chip = sellSide.chip.innerHTML, label = sellSide.chip.getAttribute('aria-label');
      sellSide.chip.innerHTML = buySide.chip.innerHTML;
      sellSide.chip.setAttribute('aria-label', buySide.chip.getAttribute('aria-label'));
      buySide.chip.innerHTML = chip;
      buySide.chip.setAttribute('aria-label', label);
      const bal = sellSide.available.innerHTML;
      sellSide.available.innerHTML = buySide.available.innerHTML;
      buySide.available.innerHTML = bal;
      const buy = buyOf();
      rateRow.textContent = `1 ${sell} ≈ ${sig(TOKENS[sell].price / TOKENS[buy].price)} ${buy}`;
      setAmount('');
    }
    $('button[aria-label="Flip tokens"]', card)?.addEventListener('click', flip);
    $('button[aria-label="Invert rate"]', card)?.addEventListener('click', flip);

    render();
    return { play, reset: stopDemo };
  }

  /* ---------- Parent page handshake (I_) ---------- */
  const MSG = { ready: 'kamino-demo:ready', hello: 'kamino-demo:hello', play: 'kamino-demo:play', reset: 'kamino-demo:reset' };
  function handshake(demo) {
    if (window.parent === window) return;
    const origin = location.origin;
    const ready = () => window.parent.postMessage({ type: MSG.ready }, origin);
    addEventListener('message', (e) => {
      if (e.source !== window.parent || e.origin !== origin) return;
      const type = e.data?.type;
      if (type === MSG.hello) ready();
      else if (type === MSG.play) demo?.play();
      else if (type === MSG.reset) {
        demo?.reset();
        spotlight.hide();
      }
    });
    ready();
  }

  const boot = () => {
    summary();
    positionsTabs();
    promoCards();
    handshake(swap());
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
