// Shared helpers and site chrome for home.html (nav, menus, mobile sheet, reveals, contact card, numbers).
// Ported from the compiled React source of the teammate's site, same as js/page.js for the off-chain page.
// Section behaviour lives in the other files in js/home/, each registered with KW.add() and run by boot.js.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const flag = (el, name, on) => {
    if (!el) return;
    if (on) el.setAttribute(name, '');
    else el.removeAttribute(name);
  };
  const debounce = (fn, ms) => {
    let t = 0;
    return () => {
      clearTimeout(t);
      t = setTimeout(fn, ms);
    };
  };
  const inView = (el, cb, rootMargin = '0px') => {
    if (!el || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(([e]) => cb(!!e?.isIntersecting), { rootMargin }).observe(el);
  };


  /* ---------- Animated numbers (stand-in for NumberFlow) ---------- */
  // cubic-bezier(0.22, 1, 0.36, 1)
  const ease = (() => {
    const x1 = 0.22, y1 = 1, x2 = 0.36, y2 = 1;
    const bx = (t) => 3 * x1 * t * (1 - t) ** 2 + 3 * x2 * t * t * (1 - t) + t ** 3;
    const by = (t) => 3 * y1 * t * (1 - t) ** 2 + 3 * y2 * t * t * (1 - t) + t ** 3;
    return (x) => {
      let lo = 0, hi = 1;
      for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) / 2;
        if (bx(mid) < x) lo = mid;
        else hi = mid;
      }
      return by((lo + hi) / 2);
    };
  })();
  const fmts = {};
  const format = (v, dec = 0) =>
    (fmts[dec] ||= new Intl.NumberFormat('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })).format(v);
  // <span class="l-num" data-num data-dec data-pre data-suf>
  const paint = (el, v) => {
    const dec = Number(el.dataset.dec || 0);
    el.textContent = `${el.dataset.pre || ''}${format(dec ? v : Math.round(v), dec)}${el.dataset.suf || ''}`;
  };
  const setNum = (el, to, { duration = 1000, delay = 0 } = {}) => {
    if (!el) return;
    const from = Number(el.dataset.now ?? el.dataset.num ?? 0);
    el.dataset.now = to;
    cancelAnimationFrame(el._raf);
    clearTimeout(el._delay);
    if (reduced() || from === to) return paint(el, to);
    el._delay = setTimeout(() => {
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / duration);
        paint(el, from + (to - from) * ease(p));
        if (p < 1) el._raf = requestAnimationFrame(tick);
      };
      el._raf = requestAnimationFrame(tick);
    }, delay);
  };
  // Count a number up from 0 the first time it scrolls into view (CountUp)
  const countUp = (el, { delay = 0, duration = 1000, margin = '-15% 0px' } = {}) => {
    if (!el || reduced()) return;
    const to = Number(el.dataset.num);
    el.dataset.now = 0;
    paint(el, 0);
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      setNum(el, to, { duration, delay });
    }, { rootMargin: margin });
    io.observe(el);
  };

  /* ---------- Step timelines (play on first view, replay on demand) ---------- */
  // steps[0] is the resting (final) state. Playing walks 1..n-1 then lands back on 0.
  function timeline(steps, render, { root, onIdle } = {}) {
    let i = 0, playing = false, seen = false, visible = false, timer = 0;
    const idle = () => onIdle?.(visible && !playing && !reduced());
    const next = () => {
      timer = setTimeout(() => {
        i = (i + 1) % steps.length;
        render(i);
        if (i === 0) {
          playing = false;
          idle();
        } else next();
      }, i === 0 ? 180 : steps[i]);
    };
    const play = () => {
      if (playing || reduced()) return;
      playing = true;
      idle();
      next();
    };
    render(0);
    inView(root, (v) => {
      visible = v;
      if (v && !seen && !reduced()) {
        seen = true;
        play();
      }
      idle();
    });
    return { play, stop: () => clearTimeout(timer) };
  }

  /* ---------- Reveal (useReveal) ---------- */
  // order = position among revealing siblings, so cards in a row stagger by 70ms
  const revealOne = (el, order = 0) => {
    if (reduced() || !('IntersectionObserver' in window)) {
      el.dataset.revealed = 'done';
      return;
    }
    el.style.transitionDelay = `${(order % 4) * 70}ms`;
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      el.dataset.revealed = '';
      setTimeout(() => {
        el.style.transitionDelay = '';
        el.dataset.revealed = 'done';
      }, 1100);
    }, { rootMargin: '0px 0px -10% 0px' });
    io.observe(el);
  };
  // Sections can claim an element first (set data-reveal-manual) to reveal it their own way
  function reveal() {
    $$('[data-reveal]').forEach((el) => {
      if (el.dataset.revealed !== undefined || el.hasAttribute('data-reveal-manual')) return;
      const sibs = [...el.parentElement.children].filter((c) => c.hasAttribute('data-reveal'));
      revealOne(el, sibs.length > 1 ? sibs.indexOf(el) : 0);
    });
  }

  /* ---------- Nav: compact, hide on scroll, tone, progress ---------- */
  function nav() {
    const el = $('nav.l-nav');
    if (!el) return;
    const header = el.closest('header');
    let compact = false, state = { hidden: false, travel: 0 }, lastY = scrollY, raf = 0;
    const toned = new Set();
    const held = () => !!$('.l-menu.is-open', el) || el.contains(document.activeElement);
    const update = () => {
      raf = 0;
      const y = scrollY, dy = y - lastY;
      lastY = y;
      compact = compact ? y > 12 : y > 40;
      const past = y > (header ? header.offsetTop + header.offsetHeight : 0);
      const travel = dy === 0 || Math.sign(dy) === Math.sign(state.travel) ? state.travel + dy : dy;
      if (!compact || !past || held()) state = { hidden: false, travel };
      else if (travel >= 12) state = { hidden: true, travel };
      else if (travel <= -12) state = { hidden: false, travel };
      else state = { hidden: state.hidden, travel };
      const max = document.documentElement.scrollHeight - innerHeight;
      el.style.setProperty('--progress', (max > 0 ? Math.min(1, Math.max(0, y / max)) : 0).toFixed(4));
      const last = [...toned].at(-1);
      const tone = last?.dataset.navTone === 'dark' ? 'dark' : 'light';
      el.dataset.tone = tone;
      el.classList.toggle('is-compact', compact);
      el.classList.toggle('is-hidden', state.hidden);
      el.classList.toggle('dark', compact && tone !== 'light');
    };
    const queue = () => (raf ||= requestAnimationFrame(update));
    let io;
    const observeTones = () => {
      io?.disconnect();
      toned.clear();
      const bottom = Math.max(0, innerHeight - 36 - 1);
      io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) e.isIntersecting ? toned.add(e.target) : toned.delete(e.target);
          queue();
        },
        { rootMargin: `-36px 0px -${bottom}px 0px` }
      );
      $$('[data-nav-tone]').forEach((t) => io.observe(t));
    };
    observeTones();
    queue();
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', () => {
      debounce(observeTones, 150)();
      queue();
    });
    el.addEventListener('focusin', queue);
    setTimeout(() => (el.dataset.settled = ''), 150);

    // Width the nav shrinks to when compact
    const measure = () => {
      const c = el.cloneNode(true);
      c.classList.add('is-compact');
      c.removeAttribute('data-settled');
      c.dataset.measure = '';
      c.inert = true;
      document.body.append(c);
      const w = Math.ceil(c.getBoundingClientRect().width);
      c.remove();
      el.style.setProperty('--nav-compact-w', `${w}px`);
    };
    measure();
    document.fonts?.ready.then(measure);
    addEventListener('resize', debounce(measure, 150));
  }

  /* ---------- Nav mega-menus ---------- */
  function menus() {
    const list = $('.l-nav__menu');
    const pill = $('.l-nav__pill');
    const card = $('.l-nav__card');
    if (!list || !pill || !card) return;
    const navEl = list.closest('nav');
    const items = $$('li.l-menu[data-menu]', list);
    let open = null;

    const place = () => {
      const li = open && $(`[data-menu="${open}"]`, list);
      const btn = li && $('.l-menu__button', li);
      const panel = li && $('.l-menu__panel', li);
      if (!li || !btn || !panel) return;
      const r = list.getBoundingClientRect();
      const b = btn.getBoundingClientRect();
      pill.style.translate = `${b.left - r.left}px ${b.top - r.top}px`;
      pill.style.width = `${b.width}px`;
      pill.style.height = `${b.height}px`;
      const navBottom = (navEl ?? list).getBoundingClientRect().bottom;
      list.style.setProperty('--menu-left', `${-r.left}px`);
      list.style.setProperty('--menu-top', `${navBottom + 8 - r.top}px`);
      list.style.setProperty('--menu-head', `${navBottom + 8}px`);
      list.style.setProperty('--menu-vw', `${document.documentElement.clientWidth}px`);
      list.style.setProperty('--menu-bridge', `${navBottom + 8 - r.bottom}px`);
      list.style.setProperty('--menu-list-w', `${r.width}px`);
      card.style.height = `${panel.getBoundingClientRect().height}px`;
    };

    const set = (label) => {
      open = label;
      const at = items.findIndex((li) => li.dataset.menu === label);
      items.forEach((li, i) => {
        const on = i === at;
        li.classList.toggle('is-open', on);
        $('.l-menu__button', li)?.setAttribute('aria-expanded', String(on));
        if (at < 0 || on) delete li.dataset.side;
        else li.dataset.side = i < at ? 'before' : 'after';
      });
      if (!label) {
        delete pill.dataset.open;
        delete card.dataset.open;
        return;
      }
      const first = !('open' in card.dataset);
      if (first) pill.dataset.instant = card.dataset.instant = '';
      place();
      if (first) {
        delete pill.dataset.instant;
        delete card.dataset.instant;
      }
      pill.dataset.open = card.dataset.open = '';
    };

    items.forEach((li) => {
      let timer = 0;
      const btn = $('.l-menu__button', li);
      li.addEventListener('mouseenter', () => {
        clearTimeout(timer);
        set(li.dataset.menu);
      });
      li.addEventListener('mouseleave', (e) => {
        if (e.relatedTarget instanceof Node && li.contains(e.relatedTarget)) return;
        clearTimeout(timer);
        timer = setTimeout(() => open === li.dataset.menu && set(null), 120);
      });
      btn?.addEventListener('click', () => set(open === li.dataset.menu ? null : li.dataset.menu));
    });
    addEventListener('resize', () => open && place());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && open) {
        const btn = $(`[data-menu="${open}"] .l-menu__button`, list);
        set(null);
        btn?.focus();
      }
    });
    document.addEventListener('pointerdown', (e) => {
      if (open && !list.contains(e.target)) set(null);
    });
    // Links that open the contact card from inside a menu
    $$('.l-menu__panel a', list).forEach((a) => a.addEventListener('click', () => set(null)));
  }

  /* ---------- Mobile sheet ---------- */
  function sheet() {
    const toggle = $('.l-mtoggle');
    const panel = $('#site-nav-sheet');
    const scrim = $('.l-nav-scrim');
    const navEl = $('nav.l-nav');
    if (!toggle || !panel) return;
    let open = false, prevOverflow = '';
    const set = (on) => {
      open = on;
      toggle.setAttribute('aria-expanded', String(on));
      toggle.setAttribute('aria-label', on ? 'Close menu' : 'Menu');
      navEl?.classList.toggle('is-sheet-open', on);
      flag(panel, 'data-open', on);
      panel.inert = !on;
      flag(scrim, 'data-open', on);
      if (on) {
        prevOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = 'hidden';
      } else document.documentElement.style.overflow = prevOverflow;
    };
    toggle.addEventListener('click', () => set(!open));
    scrim?.addEventListener('click', () => set(false));
    $$('a', panel).forEach((a) => a.addEventListener('click', () => set(false)));
    document.addEventListener('keydown', (e) => e.key === 'Escape' && open && set(false));
    const wide = matchMedia('(min-width: 1101px)');
    wide.addEventListener('change', () => wide.matches && open && set(false));
  }

  /* ---------- Dot field that lights up under the pointer (hoverDots) ---------- */
  function hoverDots(host, canvas, look) {
    if (reduced()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const R = 8, BASE = 0.5, POOL = 150, HOLD = 120, FADE = 1300, SPEED = 300, LIFE = 1500, BAND = 30,
      STEP = 70, GAIN = 0.9, BENDS = [0.4, 0.35, 0.25], MAXLINES = 20, LW = 0.5, TRACE = 230, DWELL = 700,
      LINEFADE = 1400, DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    let w = 0, h = 0, cols = 0, rows = 0, ox = 0, oy = 0;
    let lvl = new Float32Array(), at = new Float64Array(), cur = new Float32Array(), ph = new Float32Array(),
      sp = new Float32Array(), waves = [], lines = [], hold = HOLD, fade = FADE, running = false, last = null, travel = 0;
    const level = (i, t) => {
      const p = (t - at[i] - hold) / fade;
      return p <= 0 ? lvl[i] : p >= 1 ? 0 : lvl[i] * (1 - p) * (1 - p);
    };
    new ResizeObserver(() => {
      w = host.clientWidth;
      h = host.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.floor(w / R) + 1;
      rows = Math.floor(h / R) + 1;
      ox = (w - (cols - 1) * R) / 2;
      oy = (h - (rows - 1) * R) / 2;
      const n = cols * rows;
      lvl = new Float32Array(n);
      at = new Float64Array(n);
      cur = new Float32Array(n);
      ph = new Float32Array(n);
      sp = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        ph[i] = Math.random() * Math.PI * 2;
        sp[i] = 0.004 + Math.random() * 0.009;
      }
      waves = [];
      lines = [];
    }).observe(host);
    const cell = (x, y) => {
      const c = Math.round((x - ox) / R), r = Math.round((y - oy) / R);
      return c < 0 || r < 0 || c >= cols || r >= rows ? -1 : r * cols + c;
    };
    const spawnLine = (x, y, t) => {
      if (!look().lines || lines.length >= MAXLINES) return;
      const start = cell(x, y);
      if (start < 0) return;
      const roll = Math.random(), len = 4 + Math.floor(Math.random() * 5);
      const bends = Math.min(roll < BENDS[0] ? 0 : roll < BENDS[0] + BENDS[1] ? 1 : 2, Math.trunc(len / 2 - 1));
      const segs = Array.from({ length: bends + 1 }, () => 2);
      for (let k = len - 2 * segs.length; k > 0; k--) segs[Math.floor(Math.random() * segs.length)]++;
      let dir = Math.floor(Math.random() * 4), c = start % cols, r = Math.floor(start / cols);
      const pts = [[c, r]];
      for (const [k, s] of segs.entries()) {
        if (k) dir = (dir + (Math.random() < 0.5 ? 1 : 3)) % 4;
        c += DIRS[dir][0] * s;
        r += DIRS[dir][1] * s;
        if (c < 0 || r < 0 || c >= cols || r >= rows) return;
        pts.push([c, r]);
      }
      const px = len * R, trace = (px / TRACE) * 1e3;
      lines.push({ a: start, pts, len: px, t, trace, life: trace + DWELL + LINEFADE });
    };
    const each = (x, y, rad, fn) => {
      const c0 = Math.max(0, Math.ceil((x - rad - ox) / R)), c1 = Math.min(cols - 1, Math.floor((x + rad - ox) / R));
      const r0 = Math.max(0, Math.ceil((y - rad - oy) / R)), r1 = Math.min(rows - 1, Math.floor((y + rad - oy) / R));
      const span = c1 - c0 + 1;
      if (span <= 0) return;
      for (let k = 0; k < (r1 - r0 + 1) * span; k++) {
        const r = r0 + Math.floor(k / span), c = c0 + (k % span);
        const d = Math.hypot(ox + c * R - x, oy + r * R - y);
        if (d < rad) fn(r * cols + c, d);
      }
    };
    const timing = () => {
      const l = look();
      hold = l.hold ?? HOLD;
      fade = l.fade ?? FADE;
    };
    const stamp = (x, y, t) => {
      if (Math.random() < 0.11) {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * POOL * 0.75;
        spawnLine(x + Math.cos(a) * d, y + Math.sin(a) * d, t);
      }
      each(x, y, POOL, (i, d) => {
        const k = 1 - d / POOL, v = k * k * (3 - 2 * k) * 0.8;
        if (v >= level(i, t)) {
          lvl[i] = v;
          at[i] = t;
        }
      });
    };
    const drawLines = (t, color, alpha) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = LW;
      for (const ln of lines) {
        const age = t - ln.t, p = Math.min(1, age / ln.trace), drawn = 1 - (1 - p) ** 2.2;
        const out = Math.max(0, (age - ln.trace - DWELL) / LINEFADE);
        const glow = Math.max(0.5, Math.min(1, cur[ln.a] * 1.4));
        const a = (1 - out) * (1 - out) * glow * alpha * 1.5;
        if (a < 0.01) continue;
        let left = drawn * ln.len, x = ox + ln.pts[0][0] * R, y = oy + ln.pts[0][1] * R;
        ctx.globalAlpha = Math.min(1, a);
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (const [c, r] of ln.pts.slice(1)) {
          if (left <= 0) break;
          const tx = ox + c * R, ty = oy + r * R, seg = Math.abs(tx - x) + Math.abs(ty - y), k = Math.min(1, left / seg);
          x += (tx - x) * k;
          y += (ty - y) * k;
          left -= seg;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
        if (p < 1) {
          ctx.beginPath();
          ctx.arc(x, y, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    const frame = (t) => {
      timing();
      ctx.clearRect(0, 0, w, h);
      let alive = false;
      for (let i = 0; i < cur.length; i++) {
        cur[i] = level(i, t);
        if (cur[i] > 0.01) alive = true;
      }
      waves = waves.filter((wv) => t - wv.t < LIFE);
      for (const wv of waves) {
        const p = (t - wv.t) / LIFE, rad = ((t - wv.t) / 1e3) * SPEED, k = (1 - p) * (1 - p);
        if (Math.random() < 0.04 * k) {
          const a = Math.random() * Math.PI * 2;
          spawnLine(wv.x + Math.cos(a) * rad, wv.y + Math.sin(a) * rad, t);
        }
        each(wv.x, wv.y, rad + 60, (i, d) => {
          const n = (d - rad) / BAND, v = k * Math.exp(-n * n);
          if (v > cur[i]) cur[i] = v;
        });
        alive = true;
      }
      const { color, alpha } = look();
      ctx.fillStyle = color;
      lines = lines.filter((ln) => t - ln.t < ln.life);
      if (lines.length) {
        alive = true;
        drawLines(t, color, alpha);
      }
      for (let i = 0; i < cur.length; i++) {
        let v = cur[i];
        if (v < 0.02) continue;
        const tw = 0.5 + 0.5 * Math.sin(t * sp[i] + ph[i]);
        v *= 0.35 + 0.65 * tw * tw;
        ctx.globalAlpha = Math.min(1, v * GAIN * 1.25) * alpha;
        ctx.beginPath();
        ctx.arc(ox + (i % cols) * R, oy + Math.floor(i / cols) * R, BASE + 0.9 * v, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      return alive;
    };
    const loop = () => {
      if (frame(performance.now())) requestAnimationFrame(loop);
      else running = false;
    };
    host.addEventListener('pointermove', (e) => {
      timing();
      const b = host.getBoundingClientRect(), p = { x: e.clientX - b.left, y: e.clientY - b.top }, t = performance.now();
      if (last) {
        const d = Math.hypot(p.x - last.x, p.y - last.y), n = Math.ceil(d / (POOL / 2));
        for (let k = 1; k < n; k++) stamp(last.x + ((p.x - last.x) * k) / n, last.y + ((p.y - last.y) * k) / n, t);
        travel += d;
      } else travel = STEP;
      stamp(p.x, p.y, t);
      if (travel >= STEP) {
        travel = 0;
        waves.push({ x: p.x, y: p.y, t });
        if (waves.length > 14) waves.shift();
      }
      last = p;
      if (!running) {
        running = true;
        requestAnimationFrame(loop);
      }
    });
    host.addEventListener('pointerleave', () => (last = null));
  }

  /* ---------- Contact card ---------- */
  function contact() {
    const dialog = $('dialog.l-contact');
    if (!dialog) return;
    const K = 'https://kamino.com';
    const ROUTES = {
      institution: { label: 'Institution or enterprise', hint: 'Funds, banks, treasuries and fintechs', team: 'Business development', company: true, ask: 'What are you looking to do?', needs: ['Allocate capital', 'Launch a credit market', 'Offer Kamino to our clients', 'Explore a partnership'] },
      build: { label: 'Building on Kamino', hint: 'Integrations, APIs and SDKs', team: 'Integrations', company: true, ask: 'What do you need help with?', needs: ['Custom integration', 'Help with an existing integration', 'API, SDK or CLI question'] },
      issuer: { label: 'Issuer or curator', hint: 'Bring an asset onchain or run a vault', team: 'Partnerships', company: true, ask: 'What are you bringing to Kamino?', needs: ['Onboard an asset', 'Curate a vault', 'Oracle pricing with Scope', 'Risk review'] },
      user: { label: 'Using Kamino', hint: 'Help with my account, a position or a swap', ask: 'Support can help with that.', note: 'Kamino will never ask for your seed phrase or private keys.', links: [['Read the docs', 'How each product works', `${K}/docs`], ['Join the community', 'Ask other Kamino users on Telegram', 'https://t.me/+DVzNEEQqiSRjODg0']] },
      press: { label: 'Press or ecosystem', hint: 'Media, events, research and community', team: 'Communications', ask: 'What’s this about?', needs: ['Press or media', 'Events or speaking', 'Research or data', 'Community or ecosystem'] },
      security: { label: 'Security report', hint: 'I’ve found a vulnerability', ask: 'Thanks for looking out.', note: 'Please keep the details private until it’s fixed.', links: [['Report a vulnerability', 'Our responsible disclosure process', `${K}/docs/security/bug-bounty`]] },
      other: { label: 'Something else', hint: 'Not sure where I fit', team: 'The team' },
    };
    const INPUT = 'h-8 w-full min-w-0 rounded-xl border-0 bg-background px-3 py-1 text-base shadow-[inset_0_0_0_0.5px_var(--input),var(--shadow-xs)] transition-colors md:text-sm outline-none placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_0.5px_var(--ring),0_0_0_2px_color-mix(in_srgb,var(--ring)_50%,transparent)] disabled:pointer-events-none disabled:opacity-50 aria-invalid:shadow-[inset_0_0_0_0.5px_var(--destructive)] aria-invalid:focus-visible:shadow-[inset_0_0_0_0.5px_var(--destructive),0_0_0_3px_color-mix(in_srgb,var(--destructive)_20%,transparent)] dark:bg-input-30 dark:aria-invalid:focus-visible:shadow-[inset_0_0_0_0.5px_var(--destructive),0_0_0_3px_color-mix(in_srgb,var(--destructive)_40%,transparent)]';
    const TEXTAREA = 'flex field-sizing-content min-h-16 w-full resize-none rounded-xl border border-input bg-background px-2.5 py-2 text-base transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring/50 focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive/50 aria-invalid:focus-visible:ring-3 aria-invalid:focus-visible:ring-destructive/20 md:text-sm dark:bg-input-30';
    const navBtn = $('nav.l-nav [data-slot="button"]');
    const BUTTON = (navBtn?.className || '')
      .split(' ')
      .filter((c) => !/^(h-8|gap-1|px-3|border-\[0\.5px\]|border-input|bg-background|text-primary|state-layer|hover:|active:text|disabled:text|aria-disabled:text|aria-expanded:|dark:bg-input-30)/.test(c))
      .concat('border-button-primary-border bg-primary text-primary-foreground shadow-xs hover:bg-button-primary-hover h-9 gap-1.5 px-4'.split(' '))
      .join(' ');

    const q = $('.l-contact__q', dialog);
    const body = $('.l-contact__body', dialog);
    const route = $('.l-contact__route', dialog);
    const count = $('[data-cc-step]', dialog);
    const back = $('[data-cc-back]', dialog);
    const close = $$('.l-contact__control', dialog).find((b) => !b.hasAttribute('data-cc-back'));
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const team = (r, need) => [ROUTES[r].team || 'Support', need].filter(Boolean).join(' · ');
    let st = { step: 'who', route: null, need: null };
    let fields = {};

    const forRoute = (r, need = null) => ({ step: ROUTES[r].links ? 'direct' : ROUTES[r].needs ? 'need' : 'details', route: r, need });
    const prev = (s) => {
      if (s.step === 'need' || s.step === 'direct') return { step: 'who', route: s.route, need: s.need };
      if (s.step === 'details') {
        const r = ROUTES[s.route];
        return r.needs ? { ...s, step: 'need' } : r.links ? { ...s, step: 'direct' } : { ...s, step: 'who' };
      }
      return null;
    };
    const copy = (s) => {
      if (s.step === 'who') return { count: 'Step 1 of 3', routing: '', question: 'What brings you to Kamino?' };
      const r = ROUTES[s.route];
      if (s.step === 'need') return { count: 'Step 2 of 3', routing: r.label, question: r.ask ?? '' };
      if (s.step === 'direct') return { count: 'Step 2 of 2', routing: r.label, question: r.ask ?? '' };
      if (s.step === 'details') {
        const n = r.needs ? 3 : 2;
        return { count: `Step ${n} of ${n}`, routing: team(s.route, s.need), question: 'Where should we reply?' };
      }
      return { count: 'Received', routing: team(s.route, s.need), question: `Thanks, ${s.reply.first}.` };
    };
    const rowText = (label, hint) =>
      `<span class="l-contact__row-text"><span class="l-contact__label">${esc(label)}</span>${hint ? `<span class="l-contact__hint">${esc(hint)}</span>` : ''}</span>`;
    const rows = (list, picked) =>
      `<ul class="l-contact__rows">${list
        .map((r, i) => `<li><button class="l-contact__row${picked === r.id ? ' is-punched' : ''}" type="button" data-i="${i}"><i class="l-contact__hole"></i>${rowText(r.label, r.hint)}</button></li>`)
        .join('')}</ul>`;

    const go = (next, dir = 'forward') => {
      const apply = () => {
        st = next;
        render();
      };
      if (!('startViewTransition' in document) || reduced()) return apply();
      document.documentElement.dataset.contactStep = dir;
      document.startViewTransition(apply).finished.finally(() => delete document.documentElement.dataset.contactStep);
    };
    // Punch the hole on the picked row, then move on (matches the React delay)
    const punch = (btn, next) => {
      $$('.l-contact__row', body).forEach((b) => (b.disabled = true));
      btn.classList.add('is-punched');
      setTimeout(() => go(next), 320);
    };

    const render = () => {
      const c = copy(st);
      q.textContent = c.question;
      route.textContent = c.routing;
      count.textContent = c.count;
      back.hidden = !prev(st);
      let list = null;
      if (st.step === 'who') {
        list = Object.keys(ROUTES).map((id) => ({ id, label: ROUTES[id].label, hint: ROUTES[id].hint, next: forRoute(id) }));
        body.innerHTML = rows(list, st.route);
      } else if (st.step === 'need') {
        list = [...ROUTES[st.route].needs, 'Something else'].map((n) => ({ id: n, label: n, next: { step: 'details', route: st.route, need: n } }));
        body.innerHTML = rows(list, st.need);
      } else if (st.step === 'direct') {
        const r = ROUTES[st.route];
        body.innerHTML = `<ul class="l-contact__rows">${r.links
          .map(([l, h, href]) => `<li><a class="l-contact__row l-contact__row--link" href="${href}" target="_blank" rel="noopener">${rowText(l, h)}<span class="l-contact__go">↗</span></a></li>`)
          .join('')}${st.route === 'user' ? `<li><button class="l-contact__row l-contact__row--link" type="button" data-person>${rowText('Still need a person?', 'Send the team a message')}<span class="l-contact__go">→</span></button></li>` : ''}</ul><p class="l-mono l-contact__note">${esc(r.note)}</p>`;
        $('[data-person]', body)?.addEventListener('click', () => go({ ...st, step: 'details' }));
      } else if (st.step === 'details') {
        const company = ROUTES[st.route].company;
        body.innerHTML = `<form class="l-contact__form" novalidate>
          <label class="l-contact__field"><span class="l-mono">Name</span><input data-slot="input" class="${INPUT}" type="text" name="name" autocomplete="name"></label>
          <label class="l-contact__field"><span class="l-mono">${company ? 'Work email' : 'Email'}</span><input data-slot="input" class="${INPUT}" type="email" name="email" autocomplete="email"></label>
          ${company ? `<label class="l-contact__field"><span class="l-mono">Company</span><input data-slot="input" class="${INPUT}" type="text" name="company" autocomplete="organization"></label>` : ''}
          <label class="l-contact__field"><span class="l-mono">Anything we should know?</span><textarea data-slot="textarea" class="${TEXTAREA}" name="message" rows="3"></textarea></label>
          <div class="l-contact__foot"><button data-slot="button" class="${BUTTON}" type="submit">Send</button><p class="l-contact__status" role="status"></p></div>
        </form>`;
        const form = $('form', body);
        $$('input, textarea', form).forEach((f) => {
          f.value = fields[f.name] ?? '';
          f.addEventListener('input', () => {
            fields[f.name] = f.value;
            f.removeAttribute('aria-invalid');
            $('.l-contact__status', form).textContent = '';
          });
        });
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const name = (fields.name || '').trim();
          const email = (fields.email || '').trim();
          const okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
          flag(form.name, 'aria-invalid', !name);
          flag(form.email, 'aria-invalid', !okEmail);
          if (!name || !okEmail) {
            $('.l-contact__status', form).textContent = !name ? 'Add your name.' : 'Enter a valid email address.';
            (!name ? form.name : form.email).focus();
            return;
          }
          // Experiments copy: nothing is sent anywhere
          const send = $('[type="submit"]', form);
          send.disabled = true;
          send.textContent = 'Sending…';
          setTimeout(() => go({ ...st, step: 'done', reply: { first: name.split(/\s+/)[0], email } }), 700);
        });
      } else if (st.step === 'done') {
        body.innerHTML = `<div class="l-contact__done"><p class="l-contact__label">We’ll reply to ${esc(st.reply.email)}.</p><button data-slot="button" class="${BUTTON}" type="button" data-done>Close</button></div>`;
        $('[data-done]', body).addEventListener('click', dismiss);
      }
      if (list) $$('.l-contact__row', body).forEach((b) => b.addEventListener('click', () => punch(b, list[b.dataset.i].next)));
      (st.step === 'done' ? $('[data-done]', body) : q)?.focus({ preventScroll: true });
    };

    let closing = 0;
    const open = () => {
      clearTimeout(closing);
      dialog.classList.remove('is-closing');
      st = { step: 'who', route: null, need: null };
      fields = {};
      q.tabIndex = -1;
      render();
      if (!dialog.open) dialog.showModal();
      document.documentElement.classList.add('has-contact');
    };
    const dismiss = () => {
      if (!dialog.open) return;
      if (reduced()) return dialog.close();
      dialog.classList.add('is-closing');
      closing = setTimeout(() => dialog.close(), 320);
    };
    dialog.addEventListener('close', () => {
      dialog.classList.remove('is-closing');
      document.documentElement.classList.remove('has-contact');
    });
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      dismiss();
    });
    dialog.addEventListener('click', (e) => e.target === dialog && dismiss());
    close?.addEventListener('click', dismiss);
    back?.addEventListener('click', () => {
      const p = prev(st);
      if (p) go(p, 'back');
    });

    // Everything labelled "Build with us", plus the footer link
    $$('button, a').forEach((b) => {
      const label = b.textContent.trim();
      if (b.matches('.l-footer__contact') || /^Build with us/.test(label)) {
        b.addEventListener('click', (e) => {
          e.preventDefault();
          open();
        });
      }
    });
  }



  /* ---------- Registry ---------- */
  const sections = [];
  window.KW = {
    $, $$, reduced, flag, debounce, inView, ease, format, paint, setNum, countUp, timeline, revealOne, hoverDots,
    add: (name, fn) => sections.push([name, fn]),
    boot() {
      for (const [name, fn] of [['nav', nav], ['menus', menus], ['sheet', sheet], ['contact', contact], ...sections, ['reveal', reveal]]) {
        try {
          fn();
        } catch (err) {
          console.error(`[home] ${name} failed`, err);
        }
      }
    },
  };
})();
