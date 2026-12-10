// closing: section behaviour for home.html (registered with KW.add, run by boot.js).
// Partners stories, the dark track-record section, What's New, Sign for Alpha and the footer.
// Ported from the compiled React source: Partners-*.js (Partners), routes-*.js (record stage,
// StatMenu, record art, Lit, NewsFeed, SignForAlpha), IconPeople-*.js (Record), SiteNav-*.js (Footer).
(() => {
  const { $, $$, reduced, flag, debounce, inView } = KW;

  // One line weight for all the Track record art, the hand-drawn figures here and the three.js scenes
  // (record-three.js reads it): 0.6 CSS px, about one physical pixel on a retina screen, never under 1 device px.
  // Takes the device pixel ratio, returns device pixels.
  KW.recordLine = (dpr) => Math.max(1, 0.6 * dpr);

  /* ---------- Partners: story carousel with logo tabs (Partners) ---------- */
  // The 7s dwell lives in CSS (--l-hubpartners-dwell on the current dash). When its animation ends
  // the next story shows. Picking a logo stops the auto-advance for good. CSS pauses the dash on
  // hover over the copy, on focus inside, and while the card is off-screen (no data-live).
  KW.add('partners', () => {
    const sec = $('#partners');
    if (!sec) return;
    const module = $('.l-hubpartners__module', sec);
    const card = $('.l-hubpartners__card', sec);
    const stories = $$('.l-hubpartners__story', sec);
    const dashes = $$('.l-hubpartners__dash', sec);
    const list = $('.l-hubpartners__tabs', sec);
    const tabs = $$('[role="tab"]', list);
    const n = stories.length;
    if (!n) return;
    let cur = 0, auto = true;

    const render = () => {
      stories.forEach((s, i) => {
        flag(s, 'data-current', i === cur);
        s.inert = i !== cur;
      });
      dashes.forEach((d, i) => flag(d, 'data-current', i === cur));
      tabs.forEach((t, i) => {
        t.setAttribute('aria-selected', String(i === cur));
        t.tabIndex = i === cur ? 0 : -1;
      });
      flag(module, 'data-auto', auto && !reduced());
      // Keep the picked logo centred when the strip scrolls sideways (mobile)
      const on = tabs[cur];
      if (list && on && list.scrollWidth > list.clientWidth) {
        const dx = on.getBoundingClientRect().left - list.getBoundingClientRect().left;
        list.scrollTo({ left: list.scrollLeft + dx - (list.clientWidth - on.offsetWidth) / 2, behavior: reduced() ? 'instant' : 'smooth' });
      }
    };
    const pick = (i) => {
      cur = i;
      auto = false;
      render();
    };
    dashes.forEach((d, i) =>
      d.addEventListener('animationend', () => {
        if (i !== cur || !auto) return;
        cur = (cur + 1) % n;
        render();
      })
    );
    // Arrow keys, Home and End move between logos (list-panel keyNav)
    const STEP = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => pick(i));
      t.addEventListener('keydown', (e) => {
        const to = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : STEP[e.key] ? (i + STEP[e.key] + n) % n : null;
        if (to === null) return;
        e.preventDefault();
        pick(to);
        tabs[to]?.focus();
      });
    });
    inView(card, (v) => flag(module, 'data-live', v));
    render();
  });

  /* ---------- Track record (Record + RecordStage + StatMenu + RecordArt + Lit) ---------- */
  const CYCLE = 7000; // StatMenu --cycle: one stat per 7s
  const MENU_STAGGER = 90; // each tab's count-up starts 90ms after the previous
  const ROLL = 1200; // NumberFlow timing for every figure here
  const ROLL_AFTER = 400; // the big figure rolls 400ms after the stage enters
  const STAGE_THRESHOLD = 0.35;
  const SWEEP_AT = 0.6; // the lit words sweep once their middle passes 60% of the viewport

  // Lit: the highlighted words sweep from dim to bright once the heading has revealed and scrolled up
  function sweep(el, at) {
    const host = el.closest('[data-reveal]');
    let revealed = !host || host.dataset.revealed === 'done', passed = false, raf = 0;
    const mo = new MutationObserver(() => {
      if (host?.dataset.revealed === 'done') {
        revealed = true;
        go();
      }
    });
    const onEnd = (e) => {
      if (e.target === host && e.propertyName === 'opacity') {
        revealed = true;
        go();
      }
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      removeEventListener('scroll', onScroll);
      host?.removeEventListener('transitionend', onEnd);
      mo.disconnect();
    };
    function go() {
      if (!passed || !revealed) return;
      el.toggleAttribute('data-sweep', true);
      stop();
    }
    function check() {
      raf = 0;
      const r = el.getBoundingClientRect();
      if (r.top + r.height / 2 > at * innerHeight) return;
      passed = true;
      removeEventListener('scroll', onScroll);
      go();
    }
    function onScroll() {
      raf ||= requestAnimationFrame(check);
    }
    if (host && !revealed) {
      host.addEventListener('transitionend', onEnd);
      mo.observe(host, { attributeFilter: ['data-revealed'] });
    }
    addEventListener('scroll', onScroll, { passive: true });
    check();
  }

  // RecordArt: wireframe rings, axis lines and dots in 3D, drawn on a square canvas.
  // Each stat has its own figure; switching stats morphs between them with a spin.
  const Art = (() => {
    const ZERO = [0, 0, 0];
    const rad = (d) => (d * Math.PI) / 180;
    const V = {
      add: ([a, b, c], [d, e, f]) => [a + d, b + e, c + f],
      mix([a, b, c], [d, e, f], t) {
        const s = 1 - t;
        return [a * s + d * t, b * s + e * t, c * s + f * t];
      },
      scale: ([a, b, c], k) => [a * k, b * k, c * k],
      rotateX([x, y, z], r) {
        const c = Math.cos(r), s = Math.sin(r);
        return [x, y * c - z * s, y * s + z * c];
      },
      rotateY([x, y, z], r) {
        const c = Math.cos(r), s = Math.sin(r);
        return [x * c + z * s, y, -x * s + z * c];
      },
      rotateZ([x, y, z], r) {
        const c = Math.cos(r), s = Math.sin(r);
        return [x * c - y * s, x * s + y * c, z];
      },
    };
    const onRing = (ring, t) => V.add(ring.center, V.add(V.scale(ring.a, Math.cos(t)), V.scale(ring.b, Math.sin(t))));
    const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
    const prog = (t, start, dur) => Math.min(1, Math.max(0, (t - start) / dur));
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

    // Every frame has the same number of parts so any two can be mixed
    const COUNTS = { rings: 10, lines: 2, dots: 42 };
    const NO_RING = { center: ZERO, a: ZERO, b: ZERO, opacity: 0, dotted: 0 };
    const NO_LINE = { from: ZERO, to: ZERO, opacity: 0, dotted: 0 };
    const NO_DOT = { at: ZERO, size: 0, opacity: 0 };
    const pad = (list, n, fill) => [...list.slice(0, n), ...Array.from({ length: Math.max(0, n - list.length) }, () => fill)];
    const frame = (f, tf) => ({
      rings: pad(f.rings ?? [], COUNTS.rings, NO_RING).map((r) => ({ ...r, center: tf(r.center), a: tf(r.a), b: tf(r.b) })),
      lines: pad(f.lines ?? [], COUNTS.lines, NO_LINE).map((l) => ({ ...l, from: tf(l.from), to: tf(l.to) })),
      dots: pad(f.dots ?? [], COUNTS.dots, NO_DOT).map((d) => ({ ...d, at: tf(d.at) })),
    });
    const lerp = (a, b, t) => a * (1 - t) + b * t;
    const mixFrames = (A, B, t) => ({
      rings: A.rings.map((r, i) => {
        const o = B.rings[i] ?? r;
        return { center: V.mix(r.center, o.center, t), a: V.mix(r.a, o.a, t), b: V.mix(r.b, o.b, t), opacity: lerp(r.opacity, o.opacity, t), dotted: lerp(r.dotted, o.dotted, t) };
      }),
      lines: A.lines.map((l, i) => {
        const o = B.lines[i] ?? l;
        return { from: V.mix(l.from, o.from, t), to: V.mix(l.to, o.to, t), opacity: lerp(l.opacity, o.opacity, t), dotted: lerp(l.dotted, o.dotted, t) };
      }),
      dots: A.dots.map((d, i) => {
        const o = B.dots[i] ?? d;
        return { at: V.mix(d.at, o.at, t), size: lerp(d.size, o.size, t), opacity: lerp(d.opacity, o.opacity, t) };
      }),
    });
    const spinY = (f, r) => {
      const t = (p) => V.rotateY(p, r);
      return {
        rings: f.rings.map((x) => ({ ...x, center: t(x.center), a: t(x.a), b: t(x.b) })),
        lines: f.lines.map((x) => ({ ...x, from: t(x.from), to: t(x.to) })),
        dots: f.dots.map((x) => ({ ...x, at: t(x.at) })),
      };
    };

    // Canvas drawing (CommodityFeature's wireframe renderer)
    const SEGS = 120, MIN = 0.002, RING_ALPHA = 0.85, LINE_ALPHA = 0.9;
    // Dotted rings: dots placed evenly round the whole ring on screen (instead of a dash pattern, which starts at
    // 0 degrees and leaves a seam where it runs out, so a growing ring looked like it spilled out of one point).
    // The count goes up in doublings: as a ring grows, new dots fade in halfway between the existing ones, and no
    // dot ever jumps. Same look as the old dash: 1.2px dots about 4.5px apart.
    const DOT_GAP = 4.5, DOT_BASE = 8;
    function dottedRing(ctx, pts, len, alpha, dpr) {
      const L = len[len.length - 1];
      if (L <= 0) return;
      const level = Math.log2(Math.max(L / (DOT_GAP * dpr), DOT_BASE) / DOT_BASE);
      const n = DOT_BASE * 2 ** Math.floor(level), fresh = level - Math.floor(level);
      const r = 0.6 * dpr;
      const set = (offset, a) => {
        if (a <= MIN) return;
        ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
        ctx.beginPath();
        for (let j = 0, seg = 1; j < n; j++) {
          const at = ((j + offset) / n) * L;
          while (seg < len.length - 1 && len[seg] < at) seg++;
          const t = (at - len[seg - 1]) / (len[seg] - len[seg - 1] || 1);
          const x = pts[seg - 1].x + (pts[seg].x - pts[seg - 1].x) * t, y = pts[seg - 1].y + (pts[seg].y - pts[seg - 1].y) * t;
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, 2 * Math.PI);
        }
        ctx.fill();
      };
      set(0, alpha);
      set(0.5, alpha * fresh);
    }
    function draw(ctx, f, view, dpr) {
      const px = ([x, y]) => ({ x: view.x + x * view.unit, y: view.y - y * view.unit });
      const passes = (dotted) => [{ dash: [0.01, 4.5 * dpr], share: dotted }, { dash: [], share: 1 - dotted }].filter(({ share }) => share > MIN);
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = KW.recordLine(dpr);
      for (const r of f.rings) {
        if (r.opacity <= MIN) continue;
        // The ring's outline on screen, with running length, shared by the solid and dotted passes
        const pts = [], len = [0];
        for (let i = 0; i <= SEGS; i++) {
          const p = px(onRing(r, (2 * Math.PI * i) / SEGS));
          if (i) len.push(len[i - 1] + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y));
          pts.push(p);
        }
        const dottedShare = r.dotted, solidShare = 1 - r.dotted;
        if (dottedShare > MIN) dottedRing(ctx, pts, len, RING_ALPHA * r.opacity * dottedShare, dpr);
        if (solidShare > MIN) {
          ctx.setLineDash([]);
          ctx.strokeStyle = `rgba(255, 255, 255, ${RING_ALPHA * r.opacity * solidShare})`;
          ctx.beginPath();
          pts.forEach(({ x, y }, i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
          ctx.stroke();
        }
      }
      for (const l of f.lines) {
        if (l.opacity <= MIN) continue;
        const a = px(l.from), b = px(l.to);
        for (const { dash, share } of passes(l.dotted)) {
          ctx.setLineDash(dash);
          ctx.strokeStyle = `rgba(255, 255, 255, ${LINE_ALPHA * l.opacity * share})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
      for (const d of f.dots) {
        if (d.opacity <= MIN || d.size <= MIN / 10) continue;
        const { x, y } = px(d.at);
        ctx.fillStyle = `rgba(255, 255, 255, ${d.opacity})`;
        ctx.beginPath();
        ctx.arc(x, y, d.size * view.unit, 0, 2 * Math.PI);
        ctx.fill();
      }
    }

    // Figures, one per stat. at(seconds, value) returns a frame; rest is the still time for reduced motion.
    const tilt = (k, x, z) => (p) => V.rotateZ(V.rotateX(V.scale(p, k), x), z);
    const turn = (k) => (p) => V.rotateX(V.rotateY(V.scale(p, k), -rad(19)), rad(-32));
    const GOLDEN = Math.PI * (3 - Math.sqrt(5));
    const SOLID = { opacity: 1, dotted: 0 };
    const DOTTED = { opacity: 1, dotted: 1 };
    const flat = (r, y = 0) => ({ center: [0, y, 0], a: [r, 0, 0], b: [0, 0, r], ...DOTTED });

    // Processed: a column of dotted rings with dots orbiting at different speeds
    const PR = { scale: 0.2, radius: 4, heights: [-1, -0.6, -0.2, 0.2, 0.6, 1], axis: 5.4, dotsPerRing: 7, travel: 0.18, dot: 0.075 };
    const processed = {
      at: (t) => {
        const rings = PR.heights.map((h) => flat(PR.radius, h));
        const dots = rings.flatMap((ring, n) =>
          Array.from({ length: PR.dotsPerRing }, (_, i) => ({ at: onRing(ring, t * PR.travel * (1 + n * 0.08) + (n * PR.dotsPerRing + i) * GOLDEN), size: PR.dot * PR.scale, opacity: 1 }))
        );
        return frame({ rings, lines: [{ from: [0, -PR.axis, 0], to: [0, PR.axis, 0], ...SOLID }], dots }, tilt(PR.scale, rad(37), rad(-40)));
      },
      rest: 0,
    };
    // Audits: rings round an axis flip over one after another
    const AU = { scale: 0.2, radius: 2, axis: 4.6, flip: 1.4, stagger: 0.18, hold: 2, spread: [1, 0.75, 0.5, 0.25].map((v) => Math.acos(v)) };
    const audits = {
      at: (t) => {
        const angles = AU.spread.flatMap((a) => [a, a + Math.PI]);
        const loop = t % (AU.flip + AU.stagger * (angles.length - 1) + AU.hold);
        return frame(
          {
            rings: angles.map((a, i) => {
              const r = a + Math.PI * easeInOut(prog(loop, i * AU.stagger, AU.flip));
              const c = [AU.radius * Math.cos(r), 0, AU.radius * Math.sin(r)];
              return { center: c, a: c, b: [0, AU.radius, 0], ...SOLID };
            }),
            lines: [{ from: [0, -AU.axis, 0], to: [0, AU.axis, 0], ...SOLID }],
            dots: [{ at: ZERO, size: 0.2 * AU.scale, opacity: 1 }],
          },
          tilt(AU.scale, 0, rad(-45))
        );
      },
      rest: 0,
    };
    // Years: one orbit per year round a sun. Experiment: the orbits drift outward on a loop, like ripples. A new
    // ring fades in at the sun, every ring carries its dot as it grows, and the outermost fades out past the edge.
    // At t = 0 (and for reduced motion) it is exactly the still figure: n evenly spaced rings.
    const YR = { scale: 0.2, radius: 4.2, most: 8, dot: 0.1, sun: 0.18, step: 2.8 /* seconds to grow one ring spacing */ };
    const years = {
      at: (t, value) => {
        const n = Math.min(YR.most, Math.max(1, Math.round(value)));
        const grown = t / YR.step, phase = grown - Math.floor(grown);
        // n + 1 rings on the conveyor; k + phase runs 0..n+1 (in ring spacings from the sun)
        const live = Array.from({ length: n + 1 }, (_, k) => {
          const at = k + phase, id = k - Math.floor(grown); // id stays with a ring as it travels outward
          const opacity = Math.min(1, at, Math.max(0, n + 1 - at) * 1.6) ** 1.2;
          return { ring: { ...flat((YR.radius * at) / n), opacity }, id };
        });
        const spin = (id) => 0.22 + 0.3 * (((id * 0.6180339887) % 1 + 1) % 1); // steady per-ring orbit speed
        return frame(
          {
            rings: live.map((l) => l.ring),
            dots: [
              ...live.map(({ ring, id }) => ({ at: onRing(ring, id * GOLDEN + t * spin(id)), size: YR.dot * YR.scale, opacity: ring.opacity })),
              { at: ZERO, size: YR.sun * YR.scale, opacity: 1 },
            ],
          },
          tilt(YR.scale, rad(24), rad(-12))
        );
      },
      rest: 0,
    };
    // Loans: two linked rings with a dotted line between their dots
    const LO = { scale: 0.36, radius: 1.4, travel: 0.35, dot: 0.1 };
    const loans = {
      at: (t) => {
        const s = t * LO.travel;
        const [a, b] = [{ x: -0.7, offset: rad(145) }, { x: 0.7, offset: rad(-10) }].map(({ x, offset }) => {
          const ring = { center: [x, 0, 0], a: [LO.radius, 0, 0], b: [0, LO.radius, 0], ...SOLID };
          return { ring, at: onRing(ring, s + offset) };
        });
        const dot = (at) => ({ at, size: LO.dot * LO.scale, opacity: 1 });
        return frame({ rings: [a.ring, b.ring], lines: [{ from: a.at, to: b.at, ...DOTTED }], dots: [dot(a.at), dot(b.at)] }, turn(LO.scale));
      },
      rest: 0,
    };
    // Borrowed: a stack of coins drops in, holds, then clears
    const CO = { scale: 0.22, radius: 2.6, coins: 8, gap: 0.42, fall: 1.6, drop: 0.6, stagger: 0.22, hold: 6, clear: 1.2, rest: 0.4 };
    const STACKED = 0.25 + CO.stagger * (CO.coins - 1) + CO.drop;
    const coins = {
      at: (t) => {
        const loop = t % (STACKED + CO.hold + CO.clear + CO.rest);
        const out = loop - STACKED - CO.hold;
        const base = (-(CO.coins - 1) * CO.gap) / 2;
        const rings = Array.from({ length: CO.coins }, (_, i) => {
          const y = base + i * CO.gap;
          const land = 1 - (1 - prog(loop, 0.25 + i * CO.stagger, CO.drop)) ** 3;
          const lift = prog(out, ((CO.coins - 1 - i) * CO.clear) / (2 * CO.coins), CO.clear / 2);
          return { ...flat(CO.radius, y + (1 - land) * CO.fall + lift * CO.fall), opacity: land * (1 - lift), dotted: 0 };
        });
        const top = base + (CO.coins - 1) * CO.gap;
        return frame(
          { rings, lines: [{ from: [0, base - 1, 0], to: [0, top + 1, 0], ...DOTTED, opacity: prog(loop, 0, 0.6) * (1 - prog(out, 0, CO.clear)) }] },
          tilt(CO.scale, rad(10), rad(-8))
        );
      },
      rest: STACKED,
    };
    // Experiment: Processed shows the three.js Swap Routing scene (record-three.js); its ring column moved to Active loans
    const FIGURES = { processed, audits, years, loans: processed, borrowed: coins, originated: coins };
    const figure = (id) => FIGURES[id] ?? processed;

    const MORPH = 1400, SPIN = 1.1, MAX_DPR = 2, BASE_W = 380, MIN_DOT = 0.4, UNIT = 0.44;

    return function mount(canvas, init) {
      const ctx = canvas.getContext('2d');
      if (!ctx) return { set() {} };
      const still = reduced();
      let dpr = 1, cur = init, t0 = performance.now(), morph = null, last = null, raf = 0;
      const size = () => {
        dpr = Math.min(devicePixelRatio || 1, MAX_DPR);
        const w = Math.round(canvas.clientWidth * dpr);
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== w) canvas.height = w;
      };
      const at = (now) => {
        const { at, rest } = figure(cur.figure);
        const f = at(still ? rest : (now - t0) / 1000, cur.value);
        if (!morph) return f;
        const p = Math.min(1, (now - morph.startedAt) / MORPH);
        if (p === 1) {
          morph = null;
          return f;
        }
        const s = easeInOut(p);
        return spinY(mixFrames(morph.from, f, s), SPIN * Math.sin(Math.PI * s));
      };
      const paint = (now) => {
        last = at(now);
        const k = clamp(BASE_W / (canvas.clientWidth || BASE_W), MIN_DOT, 1);
        const n = canvas.width;
        const f = k === 1 ? last : { ...last, dots: last.dots.map((d) => ({ ...d, size: d.size * k })) };
        draw(ctx, f, { x: n / 2, y: n / 2, unit: n * UNIT }, dpr);
      };
      const loop = (now) => {
        paint(now);
        raf = requestAnimationFrame(loop);
      };
      const start = () => {
        if (!still && !raf) raf = requestAnimationFrame(loop);
      };
      const stop = () => {
        cancelAnimationFrame(raf);
        raf = 0;
      };
      size();
      paint(performance.now());
      new ResizeObserver(() => {
        size();
        paint(performance.now());
      }).observe(canvas);
      new IntersectionObserver(([e]) => (e?.isIntersecting ? start() : stop())).observe(canvas);
      return {
        set(next, { cut = false } = {}) {
          const now = performance.now();
          const changed = next.figure !== cur.figure;
          morph = changed && !cut && raf && last ? { from: last, startedAt: now } : null;
          if (changed) t0 = now;
          cur = next;
          if (!raf) paint(now);
        },
      };
    };
  })();

  KW.add('record', () => {
    const sec = $('#record');
    if (!sec) return;

    // Dot field that lights up under the pointer, white at 22% (hoverDots darkLook)
    const dots = $('.l-recdots', sec);
    if (dots) KW.hoverDots(sec, dots, () => ({ color: '#fff', alpha: 0.22 }));

    // Reveal order from Record: heading useReveal(7), audit logos useReveal(8), the CTA useReveal(2)
    [['.l-split', 7], ['.l-audits', 8], ['.l-landrecord', 2]].forEach(([sel, order]) => {
      const el = $(sel, sec);
      if (!el) return;
      el.setAttribute('data-reveal-manual', '');
      KW.revealOne(el, order);
    });

    const lit = $('.l-lit', sec);
    if (lit && !reduced()) sweep(lit, SWEEP_AT);

    // RecordStage + StatMenu
    const stage = $('.l-recstage', sec);
    const menu = stage && $('.l-statmenu', stage);
    if (!stage || !menu) return;
    const tabs = $$('[role="tab"]', menu);
    const card = $('.l-recstage__card', stage);
    const big = $('.l-recstage__value .l-num', card);
    const bigSr = $('.l-recstage__value .sr-only', card);
    const mark = $('.l-statmenu__mark', menu);
    const hint = $('.l-statmenu__hint', menu);
    const tabNums = tabs.map((t) => $('.l-num', t));
    const stats = tabs.map((t, i) => {
      const box = $('.l-statmenu__value', t);
      const nodes = [...box.childNodes];
      const k = nodes.findIndex((c) => c.nodeType === 1);
      const text = (list) => list.map((c) => c.textContent).join('');
      return {
        id: t.id.replace('record-tab-', ''),
        label: $('.l-statmenu__label', t).textContent,
        value: Number(tabNums[i].dataset.num),
        decimals: Number(tabNums[i].dataset.dec || 0),
        prefix: text(nodes.slice(0, k)),
        suffix: text(nodes.slice(k + 1)),
      };
    });
    const n = stats.length;
    const cycling = !reduced() && n > 1;
    let active = 0, shown = -1, hover = null, rolled = false, live = false, labelId = stats[0]?.id;
    const art = Art(stage.querySelector('.l-recart'), { figure: stats[0].id, value: stats[0].value });

    // The progress fill is re-created on every change so its 7s animation restarts (React key = run)
    const newFill = () => {
      mark.textContent = '';
      const fill = document.createElement('span');
      fill.className = 'l-statmenu__fill';
      flag(fill, 'data-cycling', cycling);
      flag(fill, 'data-held', !live);
      fill.addEventListener('animationend', () => {
        active = (active + 1) % n;
        newFill();
        render();
      });
      mark.append(fill);
    };
    const showBig = (s) => {
      big.dataset.pre = s.prefix;
      big.dataset.suf = s.suffix;
      big.dataset.dec = s.decimals;
      if (bigSr) bigSr.textContent = `${s.prefix}${KW.format(s.value, s.decimals)}${s.suffix}`;
      if (rolled || reduced()) KW.setNum(big, s.value, { duration: ROLL });
      else {
        big.dataset.now = 0;
        KW.paint(big, 0);
      }
    };
    // Changing the art: fade out (and shrink a touch), swap while it's invisible, fade back in growing to full size.
    // The same for the hand-drawn figures and the three.js scenes (record-three.js swaps on data-stat), so nothing
    // of the previous tab shows through. (Was a spinning morph between figures, which no longer lines up now that
    // some tabs are three.js scenes: the morph ran through the old hand-drawn figures and left ghosts.)
    const ART_OUT = 280;
    let swapTimer = 0;
    const swapArt = (s, now) => {
      const apply = () => {
        art.set({ figure: s.id, value: s.value }, { cut: true });
        stage.dataset.stat = s.id; // read by record-three.js
      };
      clearTimeout(swapTimer);
      if (now || reduced()) {
        apply();
        return stage.removeAttribute('data-art-out');
      }
      stage.setAttribute('data-art-out', '');
      swapTimer = setTimeout(() => {
        apply();
        requestAnimationFrame(() => requestAnimationFrame(() => stage.removeAttribute('data-art-out')));
      }, ART_OUT);
    };
    const render = () => {
      const s = stats[active];
      menu.style.setProperty('--i', active);
      menu.style.setProperty('--h', hover ?? active);
      tabs.forEach((t, i) => {
        t.setAttribute('aria-selected', String(i === active));
        t.tabIndex = i === active ? 0 : -1;
      });
      flag(hint, 'data-on', hover !== null && hover !== active);
      card.setAttribute('aria-labelledby', `record-tab-${s.id}`);
      if (s.id !== labelId) {
        // New label element so its rise-in animation plays again (keyed by stat id)
        labelId = s.id;
        const old = $('.l-recstage__label', card);
        const label = old.cloneNode(false);
        label.textContent = s.label;
        old.replaceWith(label);
      }
      // Figure and art only change with the stat (hovering a tab must not restart the roll)
      if (active !== shown) {
        const first = shown === -1;
        shown = active;
        showBig(s);
        swapArt(s, first);
      }
    };
    const select = (i) => {
      active = i;
      newFill();
      render();
    };

    flag(mark, 'data-cycling', cycling);
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(i));
      t.addEventListener('keydown', (e) => {
        const last = n - 1;
        const to =
          e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (active === last ? 0 : active + 1)
          : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (active === 0 ? last : active - 1)
          : e.key === 'Home' ? 0 : e.key === 'End' ? last : null;
        if (to === null) return;
        e.preventDefault();
        select(to);
        tabs[to]?.focus();
      });
      const on = () => {
        hover = i;
        render();
      };
      const off = () => {
        hover = null;
        render();
      };
      t.addEventListener('pointerenter', on);
      t.addEventListener('pointerleave', off);
      t.addEventListener('focus', on);
      t.addEventListener('blur', off);
    });

    // The fill only runs while the menu is on screen
    inView(menu, (v) => {
      live = v;
      flag($('.l-statmenu__fill', mark), 'data-held', !v);
    });

    // Tab figures count up from 0 the first time the menu is seen (StatMenu + CountUp)
    if (!reduced()) {
      tabNums.forEach((el) => {
        el.dataset.now = 0;
        KW.paint(el, 0);
      });
    }
    const played = () => {
      flag(menu, 'data-played', true);
      tabNums.forEach((el, i) => KW.setNum(el, stats[i].value, { duration: ROLL, delay: i * MENU_STAGGER }));
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(([e]) => {
        if (!e?.isIntersecting) return;
        io.disconnect();
        played();
      }, { rootMargin: '0px 0px -10% 0px' });
      io.observe(menu);
    } else played();

    // Stage enters at 35% visible; the card fades in and the big figure rolls up 400ms later
    const enter = () => {
      flag(stage, 'data-entered', true);
      setTimeout(() => {
        rolled = true;
        flag(stage, 'data-rolled', true);
        showBig(stats[active]);
      }, ROLL_AFTER);
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(([e]) => {
        if (!e?.isIntersecting) return;
        io.disconnect();
        enter();
      }, { threshold: STAGE_THRESHOLD });
      io.observe(stage);
    } else enter();

    newFill();
    render();
  });

  /* ---------- What's New (NewsFeed) ---------- */
  // Desktop: clicking a row swaps the featured article (new image fades and scales in over the old,
  // copy rises in). At 960px and below the feature hides and the list becomes an accordion.
  const FEATURE_IN = 800; // featureIn flag clears 800ms after a pick
  KW.add('news', () => {
    const sec = $('#news');
    if (!sec) return;
    // Reveal order from NewsFeed: title useReveal(11), grid useReveal(12)
    [['.l-feed__title', 11], ['.l-feed__grid', 12]].forEach(([sel, order]) => {
      const el = $(sel, sec);
      if (!el) return;
      el.setAttribute('data-reveal-manual', '');
      KW.revealOne(el, order);
    });

    const feature = $('#news-feature', sec);
    const media = $('.l-feed__media', feature);
    const items = $$('.l-feed__list > li', sec);
    if (!feature || !items.length) return;
    const posts = items.map((li) => ({
      title: $('.l-feed__row-title', li).textContent,
      text: $('.l-feed__panel-body p', li)?.textContent ?? '',
      image: $('.l-feed__panel-body img', li)?.getAttribute('src'),
      href: $('.l-feed__panel-body a', li)?.getAttribute('href'),
    }));
    const rows = items.map((li) => $('.l-feed__row', li));
    const panels = items.map((li) => $('.l-feed__panel', li));
    const mq = matchMedia('(max-width: 960px)');
    let st = { feature: 0, turn: 0, featureIn: false, images: [{ key: 0, article: 0 }], folded: false };
    let snapped = null, snap = null, restTimer = 0;
    const imgs = new Map([[0, $('img', media)]]);

    const dispatch = (a) => {
      const prev = st;
      if (a.type === 'pick') {
        if (a.article === st.feature) return;
        const turn = st.turn + 1, img = { key: turn, article: a.article };
        st = { feature: a.article, turn, featureIn: true, images: a.instant ? [img] : [...st.images, img], folded: false };
      } else if (a.type === 'settle') {
        const left = st.images.filter((i) => i.key >= a.key);
        if (left.length === st.images.length) return;
        st = { ...st, images: left };
      } else if (a.type === 'rest') {
        if (!(st.featureIn && st.turn === a.turn)) return;
        st = { ...st, featureIn: false };
      } else if (a.type === 'fold') st = { ...st, folded: !st.folded };
      render(prev);
    };

    const render = (prev) => {
      const stacked = mq.matches;
      const post = posts[st.feature];
      // Feature article
      feature.classList.toggle('is-in', st.featureIn);
      media.href = post.href;
      if (st.turn !== prev.turn) {
        // React re-keys the copy and the Read More link per turn, so their animations replay
        const copy = $('.l-feed__copy', feature);
        const fresh = copy.cloneNode(true);
        $('h3', fresh).textContent = post.title;
        $('p', fresh).textContent = post.text;
        copy.replaceWith(fresh);
        const more = $('.l-feed__more', feature);
        const m = more.cloneNode(true);
        m.href = post.href;
        more.replaceWith(m);
      }
      // Image stack: new images animate in over the old, then the old ones are dropped
      const keep = new Set(st.images.map((i) => i.key));
      for (const [key, img] of imgs) if (!keep.has(key)) (img.remove(), imgs.delete(key));
      for (const { key, article } of st.images) {
        if (imgs.has(key)) continue;
        const img = document.createElement('img');
        img.className = key === 0 ? 'is-on' : 'is-in';
        img.src = posts[article].image;
        img.alt = '';
        if (key) img.addEventListener('animationend', () => dispatch({ type: 'settle', key }));
        media.append(img);
        imgs.set(key, img);
      }
      // List rows and mobile panels
      items.forEach((li, i) => {
        const open = i === st.feature, unfolded = open && !st.folded;
        flag(li, 'data-open', unfolded);
        flag(li, 'data-snap', i === snapped);
        const row = rows[i];
        if (!stacked && open) row.setAttribute('aria-current', 'true');
        else row.removeAttribute('aria-current');
        if (stacked) row.setAttribute('aria-expanded', String(unfolded));
        else row.removeAttribute('aria-expanded');
        row.setAttribute('aria-controls', stacked ? panels[i].id : 'news-feature');
        panels[i].inert = !(stacked && unfolded);
        const pimg = $('img', panels[i]);
        if (pimg) pimg.loading = stacked ? 'eager' : 'lazy';
      });
      // Keep the tapped row still while the panel above it snaps shut (useLayoutEffect)
      if (snap) {
        const dy = snap.row.getBoundingClientRect().top - snap.top;
        snap = null;
        if (Math.abs(dy) >= 0.5) scrollBy({ top: dy, behavior: 'instant' });
      }
      // featureIn clears after 800ms (the timer restarts on every turn)
      if (st.featureIn !== prev.featureIn || st.turn !== prev.turn) {
        clearTimeout(restTimer);
        if (st.featureIn) {
          const turn = st.turn;
          restTimer = setTimeout(() => dispatch({ type: 'rest', turn }), FEATURE_IN);
        }
      }
    };

    rows.forEach((row, i) =>
      row.addEventListener('click', () => {
        if (mq.matches) {
          const below = !st.folded && st.feature < i;
          snap = below ? { row, top: row.getBoundingClientRect().top } : null;
          snapped = below ? st.feature : null;
          dispatch(i === st.feature ? { type: 'fold' } : { type: 'pick', article: i, instant: true });
        } else if (i !== st.feature) dispatch({ type: 'pick', article: i, instant: reduced() });
      })
    );
    mq.addEventListener('change', () => render(st));
    render(st);
  });

  /* ---------- Sign for Alpha (SignForAlpha) ---------- */
  // Enter a first name, the paper card lifts and flattens, the name is written in as a handwritten
  // signature stroke by stroke, then email + consent. Nothing is sent: the live site has no endpoint
  // either, it waits 700ms and shows the thanks line.
  const GLYPHS = {
    up: {
      a:{w:46,ml:-7,mr:-10,d:`M14.9987 32.0003C20.8769 23.2406 40.7942 1.02295 44.6176 1.58265C48.4411 2.14235 25.4397 26.0685 19.6688 50.0398C28.2839 11.7157 5.83642 32.6888 1.46688 33.1804C4.63512 27.4831 32.8719 20.946 44.7496 24.6628`},
      b:{w:47,ml:-13,mr:-5,d:`M25.7369 6.82933C16.1889 19.6519 13.2127 26.1056 8.11585 37.5574C21.5374 6.58445 41.1497 1.82882 45.1601 3.92338C52.3423 8.2922 18.8269 29.8371 17.6306 27.2038C16.4343 24.5705 38.5178 23.6728 37.9785 29.4181C36.1831 44.0806 -7.20643 55.631 2.96733 40.4898C7.27648 33.1286 25.3502 33.1885 27.7453 35.702`},
      c:{w:37,ml:-6,mr:-5,d:`M35.1522 7.2324C38.1612 -9.90171 5.01684 18.1833 1.44481 44.1581C-0.863382 60.9427 22.8446 32.2692 28.2295 28.4927`},
      d:{w:45,ml:-6,mr:-6,d:`M26.5606 9.18304C16.6848 26.0062 3.378 46.7523 1.89258 45.5634C-3.1006 40.6888 26.7398 2.16864 41.7793 5.25978C51.1122 6.68653 19.6065 49.6651 9.26293 46.2174C4.62623 44.3152 20.0819 27.7895 31.6737 29.9295`},
      e:{w:46,ml:-8,mr:-10,d:`M38.6505 10.5127C38.6505 10.5127 50.1156 2.77326 42.1993 4.69163C34.283 6.61 7.29611 24.5362 9.21359 27.9759C11.1311 31.4157 26.8097 26.7853 26.8097 26.7853C12.5763 31.9276 -0.576393 42.3963 1.21022 45.8361C2.99682 49.2758 27.2051 38.229 27.2051 38.229`},
      f:{w:60,ml:-5,mr:-13,d:`M3.99414 15.4999C18.0539 7.88344 40.9941 2.5 58.4941 4.49991C15.9941 5.5 23.4941 9 1.49414 47.4999C4.49414 33.5 3.99414 25.5 43.9941 22.9999`},
      g:{w:40,ml:-6,mr:0,d:`M37.4677 13.6689C40.3847 3.01441 37.7852 1.4925 29.7299 4.91693C7.78844 14.6201 -4.26276 42.3972 4.55267 46.0754C13.3681 49.7537 42.3496 30.9185 34.1686 26.4792C29.0318 23.8791 9.56239 45.1242 14.3821 47.6611`},
      h:{w:54,ml:-6,mr:-8,d:`M35.957 3.99976C23.1235 22.025 18.442 31.2217 10.457 47.4998C26.957 5.99983 30.457 37.5 52.957 7.5C33.957 29.4998 32.957 37.6924 29.457 38.5C25.957 39.3076 0.957031 32.5 0.957031 29.4998C23.1446 22.8906 34.5662 20.6514 50.957 22.4998`},
      i:{w:49,ml:-16,mr:-25,d:`M16.7648 9.03851C21.8129 5.77875 25.3024 4.00811 47.421 2.22626C35.7012 1.49995 34.274 -0.0548382 21.4876 22.9726C8.70118 45.9999 13.2012 40 1.2832 48.9828C3.36519 44.9656 17.2012 40.4999 23.7334 42.0158`},
      j:{w:53,ml:-6,mr:-24,d:`M5.91946 15.5C13.9195 9.49996 30.9194 3.38158 51.4194 4.99996C41.4194 -5.99996 36.9194 7.49985 26.4195 22C15.9195 36.5001 11.9204 40.4999 5.92029 45C-5.57979 53.6248 6.91943 32.5002 18.9197 21.0001C30.9199 9.5 15.9195 31.5 15.9195 31.5`},
      k:{w:59,ml:-3,mr:-23,d:`M30.6585 5.69873C20.8873 19.471 15.4101 28.7219 5.65848 46.1987C22.4604 13.4133 39.6585 11.6987 53.1585 9.69873C64.6585 8.19873 51.1585 20.1987 51.1585 20.1987C80.6585 -7.30127 -1.22332 24.1987 1.15848 37.6987C2.39349 44.6987 37.1585 35.6987 37.1585 35.6987`},
      l:{w:30,ml:-5,mr:-7,d:`M28.5059 3.6123C19.5058 9.1123 -1.12359 39.6123 1.00666 46.6123C2.22398 50.6123 28.5059 38.6123 28.5059 38.6123`},
      m:{w:49,ml:-10,mr:-7,d:`M1.48242 48.3176C8.1298 31.8088 14.4004 21.838 29.9824 2.81763C29.9824 2.81763 10.9824 34.8176 17.4824 37.8176C22.4824 40.1253 47.4824 9.31763 47.4824 9.31763C34.5795 28.6674 30.1369 37.0839 29.4824 45.8176`},
      n:{w:45,ml:-10,mr:-4,d:`M1.73633 45.7104C2.46255 39.6904 11.2363 23.2104 19.7363 14.2104C17.7363 36.7104 21.3778 43.3814 24.7363 43.2104C28.0949 43.0395 33.0666 31.1917 43.2363 5.21045`},
      o:{w:34,ml:-1,mr:-1,d:`M19.2264 13.6837C12.2264 15.1837 -0.773614 43.6837 6.72639 46.1837C14.2264 48.6837 43.2258 13.6837 28.7272 5.68376C13.2266 -2.86957 -2.2744 33.1838 2.22656 40.6838C6.72753 48.1839 20.7264 29.6837 20.7264 29.6837`},
      p:{w:52,ml:-3,mr:-12,d:`M6.17969 47.4213C13.346 34.4334 17.26 27.7753 26.1804 13.4212C15.6807 22.9212 7.17969 26.4211 1.17969 30.4214C15.1797 10.4213 55.1797 -3.07861 50.1799 7.42125C45.1801 17.9211 24.6017 34.3749 19.6797 37.4214C7.56237 44.9214 28.6797 21.4214 35.1797 24.9213`},
      q:{w:41,ml:-3,mr:-3,d:`M33.1765 13.6025C25.1765 0.102458 -5.32345 39.1026 10.1765 43.6025C21.6765 46.6025 45.4375 13.6025 39.1765 4.60246C31.1766 -6.89746 -5.82409 18.6025 3.17655 31.6024C10.7926 42.6025 22.1589 20.9042 26.1758 27.6025C27.6751 30.1026 27.1751 49.6026 38.6758 44.6025`},
      r:{w:58,ml:-4,mr:-8,d:`M12.0195 45.3685C19.1859 32.3806 23.0999 25.7226 32.0203 11.3685C21.5205 20.8685 5.01953 34.2139 1.01953 30.7139C6.01953 17.2138 71.5195 -7.28639 53.5188 13.7136C43.6613 25.2136 12.0195 41.7136 14.0195 38.2136C37.0871 17.3054 32.9838 44.188 46.7608 39.6997`},
      s:{w:46,ml:-2,mr:-14,d:`M44.435 9.39728C49.435 -5.10286 -4.56457 25.3972 1.43476 32.8973C6.23411 38.8972 25.0605 38.3972 24.4355 40.8972C23.8105 43.3972 10.9355 44.8972 7.93479 42.8973`},
      t:{w:62,ml:-17,mr:-29,d:`M1.31836 20.8976C6.45115 13.0499 39.3184 2.39746 60.3184 4.8976C33.3184 4.8976 36.3184 8.89746 14.3184 46.8976`},
      u:{w:44,ml:-1,mr:-10,d:`M15.1867 11.5769C8.1875 11.5769 -2.81417 40.0769 3.68673 41.0769C10.1876 42.0769 42.6867 5.0769 42.6867 5.0769C42.6867 5.0769 17.1875 43.5769 23.6867 46.5769`},
      v:{w:41,ml:-6,mr:-15,d:`M17.7137 11.0771C1.95501 41.7408 0.214021 47.5771 2.71479 48.0771C5.21556 48.5771 21.7148 24.0771 39.2137 3.07715`},
      w:{w:57,ml:-6,mr:-8,d:`M24.8836 9.06641C19.8837 9.06641 -2.11633 44.0664 1.88364 44.5664C5.88362 45.0664 29.8828 9.06641 32.3836 10.0664C32.3836 12.5664 26.8828 38.0664 33.3836 40.0664C39.8845 42.0664 55.8836 7.06641 55.8836 7.06641`},
      x:{w:41,ml:-13,mr:-11,d:`M39.293 8.5227C23.1329 20.8029 15.0268 30.1783 0.792969 47.5227C20.8836 24.5227 13.5352 35.0227 14.293 2.02271C13.7765 24.514 15.5889 33.6064 19.293 49.0227`},
      y:{w:35,ml:2,mr:-12,d:`M16.8032 1.3594C12.7184 0.602171 -1.69718 28.9308 2.30381 28.3593C6.30481 27.7879 33.8032 2.8594 33.8032 2.8594C14.0741 30.0733 5.30273 48.8594 8.80324 49.8594C12.3037 50.8594 30.3027 19.8594 6.80324 39.8594`},
      z:{w:55,ml:-8,mr:-9,d:`M18.4364 13.4383C15.9364 8.93822 51.9364 -1.5618 53.9364 4.43828C55.9364 10.4384 13.9362 25.9382 1.93593 44.4382C-5.52379 55.9382 31.4361 37.9382 38.9364 36.9383`},
    },
    lo: {
      a:{w:13,ml:0,mr:-4,d:`M5.99958 25C5.73591 21.1582 1.99899 25.5 1.49941 28C1.00013 30.5 7.65454 23.3545 7.65454 23.3545C3.5802 27.3691 3.29278 30.5313 4.09638 30.7478C5.08629 31.0263 12.2012 24.7466 12.2012 24.7466`},
      b:{w:17,ml:-1.5,mr:-6,d:`M15.9206 5.40527L2.07203 28.8782C1.02375 28.8035 6.74541 22.7468 8.7643 23.9805C10.5595 25.4012 1.88642 33.589 1.17541 32.0187C0.464395 30.4485 9.73655 25.9621 13.9253 24.7283`},
      c:{w:11,ml:0,mr:-4,d:`M5.63386 24.0707C5.12282 21.6404 0.607995 27.2758 1.82723 28.005C3.15925 28.5935 9.75939 24.6736 9.75939 24.6736`},
      d:{w:20,ml:0,mr:-11.3,d:`M6.08732 26.1229C8.23611 18.5681 -0.331592 27.5316 1.908 28.6301C7.01852 28.6767 10.2741 20.6086 19.1923 6.23315C9.56633 22.4841 2.35848 34.2032 2.35848 34.2032`},
      e:{w:11,ml:0,mr:-4,d:`M3.07713 25.3392C3.03314 27.7282 6.78706 24.9554 6.03999 23.505C4.44172 21.2653 -0.294204 28.3892 2.71291 28.2186C5.35941 27.9626 10.2422 24.7207 10.2422 24.7207`},
      f:{w:19,ml:-6,mr:-6,d:`M17.7207 13.1365C8.45405 23.5754 -1.22714 43.6967 2.45623 40.1666C6.13959 36.6365 12.1704 24.6314 8.13529 26.9287C6.46836 27.8777 12.1416 27.8273 15.3106 24.7416`},
      g:{w:23,ml:-10,mr:-4,d:`M15.8299 24.1058C14.7224 20.2293 8.05794 29.529 11.1896 27.8486C13.4811 26.531 17.2991 22.5381 17.2991 22.5381C15.8865 28.7238 1.15713 50.9628 1.47176 43.8335C1.59134 36.4678 10.0592 36.074 20.9856 24.7167`},
      h:{w:18,ml:-1,mr:-4,d:`M14.75 6.08472C8.75724 15.6124 5.74081 20.6113 1.16797 28.7222C2.27051 26.7174 7.40879 23.7648 9.19185 23.8223C10.4381 23.8798 8.46919 26.815 9.75037 27.5733C11.2054 28.4346 16.3726 24.6677 16.3726 24.6677`},
      i:{w:9,ml:0,mr:-3.5,d:`M3.7548 22.9229C2.60207 23.529 -0.752212 29.5295 1.61166 28.7618C3.97553 27.994 5.61205 25.8726 7.67374 24.721`},
      j:{w:23,ml:-14,mr:-5,d:`M18.24 23.0059C16.0413 28.6829 1.71142 51.8946 1.71177 43.8826C1.62097 38.7092 9.17395 37.2442 21.5819 24.5625`},
      k:{w:17,ml:0,mr:-6.5,d:`M15.7207 6.04492C9.81615 15.6875 6.702 20.8513 1.7832 29.2278C6.71346 22.5005 7.97044 24.3967 8.53371 25.0963C6.93134 22.6684 3.19642 26.693 4.13275 27.9568C5.06907 29.2205 9.96155 26.6057 13.3705 24.8444`},
      l:{w:19,ml:-4,mr:-12,d:`M0.800781,34.0845C7.00167,23.7712 10.562,17.889 17.543,6.64502`},
      m:{w:19,ml:0,mr:-5,d:`M4.23047 23.5026L0.871094 29.4474C3.50472 25.5411 6.75255 22.8947 9.44272 21.6504C7.06863 25.4683 5.83806 27.9029 6.63039 28.2444C7.09897 28.3943 7.92245 27.8359 12.5443 24.6228C11.5082 26.1726 11.4655 26.753 11.9412 27.2936C12.31 27.6478 13.3286 27.1883 17.2828 24.5797`},
      n:{w:15,ml:0,mr:-5,d:`M4.42188 23.1724L1.16211 28.4658C3.87099 25.9122 7.65167 23.2024 8.42922 23.7108C8.87781 23.9799 6.69468 26.9705 7.8311 27.4191C8.96753 27.8677 11.8983 25.565 14.0814 24.7575`},
      o:{w:7,ml:0,mr:-2.5,d:`M3.30217 23.604C2.72482 23.9566 0.574341 28.3484 1.66563 28.4119C2.75692 28.4755 7.24524 21.8731 4.4886 23.027C3.29045 23.5286 2.14727 24.4054 2.14727 24.4054`},
      p:{w:20,ml:-10,mr:-2.5,d:`M15.0664 22.3301C8.76943 32.3849 6.19117 36.8558 1.41211 45.0713C13.0127 25.9291 12.9105 23.9189 16.1863 22.9881C24.4611 20.4162 13.3535 31.3002 12.6334 25.7561`},
      q:{w:16,ml:-6,mr:-2,d:`M13.2541 23.388C11.6304 20.8016 7.32619 26.9844 7.06533 28.6014C6.90881 29.619 14.3173 22.4192 14.3173 22.4192C10.93 28.6504 4.52861 38.6885 1.19336 45.3776C5.16165 38.8933 7.66029 36.0655 13.9238 36.1798`},
      r:{w:13,ml:-1,mr:-3,d:`M4.04688 23.3381L1.02539 30.1005C7.1047 22.5828 11.8527 19.8132 11.2412 24.1654`},
      s:{w:14,ml:-4,mr:-4,d:`M8.95035 23.3347C8.289 21.833 5.66489 23.7794 5.71956 28.8314C5.77422 33.8834 1.12107 35.424 0.98514 33.3617C0.883641 31.4008 3.52325 32.4975 12.6583 24.7513`},
      t:{w:24,ml:-3.5,mr:-12.5,d:`M0.966797 16.3342C6.66806 14.1572 15.5438 14.1786 22.957 15.9795C12.1532 14.4252 15.852 9.92493 18.1685 5.96021C9.87226 17.3225 -0.709346 36.7351 1.78362 36.9101C3.40185 37.0413 9.39371 29.0376 13.8793 24.8435`},
      u:{w:13,ml:0,mr:-4.5,d:`M4.02467 23.277C3.02512 22.8065 0.89338 26.614 1.20215 28.0439C1.51091 29.4737 7.5177 23.0864 7.5177 23.0864C7.5177 23.0864 4.71947 27.0005 5.80301 28.3576C6.96087 28.8941 10.5935 24.8364 11.7727 24.2932`},
      v:{w:9,ml:0,mr:-4.5,d:`M3.3522 23.8316C1.86784 24.4052 0.653752 28.489 0.990061 28.894C1.93472 29.1302 3.78484 26.7863 7.70664 21.334`},
      w:{w:12,ml:0,mr:-4,d:`M4.44922 23.4512C2.98177 24.6314 2.45348 25.9122 1.51172 28.1755C2.13496 28.0666 3.11068 27.0596 5.82622 24.4928C5.82622 24.4928 5.56819 27.1648 6.38421 27.4688C8.28137 28.1756 10.8109 23.4513 10.8109 23.4513`},
      x:{w:10,ml:0,mr:-4,d:`M0.835938 28.9592C3.16429 26.7004 4.72124 25.4641 8.51758 23.3816C4.59281 26.4933 3.0991 27.1789 3.76827 23.2859C3.43652 25.6778 3.28964 27.0239 3.54516 29.5011`},
      y:{w:21,ml:-9,mr:-4,d:`M12.7596 23.2466C11.7764 22.8447 9.49733 28.5405 10.2142 28.4672C10.931 28.3939 16.2577 23.541 16.1552 24.1849C16.7988 27.8118 2.76345 49.8665 1.16523 44.1016C0.00381581 39.4883 5.35733 40.4355 20.0861 24.6317`},
      z:{w:24,ml:-10,mr:-4,d:`M13.3307 24.7886C15.2097 23.6362 19.139 21.8648 17.6386 23.8652C16.1382 25.8657 10.3676 30.2901 10.2522 32.2137C17.4465 33.5602 3.98082 48.6028 1.78771 44.6787C-0.0557117 41.3803 7.25054 41.1392 22.4092 24.7886`},
    },
  };
  const SVG = 'http://www.w3.org/2000/svg';
  const WRITE_AFTER = 300; // the signature starts 300ms after the card lifts
  const FAKE_SEND = 700;
  const MAX_FIT = 2.05;
  const HOVER_RISE = 18; // card lift (px) that maps to a full shadow
  const CARD_TILT = (80 * Math.PI) / 180;
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const pad2 = (n) => String(n).padStart(2, '0');
  const stampDate = (d) => `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;

  // Handwriting: one SVG glyph per letter, new letters are stroked in one after another
  class Ink {
    constructor(el) {
      this.el = el;
      this.text = '';
      this.penFreeAt = 0;
    }
    set(raw) {
      const t = raw.normalize('NFD').replace(/[̀-ͯ]/g, '');
      if (t === this.text) return;
      if (t.startsWith(this.text)) this.append(t.slice(this.text.length), true);
      else {
        this.el.textContent = '';
        this.penFreeAt = 0;
        this.append(t, false);
      }
      this.text = t;
    }
    append(chars, animate) {
      for (const c of chars) {
        const g = glyph(c);
        if (!g) continue;
        this.el.append(g);
        const path = g.querySelector('path');
        if (path && animate && !reduced()) this.stroke(path);
      }
    }
    stroke(path) {
      const len = Math.ceil(path.getTotalLength()) + 1;
      const dur = Math.min(520, Math.max(160, len * 2.4));
      const now = performance.now();
      const wait = Math.max(0, this.penFreeAt - now);
      this.penFreeAt = now + wait + dur * 0.85;
      path.style.strokeDasharray = String(len);
      path.style.strokeDashoffset = String(len);
      path.getBoundingClientRect();
      path.style.transition = `stroke-dashoffset ${dur}ms cubic-bezier(0.45, 0.05, 0.4, 1) ${wait}ms`;
      path.style.strokeDashoffset = '0';
    }
  }
  function glyph(c) {
    if (c === ' ' || c === '-') {
      const s = document.createElement('span');
      s.className = 'glyph glyph--space';
      return s;
    }
    const lo = c.toLowerCase();
    if (!(lo.length === 1 && lo >= 'a' && lo <= 'z')) return null;
    const set = c === lo ? 'lo' : 'up', g = GLYPHS[set][lo];
    const span = document.createElement('span');
    span.className = `glyph glyph--${set}`;
    span.style.width = `${g.w}px`;
    span.style.marginLeft = `${g.ml}px`;
    span.style.marginRight = `${g.mr}px`;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', `0 0 ${g.w} 51`);
    svg.setAttribute('width', String(g.w));
    svg.setAttribute('height', '51');
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', g.d);
    svg.append(path);
    span.append(svg);
    return span;
  }
  // Scale the signature to fit the line (max 2.05x)
  function fitInk(ink, line) {
    const paths = ink.querySelectorAll('path');
    if (!paths.length) return;
    ink.style.setProperty('--fit', '1');
    ink.style.setProperty('--offset', '0px');
    const box = ink.getBoundingClientRect();
    const zoom = line.getBoundingClientRect().width / line.offsetWidth || 1;
    let left = Infinity, right = -Infinity;
    for (const p of paths) {
      const r = p.getBoundingClientRect();
      left = Math.min(left, r.left);
      right = Math.max(right, r.right);
    }
    const inkLeft = (left - box.left) / zoom, inkRight = (right - box.left) / zoom;
    const fit = Math.min(MAX_FIT, (line.offsetWidth - 6) / (inkRight - Math.min(0, inkLeft)));
    const offset = Math.max(2, -inkLeft * fit + 2);
    ink.style.setProperty('--fit', fit.toFixed(3));
    ink.style.setProperty('--offset', `${offset.toFixed(1)}px`);
  }
  // The resting card rises a little (and breathes) while hovered, and its shadow grows with it
  function hoverLift({ card, shade, isLifted }) {
    const still = reduced();
    const canHover = matchMedia('(hover: hover)').matches;
    let pos = 0, raf = 0, goal = 0, last = 0;
    const apply = (v) => {
      pos = v;
      card.style.setProperty('translate', `0 ${(-v * Math.sin(CARD_TILT)).toFixed(2)}px ${(v * Math.cos(CARD_TILT)).toFixed(2)}px`);
      shade.style.setProperty('--k', (v / HOVER_RISE).toFixed(3));
    };
    const tick = (t) => {
      raf = 0;
      const lifted = isLifted();
      const over = canHover && !lifted && (card.matches(':hover') || shade.matches(':hover'));
      const target = over ? 16 + (still ? 0 : Math.sin(t / 1400) * 2) : 0;
      const k = 1 - Math.exp(-Math.min(50, t - last || 16) / (lifted ? 80 : 340));
      last = t;
      goal = still ? target : goal + (target - goal) * k;
      const next = still ? target : pos + (goal - pos) * k;
      if ((over && !still) || Math.abs(target - next) > 0.02) {
        apply(next);
        raf = requestAnimationFrame(tick);
      } else {
        goal = target;
        last = 0;
        apply(target);
      }
    };
    const wake = () => (raf ||= requestAnimationFrame(tick));
    if (canHover) for (const el of [card, shade]) {
      el.addEventListener('pointerenter', wake);
      el.addEventListener('pointerleave', wake);
    }
    return { wake };
  }

  KW.add('signup', () => {
    const sec = $('#signup');
    if (!sec) return;
    const intro = $('.l-sign__intro', sec);
    const start = $('.l-sign__start', sec);
    const nameIn = $('#sign-name', sec);
    const shade = $('.l-sign__shade', sec);
    const card = $('.l-sign__card', sec);
    const form = $('#sign-form', sec);
    const back = $('.l-sign__back', sec);
    const sig = $('.l-sign__sig', sec);
    const inkEl = $('.l-sign__ink', sec);
    const email = $('.l-sign__email', sec);
    const consentBox = $('.l-sign__consent', sec);
    const check = $('.l-sign__check', sec);
    const submit = $('.l-sign__foot [type="submit"]', sec);
    const stamp = $('.l-sign__stamp', sec);
    const status = $('.l-sign__status', sec);
    if (!start || !card || !form) return;

    const ink = new Ink(inkEl);
    const lift = hoverLift({ card, shade, isLifted: () => sec.classList.contains('is-lifted') });
    let lifted = false, consent = false, emailBad = null, phase = 'idle', writeTimer = 0, statusErr = false;
    const name = () => nameIn.value;
    const refit = () => fitInk(inkEl, sig);
    const say = (text, error) => {
      status.textContent = text;
      statusErr = !!error;
      status.classList.toggle('is-error', statusErr);
    };

    const setLifted = (on) => {
      lifted = on;
      sec.classList.toggle('is-lifted', on);
      intro.inert = on;
      form.inert = !on;
      clearTimeout(writeTimer);
      removeEventListener('resize', refit);
      if (!on) return;
      // Clear, then write the name in once the card has flattened
      ink.set('');
      writeTimer = setTimeout(() => {
        ink.set(name().trim());
        refit();
        email.focus({ preventScroll: true });
      }, reduced() ? 0 : WRITE_AFTER);
      addEventListener('resize', refit);
    };
    const go = () => {
      const ok = !!name().trim();
      nameIn.setAttribute('aria-invalid', String(!ok));
      if (ok) {
        setLifted(true);
        lift.wake();
      } else nameIn.focus();
    };

    start.addEventListener('submit', (e) => {
      e.preventDefault();
      go();
    });
    nameIn.addEventListener('input', () => nameIn.removeAttribute('aria-invalid'));
    shade.addEventListener('click', go);
    card.addEventListener('click', () => !lifted && go());
    back.addEventListener('click', (e) => {
      e.stopPropagation();
      setLifted(false);
      lift.wake();
      nameIn.focus({ preventScroll: true });
    });
    check.addEventListener('change', () => {
      stamp.textContent = stampDate(new Date());
      consent = check.checked;
      sec.classList.toggle('is-witnessed', consent);
      consentBox.classList.remove('is-invalid');
      if (consent && statusErr) say('', false);
    });
    email.addEventListener('input', () => {
      if (emailBad === true && EMAIL.test(email.value.trim())) {
        emailBad = null;
        email.removeAttribute('aria-invalid');
        say('', false);
      }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (phase !== 'idle') return;
      const ok = EMAIL.test(email.value.trim());
      emailBad = !ok;
      email.setAttribute('aria-invalid', String(!ok));
      consentBox.classList.toggle('is-invalid', !consent);
      if (!ok) {
        say('Enter a valid email address.', true);
        email.focus();
        return;
      }
      if (!consent) {
        say('Tick the box to receive the newsletter.', true);
        check.focus();
        return;
      }
      // Experiments copy: nothing is sent anywhere
      const first = name().trim();
      say('', false);
      phase = 'signing';
      submit.disabled = true;
      submit.textContent = 'Signing…';
      setTimeout(() => {
        phase = 'done';
        submit.textContent = 'Signed';
        sec.classList.add('is-done');
        say(`Thanks, ${first}. You’re on the list for alpha.`, false);
      }, FAKE_SEND);
    });
  });

  /* ---------- Footer: generated newspaper behind the links (Footer + newsprint) ---------- */
  // A faint, seeded newspaper page (masthead, columns of headlines, grey text bars, halftone photos)
  // drawn once the footer is within two screens, and redrawn on resize and when fonts load.
  const Paper = (() => {
    const HEADLINES = [
      'Credit Markets Open Onchain', 'Vaults Rebalance Through the Night', 'Liquidity Finds Its Level', 'Risk, Priced in Real Time',
      'A New Ledger for Global Capital', 'Lenders and Borrowers, at Last', 'Yields Hold as Markets Settle', 'Settlement in Seconds',
      'The Case for Isolated Risk', 'Capital Without Borders', 'Collateral, Reconsidered', 'Stablecoins Find Work',
      'Every Asset, Its Own Market', 'Liquidations, Handled Calmly', 'Connecting the Dots', 'Treasuries Take to the Chain',
      'The Quiet Work of Curators', 'A Market for Every Need', 'Oracles Keep Their Watch', 'Institutions Step Onchain',
      'Fixed Rates Arrive', 'Idle Assets Go to Work', 'Deep Pools, Thin Spreads', 'Stress Tests, Passed',
      'Funds Find the Chain', 'Borrowing, Without the Bank', 'The Long View on Yield', 'Markets That Never Close',
      'Guardrails for Every Vault', 'The New Balance Sheet',
    ];
    const BYLINES = ['BY THE LEDGER DESK', 'FROM OUR MARKETS CORRESPONDENT', 'BY A STAFF REPORTER', 'SPECIAL TO THE LEDGER'];
    const COL = 236, GUTTER = 22, LINE = 6.5, BAR_H = 2, WORD_GAP = 3, HEAD = 19, HEAD_LEAD = 21, DOT = 1.9;
    const rng = (seed) => {
      let s = seed >>> 0;
      return () => {
        s = (s + 1831565813) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };
    const wrap = (text, max) => {
      const out = [];
      let line = '';
      for (const w of text.split(' ')) {
        if (line && line.length + 1 + w.length > max) {
          out.push(line);
          line = w;
        } else line = line ? `${line} ${w}` : w;
      }
      if (line) out.push(line);
      return out;
    };
    function layout(w, h, date, seed = 2026) {
      const rand = rng(seed), between = (a, b) => a + (b - a) * rand();
      const margin = w < 721 ? 20 : 32, inner = w - 2 * margin, items = [], mono = { font: 'mono', size: 10 };
      items.push({ kind: 'text', x: margin, y: 96, text: date, align: 'left', ...mono });
      if (w >= 721)
        items.push(
          { kind: 'text', x: w / 2, y: 96, text: 'THE ONCHAIN LEDGER', align: 'center', ...mono },
          { kind: 'text', x: w - margin, y: 96, text: 'LATE EDITION · 0 SOL', align: 'right', ...mono }
        );
      items.push({ kind: 'bar', x: margin, y: 104, w: inner, h: 1.5, ink: 1 }, { kind: 'bar', x: margin, y: 108, w: inner, h: 0.75, ink: 1 });
      const cols = Math.max(2, Math.min(8, Math.round(inner / COL)));
      const cw = (inner - GUTTER * (cols - 1)) / cols;
      // One line of "words" (grey bars)
      const words = (x, y, width, ragged) => {
        const ws = [];
        let used = 0;
        while (used < width) {
          const ww = between(6, 34);
          if (used + ww > width) break;
          ws.push(ww);
          used += ww + WORD_GAP;
        }
        if (!ws.length) return;
        const sum = ws.reduce((a, b) => a + b, 0);
        const gap = ragged || ws.length < 2 ? WORD_GAP : (width - sum) / (ws.length - 1);
        let cx = x;
        for (const ww of ws) {
          items.push({ kind: 'bar', x: cx, y, w: ww, h: BAR_H, ink: 0.85 });
          cx += ww + gap;
        }
      };
      const paras = (x, y, count) => {
        let cy = y;
        for (let p = 0; p < count; p++) {
          const lines = 3 + Math.floor(rand() * 6);
          for (let l = 0; l < lines; l++) {
            const indent = l === 0 ? 10 : 0, end = l === lines - 1;
            words(x + indent, cy, end ? cw * between(0.2, 0.85) : cw - indent, end);
            cy += LINE;
          }
          cy += 4;
        }
        return cy;
      };
      const rule = (x, y) => (items.push({ kind: 'bar', x, y: y + 2, w: cw, h: 0.75, ink: 0.8 }), y + 14);
      let story = Math.floor(rand() * HEADLINES.length);
      for (let c = 0; c < cols; c++) {
        const x = margin + c * (cw + GUTTER);
        if (c > 0) items.push({ kind: 'bar', x: x - GUTTER / 2, y: 126, w: 0.75, h: h - 126, ink: 0.7 });
        let y = 126 + between(0, 18);
        if (c > 0 && rand() < 0.45) {
          y = paras(x, y, 1 + Math.floor(rand() * 2));
          y = rule(x, y);
        }
        while (y < h - 12) {
          const title = HEADLINES[story++ % HEADLINES.length];
          const chars = Math.max(8, Math.floor(cw / (HEAD * 0.5)));
          for (const t of wrap(title, chars)) {
            y += HEAD_LEAD;
            items.push({ kind: 'text', x, y: y - 5, text: t, align: 'left', font: 'head', size: HEAD, maxWidth: cw });
          }
          y += 8;
          items.push({ kind: 'text', x, y, text: BYLINES[Math.floor(rand() * BYLINES.length)], align: 'left', font: 'mono', size: 7, maxWidth: cw });
          y += 12;
          if (cw > 120 && rand() < 0.4) {
            const ph = cw * between(0.55, 0.8);
            items.push({ kind: 'photo', x, y, w: cw, h: ph, seed: Math.floor(rand() * 1e9) });
            y += ph + 6;
            words(x, y, cw * between(0.5, 0.85), true);
            y += 12;
          }
          y = paras(x, y, 2 + Math.floor(rand() * 3));
          y = rule(x, y);
        }
      }
      return items.filter((i) => i.y < h);
    }
    // Halftone "photo": a soft blob over a darkening ground
    const photo = (seed) => {
      const r = rng(seed), cx = 0.25 + r() * 0.5, cy = 0.3 + r() * 0.4, size = 0.16 + r() * 0.18, ground = 0.45 + r() * 0.3;
      return (u, v) => {
        const d = Math.hypot((u - cx) * 1.4, v - cy) / size;
        const blob = d < 1 ? 0.75 - 0.35 * d * d : 0;
        const bg = v > ground ? 0.45 + 0.25 * (v - ground) : 0.12 + 0.18 * v;
        return Math.max(0, Math.min(1, Math.max(blob, bg)));
      };
    };
    function paint(ctx, it) {
      if (it.kind === 'bar') {
        ctx.globalAlpha = it.ink;
        ctx.fillRect(it.x, it.y, it.w, it.h);
      } else if (it.kind === 'text') {
        ctx.globalAlpha = it.font === 'head' ? 0.75 : 1;
        ctx.font = it.font === 'mono' ? `500 ${it.size}px "Roboto Mono", ui-monospace, monospace` : `500 ${it.size}px "Aeonik", "Inter", system-ui, sans-serif`;
        ctx.letterSpacing = it.font === 'mono' ? `${it.size * 0.15}px` : '-0.02em';
        ctx.textAlign = it.align;
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(it.text, it.x, it.y, it.maxWidth);
      } else if (it.kind === 'photo') {
        const f = photo(it.seed);
        ctx.globalAlpha = 1;
        ctx.beginPath();
        for (let y = 2; y < it.h; y += 4)
          for (let x = 2; x < it.w; x += 4) {
            const r = DOT * Math.sqrt(f(x / it.w, y / it.h));
            if (r < 0.25) continue;
            ctx.moveTo(it.x + x + r, it.y + y);
            ctx.arc(it.x + x, it.y + y, r, 0, Math.PI * 2);
          }
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    const today = (d = new Date()) => d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).toUpperCase();
    return function render(canvas, w, h) {
      const ctx = canvas.getContext('2d');
      if (!ctx || !w || !h) return;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#000';
      for (const it of layout(w, h, today())) paint(ctx, it);
    };
  })();

  KW.add('footer', () => {
    const footer = $('footer.l-footer');
    const canvas = footer && $('.l-footer__news', footer);
    if (canvas) {
      let drawn = false;
      const draw = () => {
        Paper(canvas, footer.clientWidth, footer.clientHeight);
        drawn = true;
      };
      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver(([e]) => {
          if (!e?.isIntersecting) return;
          io.disconnect();
          draw();
        }, { rootMargin: '200% 0px' });
        io.observe(footer);
      } else draw();
      new ResizeObserver(debounce(() => drawn && draw(), 200)).observe(footer);
      document.fonts?.ready.then(() => drawn && draw());
    }
    // Company > Contact opens the contact card too (core.js wires the "Contact us" button)
    const btn = footer && $('.l-footer__contact', footer);
    $$('.l-footer__cols a[href="#footer"]', footer || document).forEach((a) =>
      a.addEventListener('click', (e) => {
        e.preventDefault();
        btn?.click();
      })
    );
  });
})();
