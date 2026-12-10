// solutions: Credit solutions, Yield solutions and Kamino ONE (registered with KW.add, run by boot.js).
// Ported from routes-CJztA2uZ.js: the solution list (Ma + Ta), its plates (ur/La), the per-scene beat
// machine (gr), the scenes (ro/fo/$a credit, es/ms/ss yield), and the Kamino ONE section (pi/di/fi/ci/Rr),
// plus ListPanel-BhVEo3zM.js for the ONE step list. NumberFlow is replaced by KW.setNum tweens.
(() => {
  const { $, $$, reduced, flag, inView, setNum, paint } = KW;

  /* ---------- Shared story timing (routes: $n, er, tr, ir) ---------- */
  // Lines measured from the top of the viewport, as a fraction of its height
  const ZONE = { develop: 0.78, takeOver: 0.5, release: 0.56, firstSight: 0.85 };
  const zone = (k) => `10000% 0px ${Math.round((k - 1) * 100)}% 0px`;
  const SCROLL_HOLD = 1200; // a clicked item keeps the lead this long unless the user scrolls (tr)
  const PLAY_AFTER = 600; // a plate starts its story 600ms after it develops (ir)
  const RELEASE_ON = ['scrollend', 'wheel', 'touchstart', 'keydown'];
  const playDelay = (at) => Math.max(0, (at ?? 0) + PLAY_AFTER - performance.now());
  // data-in: "now" = already on screen at load (no entrance), "" = develop with the CSS entrance
  const setIn = (el, now) => (el.dataset.in = now ? 'now' : '');
  const hasIn = (el) => el.dataset.in !== undefined;
  const on = (el, name, v) => el && (v ? el.setAttribute(name, 'true') : el.removeAttribute(name));

  // NumberFlow stand-ins: tween, or jump with no animation (NumberFlow animated={false})
  const num = (el, v, duration, delay = 0) => el && setNum(el, v, { duration, delay });
  const snap = (el, v) => {
    if (!el) return;
    cancelAnimationFrame(el._raf);
    clearTimeout(el._delay);
    el.dataset.now = v;
    paint(el, v);
  };

  /* ---------- Beat machine for one scene (gr) ---------- */
  // story: "done" (show the end state), "rest" (hold beat 0), "play" (walk the beats).
  // holds[k] is how long beat k shows before beat k+1; the end state is beat holds.length.
  // It only advances while the plate is on screen. Hovering a finished plate replays it.
  function beats(holds, render) {
    const n = holds.length;
    let story = 'done', live = false, step = 0, again = false, timer = 0, shown = '';
    const beat = () => (reduced() || (story === 'done' && !again) ? n : story === 'rest' && !again ? 0 : step);
    const update = () => {
      const b = beat(), telling = story !== 'rest', key = `${b}|${telling}`;
      if (key !== shown) {
        shown = key;
        render(b, telling);
      }
      clearTimeout(timer);
      if ((story === 'play' || again) && live && step < n) {
        timer = setTimeout(() => {
          step++;
          update();
        }, holds[step]);
      }
    };
    update();
    return {
      get story() {
        return story;
      },
      setStory(s) {
        if (s === story) return;
        story = s;
        update();
      },
      setLive(v) {
        if (v === live) return;
        live = v;
        update();
      },
      replay() {
        if (reduced() || story === 'rest' || beat() < n) return;
        again = true;
        step = 0;
        update();
      },
      // A fresh mount (React remounts the ONE plate per step)
      reset(s) {
        story = s;
        step = 0;
        again = false;
        shown = '';
        update();
      },
    };
  }

  /* ---------- Plate hover replay (ur) ---------- */
  const HOVER_REPLAY = 150;
  function hoverReplay(plate, replay) {
    let hovered = false, timer = 0;
    plate.addEventListener('pointermove', (e) => {
      if (hovered || e.pointerType !== 'mouse' || !(e.movementX || e.movementY)) return;
      hovered = true;
      timer = setTimeout(replay, HOVER_REPLAY);
    });
    plate.addEventListener('pointerleave', () => {
      hovered = false;
      clearTimeout(timer);
    });
  }

  /* ---------- Credit scenes ---------- */
  // NumberFlow timing used by the credit scenes (Ya): 1000ms to a value, 300ms back to zero
  const creditMs = (v) => (v ? 1000 : 300);

  // Embedded Credit (ro / Va): lock three holdings one by one, the borrow limit grows, press Borrow, loan lands
  const EC_HOLDS = [500, 650, 650, 900, 450];
  const EC_BORROW = [90e3, 45e3, 50e3];
  function sceneEmbeddedCredit(root) {
    const locks = $$('.l-solcredit-ec__row .l-sollock', root);
    const available = $('.l-solcredit-ec__available', root);
    const press = $('.l-solcredit-ec__press', root);
    const chip = $('.l-solcredit-ec__chip', root);
    return (beat) => {
      const locked = Math.min(Math.max(beat, 0), EC_BORROW.length);
      const sum = EC_BORROW.slice(0, locked).reduce((a, b) => a + b, 0);
      locks.forEach((l, i) => flag(l, 'data-closed', i < locked));
      num(available, sum, creditMs(sum));
      on(press, 'data-pressed', beat === EC_BORROW.length + 1);
      on(chip, 'data-landed', beat >= EC_BORROW.length + 2);
    };
  }

  // Off-Chain Collateral (fo / Wa): lock in custody, proof of reserve, attested, then the loan and LTV fill in
  const OC_HOLDS = [450, 650, 500, 1000];
  const OC = { loan: 9e6, ltv: 60 };
  const OC_BAR = ['[&_[data-slot=progress-indicator]]:duration-1000', '[&_[data-slot=progress-indicator]]:ease-[cubic-bezier(0.22,1,0.36,1)]'];
  function sceneOffChain(root) {
    const lock = $('.l-solcredit-oc__custody .l-sollock', root);
    const proof = $('.l-solcredit-oc__proof', root);
    const checks = $$('.l-solcredit-oc__check', root);
    const loan = $('.l-solcredit-oc__loan .l-solcredit-oc__figure', root);
    const ltv = $('.l-solcredit-oc__ltv .l-num', root);
    const bar = $('.l-solcredit-oc__ltv [data-slot="progress"]', root);
    const fill = bar && $('[data-slot="progress-indicator"]', bar);
    return (beat) => {
      const funded = beat >= 4, v = funded ? OC.ltv : 0;
      flag(lock, 'data-closed', beat >= 1);
      on(proof, 'data-on', beat >= 2);
      on(proof, 'data-pop', beat === 2);
      checks.forEach((c) => on(c, 'data-on', beat >= 3));
      num(loan, funded ? OC.loan : 0, creditMs(funded));
      num(ltv, v, creditMs(v));
      if (bar) {
        OC_BAR.forEach((c) => bar.classList.toggle(c, !!v));
        bar.setAttribute('aria-valuenow', v);
        bar.setAttribute('aria-valuetext', `${v}%`);
      }
      if (fill) fill.style.width = `${v}%`;
    };
  }

  // Institutional Credit Desk ($a / qa): three mandate terms fill, the market matches, a manager is assigned
  const DESK_HOLDS = [400, 350, 350, 700, 600];
  function sceneDesk(root) {
    const facts = $$('.l-solcredit-desk__facts > div', root);
    const market = $('.l-solcredit-desk__market', root);
    const chip = $('.l-solcredit-desk__chip', root);
    return (beat) => {
      const terms = Math.min(Math.max(beat, 0), 3);
      facts.forEach((f, i) => on(f, 'data-on', i < terms));
      on(market, 'data-on', beat >= 4);
      on(chip, 'data-landed', beat >= 5);
    };
  }

  /* ---------- Yield scenes ---------- */
  // NumberFlow timings (Wo, Go, Xo, as)
  const SETTLE = 700, QUICK = 250, GROW = 1800, AUM_MS = 400, AUM_DELAY = 150;

  // Embedded Yield (es / Bo): the 30-day chart draws while the balance and earnings tick up, then today's interest lands
  const EY_HOLDS = [300, 2000, 500];
  const EY_START = 15e3;
  function sceneEmbeddedYield(root) {
    const worth = $('.l-solyield__worth', root);
    const earned = $('.l-solyield__earned .l-num', root);
    const end = { worth: Number(worth?.dataset.num), earned: Number(earned?.dataset.num) };
    return (beat) => {
      const drawn = beat >= 1, ms = drawn ? GROW : QUICK;
      root.dataset.sceneBeat = beat;
      on(root, 'data-drawn', drawn);
      on(root, 'data-chip', beat >= 2);
      num(worth, drawn ? end.worth : EY_START, ms);
      num(earned, drawn ? end.earned : 0, ms);
    };
  }

  // Kamino Omni (ms / Ho): an even split rebalances to the target weights, the token chip lands, NAV ticks up
  const OMNI_HOLDS = [300, 900, 700, 800];
  const OMNI_WEIGHTS = [0.35, 0.3, 0.2, 0.15];
  const OMNI_MAX = 0.4; // jo: the weight that fills a bar
  const OMNI_NAV = 1.1284;
  function sceneOmni(root) {
    const bars = $$('.l-solyield__weight', root);
    const shares = $$('.l-solyield__share', root);
    const price = $('.l-solyield__chip .l-solyield__price', root);
    return (beat) => {
      const balanced = beat >= 1, nav = beat >= 3 ? OMNI_NAV : 1;
      const weights = balanced ? OMNI_WEIGHTS : OMNI_WEIGHTS.map(() => 1 / OMNI_WEIGHTS.length);
      root.dataset.sceneBeat = beat;
      on(root, 'data-balanced', balanced);
      on(root, 'data-chip', beat >= 2);
      bars.forEach((b, i) => b.style.setProperty('--w', weights[i] / OMNI_MAX));
      shares.forEach((s, i) => num(s, weights[i] * 100, balanced ? SETTLE : QUICK));
      num(price, nav, nav > 1 ? SETTLE : QUICK);
    };
  }

  // Institutional Yield (ss / Uo): the vault chip lands, three deposits arrive and grow AUM, the share price rises
  const IY_HOLDS = [400, 450, 450, 450, 700];
  const IY_AUM = 24e8, IY_DEPOSITS = [4e6, 1e7, 6e6], IY_PRICE = 1.042;
  function sceneFund(root) {
    const figure = $('.l-solyield__figure', root);
    const rows = $$('.l-solyield__row', root);
    const price = $('.l-solyield__chip .l-num', root);
    return (beat) => {
      const deposits = Math.min(Math.max(beat - 1, 0), IY_DEPOSITS.length);
      const credited = beat >= IY_DEPOSITS.length + 2;
      const aum = IY_AUM + IY_DEPOSITS.slice(0, deposits).reduce((a, b) => a + b, 0);
      root.dataset.sceneBeat = beat;
      on(root, 'data-chip', beat >= 1);
      on(root, 'data-credited', credited);
      rows.forEach((r, i) => on(r, 'data-in', i < deposits));
      // compact currency: the span shows billions with two decimals
      if (deposits > 0) num(figure, aum / 1e9, AUM_MS, AUM_DELAY);
      else num(figure, aum / 1e9, QUICK);
      num(price, credited ? IY_PRICE : 1, credited ? SETTLE : QUICK);
    };
  }

  const SCENES = [
    ['.l-solcredit-ec', sceneEmbeddedCredit, EC_HOLDS],
    ['.l-solcredit-oc', sceneOffChain, OC_HOLDS],
    ['.l-solcredit-desk', sceneDesk, DESK_HOLDS],
    ['.l-solyield--embedded', sceneEmbeddedYield, EY_HOLDS],
    ['.l-solyield--omni', sceneOmni, OMNI_HOLDS],
    ['.l-solyield--fund', sceneFund, IY_HOLDS],
  ];

  // Shared with experiments (credit-stack.js): the beat machine for any plate, live while on screen,
  // replaying on hover. Starts resting on beat 0; call setStory('play') to tell its story.
  KW.solScene = (plate) => {
    const found = SCENES.find(([sel]) => $(sel, plate));
    if (!found) return null;
    const m = beats(found[2], found[1]($(found[0], plate)));
    m.setStory(reduced() ? 'done' : 'rest');
    inView(plate, (v) => m.setLive(v));
    hoverReplay(plate, () => m.replay());
    return m;
  };

  /* ---------- Solution list with plates (Ma + Ta) ---------- */
  // Wide (>= 900px): the list is sticky and the plates scroll past it; the plate past the middle of the
  // screen leads, and its story plays once. The progress line is a CSS scroll-driven animation.
  // Narrow: tabs pick one plate at a time; the picked plate plays 600ms after it is picked.
  function solutions(section) {
    const root = $('.l-hublist.l-sol', section);
    if (!root) return;
    const list = $('.l-sol__list', root);
    const box = $('.l-sol__plates', root);
    const plates = $$(':scope > .l-solplate', box);
    const items = $$('.l-hublist__item', root);
    const buttons = items.map((li) => $('.l-hublist__button', li));
    const tablist = $('.l-hublist__tabs', root);
    const tabs = $$('[role="tab"]', tablist);
    const current = $('.l-hublist__current', root);
    const bodies = current ? $$(':scope > .l-hublist__body', current) : [];
    const n = plates.length;
    const mq = matchMedia('(min-width: 900px)');
    let wide = mq.matches, active = 0, held = null, playTimer = 0, settleTimer = 0;
    const entered = []; // when each plate developed (m)
    let past = []; // which plates are past the take-over line (f)

    // Reveal the list and the tabs as useReveal(1) does
    [list, tablist].forEach((el) => {
      if (!el) return;
      el.setAttribute('data-reveal-manual', '');
      KW.revealOne(el, 1);
    });

    const machines = plates.map((plate) => {
      const found = SCENES.find(([sel]) => $(sel, plate));
      const m = beats(found ? found[2] : [], found ? found[1]($(found[0], plate)) : () => {});
      inView(plate, (v) => m.setLive(v));
      hoverReplay(plate, () => m.replay());
      return m;
    });
    const setStories = (fn) => machines.forEach((m, i) => m.setStory(fn(m.story, i)));
    // Play a resting plate 600ms after it developed (b)
    const schedulePlay = (i) => {
      clearTimeout(playTimer);
      playTimer = setTimeout(() => machines[i].story === 'rest' && machines[i].setStory('play'), playDelay(entered[i]));
    };

    const render = () => {
      items.forEach((li, i) => {
        const sel = i === active;
        flag(li, 'data-selected', sel);
        buttons[i]?.setAttribute('aria-expanded', String(sel || reduced()));
        if (sel) buttons[i]?.setAttribute('aria-current', 'true');
        else buttons[i]?.removeAttribute('aria-current');
      });
      tabs.forEach((t, i) => {
        t.setAttribute('aria-selected', String(i === active));
        t.tabIndex = i === active ? 0 : -1;
      });
      if (current && tabs[active]) current.setAttribute('aria-labelledby', tabs[active].id);
      bodies.forEach((b, i) => flag(b, 'data-selected', i === active));
      plates.forEach((p, i) => flag(p, 'data-selected', i === active));
      // Keep the picked tab in view on narrow screens
      const t = tabs[active];
      if (!wide && tablist && t && tablist.scrollWidth > tablist.clientWidth) {
        tablist.scrollTo({ left: t.offsetLeft - (tablist.clientWidth - t.offsetWidth) / 2, behavior: reduced() ? 'auto' : 'smooth' });
      }
    };

    // Settle on the last plate past the take-over line (e, debounced 120ms)
    const settle = () => {
      const i = Math.max(0, past.lastIndexOf(true));
      if (held && held.target !== i) return;
      active = i;
      render();
      setStories((s, k) => (k < i && s === 'rest' ? 'done' : s));
      if (past[i]) schedulePlay(i);
      else clearTimeout(playTimer);
    };
    const queueSettle = () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 120);
    };

    // Wide: click an item to scroll its plate under the list (go)
    const go = (i) => {
      const target = plates[i];
      if (!target || !list) return;
      const skipped = new Set();
      plates.slice(0, i + 1).forEach((p, k) => {
        if (hasIn(p)) return;
        setIn(p, k < i);
        entered[k] = k < i ? -Infinity : performance.now();
        if (k < i) skipped.add(k);
      });
      if (skipped.size) setStories((s, k) => (skipped.has(k) && s === 'rest' ? 'done' : s));
      held?.release();
      let t = 0;
      const release = () => {
        if (held?.release !== release) return;
        held = null;
        clearTimeout(t);
        RELEASE_ON.forEach((ev) => removeEventListener(ev, release, true));
        queueSettle();
      };
      t = setTimeout(release, SCROLL_HOLD);
      held = { target: i, release };
      RELEASE_ON.forEach((ev) => addEventListener(ev, release, { capture: true, passive: true }));
      active = i;
      render();
      clearTimeout(playTimer);
      scrollTo({ top: target.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(list).top), behavior: reduced() ? 'auto' : 'smooth' });
    };
    // Narrow: tabs (select)
    const select = (i) => {
      active = i;
      render();
      const p = plates[i];
      if (p && hasIn(p)) {
        entered[i] = performance.now();
        schedulePlay(i);
      }
    };

    // Keyboard: the list stops at the ends, the tabs wrap (or)
    const step = (i, key, wrap) => {
      if (key === 'Home') return 0;
      if (key === 'End') return n - 1;
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[key];
      if (!d) return null;
      const j = i + d;
      return wrap ? (j + n) % n : j < 0 || j >= n ? null : j;
    };
    buttons.forEach((b, i) => {
      b?.addEventListener('click', () => go(i));
      b?.addEventListener('keydown', (e) => {
        const j = step(i, e.key, false);
        if (j === null) return;
        e.preventDefault();
        buttons[j]?.focus({ preventScroll: true });
        go(j);
      });
    });
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(i));
      t.addEventListener('keydown', (e) => {
        const j = step(i, e.key, true);
        if (j === null) return;
        e.preventDefault();
        select(j);
        tabs[j]?.focus();
      });
    });

    let teardown = () => {};
    const setupWide = () => {
      if (!n || !('IntersectionObserver' in window)) return plates.forEach((p) => setIn(p, true));
      const seen = new Set();
      const develop = new IntersectionObserver(
        (entries) => {
          const rest = new Set();
          for (const e of entries) {
            const p = e.target, i = plates.indexOf(p), first = !seen.has(p);
            seen.add(p);
            if (hasIn(p)) continue;
            if (e.isIntersecting) {
              setIn(p, first);
              entered[i] = first ? -Infinity : performance.now();
            } else if (first) rest.add(i);
          }
          if (rest.size) setStories((s, i) => (rest.has(i) ? 'rest' : s));
        },
        { rootMargin: zone(ZONE.develop) }
      );
      const line = (takeOver) =>
        new IntersectionObserver(
          (entries) => {
            for (const e of entries) if (e.isIntersecting === takeOver) past[plates.indexOf(e.target)] = takeOver;
            queueSettle();
          },
          { rootMargin: zone(takeOver ? ZONE.takeOver : ZONE.release) }
        );
      const take = line(true), release = line(false);
      plates.forEach((p) => [develop, take, release].forEach((io) => io.observe(p)));

      // The sticky list is sized from the first plate; with reduced motion the plates pad for an overhang
      const first = plates[0];
      const fit = () => {
        const tall = parseFloat(getComputedStyle(list).top) + list.offsetHeight > innerHeight;
        list.toggleAttribute('data-tall', tall);
        box.style.setProperty('--sol-overhang', `${tall ? 0 : Math.max(0, list.offsetHeight - first.offsetHeight)}px`);
      };
      const ro = new ResizeObserver((entries) => {
        for (const e of entries) {
          if (e.target === first) list.style.setProperty('--sol-plate-h', `${e.borderBoxSize?.[0]?.blockSize ?? e.contentRect.height}px`);
        }
        if (reduced()) fit();
      });
      ro.observe(first);
      if (reduced()) {
        ro.observe(list);
        addEventListener('resize', fit);
      }
      return () => {
        [develop, take, release, ro].forEach((o) => o.disconnect());
        removeEventListener('resize', fit);
        held?.release();
        clearTimeout(settleTimer);
        clearTimeout(playTimer);
        list.style.removeProperty('--sol-plate-h');
        list.removeAttribute('data-tall');
        box.style.removeProperty('--sol-overhang');
      };
    };
    const setupNarrow = () => {
      if (!n || !('IntersectionObserver' in window)) return plates.forEach((p) => setIn(p, true));
      let first = true;
      const io = new IntersectionObserver(
        ([e]) => {
          const wasFirst = first;
          first = false;
          const fresh = plates.map((p, i) => (hasIn(p) ? -1 : i)).filter((i) => i >= 0);
          if (!e?.isIntersecting) {
            if (wasFirst) setStories((s, i) => (fresh.includes(i) ? 'rest' : s));
            return;
          }
          io.disconnect();
          const sel = Math.max(0, plates.findIndex((p) => p.hasAttribute('data-selected')));
          fresh.forEach((i) => setIn(plates[i], wasFirst && i === sel));
          entered[sel] = wasFirst ? -Infinity : performance.now();
          setStories((s, i) => (fresh.includes(i) && !(wasFirst && i === sel) ? 'rest' : s));
          if (!wasFirst) schedulePlay(sel);
        },
        { rootMargin: zone(ZONE.firstSight) }
      );
      io.observe(box);
      return () => {
        io.disconnect();
        clearTimeout(playTimer);
      };
    };
    const setup = () => {
      teardown();
      past = [];
      teardown = (wide ? setupWide : setupNarrow)() || (() => {});
    };
    mq.addEventListener('change', () => {
      wide = mq.matches;
      setup();
      render();
    });
    render();
    setup();
  }

  /* ---------- Kamino ONE ---------- */
  // Code samples (br, xr) and the line the response highlights (wr)
  const REQUEST = {
    lang: 'shell',
    code: ['# Swap 1 SOL to USDC, 0.5% max slippage', 'curl -G https://api.kamino.finance/kswap/swap/ \\', '  -d tokenIn=$SOL \\', '  -d tokenOut=$USDC \\', '  -d amountIn=1000000000 \\', '  -d maxSlippageBps=50 \\', '  -d wallet=$WALLET'].join('\n'),
  };
  const RESPONSE = {
    lang: 'json',
    code: ['{', '  "data": {', '    "transaction": "<base64 transaction>",', '    "expectedAmountOut": "112453469",', '    "minAmountOut": "111891202",', '    "routerType": "dflow"', '  },', '  "traceId": "152c4c75"', '}'].join('\n'),
  };
  const LIT_LINE = RESPONSE.code.split('\n').findIndex((l) => l.includes('"expectedAmountOut"'));

  // Syntax tokens (code-DGaroQk6.js)
  const KEYWORDS = { shell: new Set(['curl', 'export']), json: new Set(['false', 'null', 'true']) };
  const DQ = String.raw`"(?:[^"\\]|\\.)*"?`, SQ = String.raw`'(?:[^'\\]|\\.)*'?`, WORD = String.raw`[A-Za-z_]\w*`;
  const LEX = {
    shell: new RegExp(`(?<comment>${String.raw`(?<!\S)#.*`})|(?<string>${DQ}|${SQ})|(?<word>${WORD})`, 'g'),
    json: new RegExp(`(?<string>${DQ})|(?<word>${WORD})`, 'g'),
  };
  const tokenize = (line, lang) => {
    const out = [];
    const push = (type, text) => {
      const last = out.at(-1);
      if (last?.[0] === type) last[1] += text;
      else out.push([type, text]);
    };
    let at = 0;
    for (const { 0: text, index, groups } of line.matchAll(LEX[lang])) {
      if (index > at) push('plain', line.slice(at, index));
      at = index + text.length;
      if (groups?.comment !== undefined) push('comment', text);
      else if (groups?.string !== undefined) push(lang === 'json' && /^\s*:/.test(line.slice(at)) ? 'keyword' : 'string', text);
      else push(KEYWORDS[lang].has(text) ? 'keyword' : 'plain', text);
    }
    if (at < line.length) push('plain', line.slice(at));
    return out;
  };
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const codeHTML = ({ code, lang }, lit = -1) =>
    code
      .split('\n')
      .map((line, i) => `<span class="l-one__line"${i === lit ? ' data-lit=""' : ''}><span class="l-one__text">${tokenize(line, lang).map(([t, s]) => `<span data-token="${t}">${esc(s)}</span>`).join('')}</span></span>`)
      .join('');

  // Story beats for the full scene (Or, Nr)
  const ONE_HOLDS = [700, 900, 700, 400, 700, 900, 700];
  const ONE_END = ONE_HOLDS.length;
  const ONE_STEP_HOLDS = [600, 1200]; // narrow plate: request types in, then the response (Ar)
  const SURFACES = ['code', 'board', 'product'];
  const ONE_COUNT_MS = 1000; // G
  const ONE_FILL_MS = 700; // jr
  const oneState = (b) => ({
    blocks: b >= 1, cells: b >= 2, chosen: b >= 3, response: b >= 4, filled: b >= 5, swapped: b >= 6,
    waiting: { code: false, board: b < 1, product: b < 5 },
  });
  const BUTTON_SWAPPED = ['bg-success', 'transition-colors', 'delay-150', 'duration-300', 'hover:bg-success'];
  const BUTTON_IDLE = ['bg-primary', 'hover:bg-button-primary-hover', 'transition-none'];

  // One scene element (ci): the stage has all three surfaces, a narrow plate shows one at a time
  function oneScene(scene) {
    const parts = new WeakMap();
    const partsOf = (surface) => {
      if (parts.has(surface)) return parts.get(surface);
      const p = {};
      const code = $('.l-one__code', surface);
      if (code) {
        const head = $('.l-one__code-head', code);
        p.code = code;
        p.tabs = $$('[role="tab"]', head);
        p.badge = $('[data-slot="badge"]', head);
        p.caption = Object.assign(document.createElement('span'), { className: 'l-mono l-one__caption', textContent: 'cURL' });
        p.pre = $('.l-one__pre code', code);
      }
      const board = $('.l-one__board', surface);
      if (board) {
        p.board = board;
        p.blocks = $('.l-one__board-row:not([data-row]) .l-num', board);
        p.venues = $('.l-one__board-row[data-row="venues"] .l-num', board);
      }
      const product = $('.l-one__product', surface);
      if (product) {
        p.fills = $$('.l-one__fill', product);
        p.receive = $('.l-one__fill .l-num', product);
        p.button = $('.l-one__button', product);
        p.labels = $$('.l-one__labels > span', product);
      }
      parts.set(surface, p);
      return p;
    };
    return (beat, telling) => {
      const s = oneState(beat);
      scene.dataset.sceneBeat = beat;
      flag(scene, 'data-telling', telling);
      for (const surface of $$(':scope > .l-one__surface', scene)) {
        const kind = surface.dataset.surface;
        flag(surface, 'data-waiting', s.waiting[kind]);
        const p = partsOf(surface);
        if (p.code) {
          const pane = s.response ? 'response' : 'request';
          if (p.pane !== pane) {
            p.pane = pane;
            p.code.dataset.pane = pane;
            p.tabs.forEach((t, i) => {
              const sel = i === +s.response;
              t.setAttribute('aria-selected', String(sel));
              flag(t, 'data-active', sel);
              flag(t, 'data-composite-item-active', sel);
            });
            if (s.response) p.caption.replaceWith(p.badge);
            else p.badge.replaceWith(p.caption);
            if (p.pre) p.pre.innerHTML = s.response ? codeHTML(RESPONSE, LIT_LINE) : codeHTML(REQUEST);
          }
        }
        if (p.board) {
          flag(p.board, 'data-blocks', s.blocks);
          flag(p.board, 'data-cells', s.cells);
          flag(p.board, 'data-chosen', s.chosen);
          const count = (el, v, animated) => (animated ? num(el, v, ONE_COUNT_MS) : snap(el, v));
          count(p.blocks, s.blocks ? 16 : 0, telling && s.blocks);
          count(p.venues, s.cells ? 80 : 0, telling && s.cells);
        }
        if (p.fills) {
          p.fills.forEach((f) => flag(f, 'data-filled', s.filled));
          const v = s.filled ? Number(p.receive.dataset.num) : 0;
          if (telling && s.filled) num(p.receive, v, ONE_FILL_MS);
          else snap(p.receive, v);
          if (p.button) {
            p.button.classList.remove(...(s.swapped ? BUTTON_IDLE : BUTTON_SWAPPED));
            p.button.classList.add(...(s.swapped ? BUTTON_SWAPPED : BUTTON_IDLE));
            p.button.disabled = !s.filled;
          }
          flag(p.labels[0], 'data-on', !s.swapped);
          flag(p.labels[1], 'data-on', s.swapped);
        }
      }
    };
  }

  // A plate's own story (pr): rests until it develops, plays once it is half on screen
  function plateStory(plate, { onStory, onLive }) {
    if (!('IntersectionObserver' in window)) return setIn(plate, true);
    let first = true, at = -Infinity, half = false, timer = 0;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => onStory?.('play'), playDelay(at));
    };
    const develop = new IntersectionObserver(
      ([e]) => {
        const wasFirst = first;
        first = false;
        if (e?.isIntersecting) {
          develop.disconnect();
          setIn(plate, wasFirst);
          if (!wasFirst) at = performance.now();
          if (half) schedule();
        } else if (wasFirst) onStory?.('rest');
      },
      { rootMargin: zone(ZONE.develop) }
    );
    const seen = new IntersectionObserver(
      ([e]) => {
        onLive?.(e?.isIntersecting ?? false);
        half = (e?.intersectionRatio ?? 0) >= 0.5;
        if (half && hasIn(plate)) schedule();
      },
      { threshold: [0, 0.5] }
    );
    develop.observe(plate);
    seen.observe(plate);
  }

  // Wide stage (di): all three surfaces tell the whole story; hover replays it
  function oneStage(section) {
    const plate = $('.l-one__wide .l-one__stage', section);
    const scene = plate && $('.l-one__scene', plate);
    if (!scene) return;
    const draw = oneScene(scene);
    const m = beats(ONE_HOLDS, draw);
    plateStory(plate, {
      onStory: (s) => (s === 'play' ? m.story === 'rest' && m.setStory('play') : m.setStory(s)),
      onLive: (v) => m.setLive(v),
    });
    hoverReplay(plate, () => m.replay());
  }

  // Narrow step list (ListPanel) driving one plate (fi)
  function oneList(section) {
    const root = $('.l-one__list', section);
    const stage = $('.l-one__stage .l-one__scene', section);
    const panel = root && $('.l-hublist__panel', root);
    const plate = panel && $('.l-one__plate', panel);
    const scene = plate && $('.l-one__scene', plate);
    if (!scene) return;
    // The plate is remounted per step on the live site; here the surfaces swap in one scene
    const surfaces = {
      code: $('[data-surface="code"]', scene),
      board: $('[data-surface="board"]', stage)?.cloneNode(true),
      product: $('[data-surface="product"]', stage)?.cloneNode(true),
    };
    const draw = oneScene(scene);

    const items = $$('.l-hublist__item', root);
    const buttons = items.map((li) => $('.l-hublist__button', li));
    const sections = items.map((li) => $('.l-hublist__more', li));
    const tablist = $('.l-hublist__tabs', root);
    const tabs = $$('[role="tab"]', tablist);
    const current = $('.l-hublist__current', root);
    const n = items.length;
    let active = 0, auto = true, visible = false, half = false, started = false;
    const live = () => visible && !reduced();

    // fi: the code plate types the request, then the response; the others show their end state
    const m = beats(ONE_STEP_HOLDS, (b) => {
      const kind = SURFACES[active] ?? 'code';
      const beat = kind === 'code' ? (b >= ONE_STEP_HOLDS.length ? 4 : 0) : ONE_END;
      draw(beat, started && b > 0);
    });
    const start = () => {
      if (started || !live() || !half) return;
      started = true;
      m.setStory('play');
    };
    const mount = () => {
      const kind = SURFACES[active] ?? 'code';
      const el = surfaces[kind];
      if (el && el.parentElement !== scene) {
        $$(':scope > .l-one__surface', scene).forEach((s) => s.remove());
        scene.append(el);
      }
      started = false;
      // A fresh plate develops again (pi: data-in="" on the new plate)
      if (hasIn(plate)) {
        delete plate.dataset.in;
        void plate.offsetWidth;
        setIn(plate, false);
      }
      m.reset('rest');
      start();
    };

    const render = () => {
      flag(root, 'data-auto', auto && !reduced());
      flag(root, 'data-live', visible);
      items.forEach((li, i) => {
        const sel = i === active;
        flag(li, 'data-selected', sel);
        buttons[i]?.setAttribute('aria-expanded', String(sel));
        buttons[i]?.setAttribute('aria-disabled', String(sel));
        if (sections[i]) sections[i].inert = !sel;
      });
      tabs.forEach((t, i) => {
        t.setAttribute('aria-selected', String(i === active));
        t.tabIndex = i === active ? 0 : -1;
      });
      if (current && tabs[active]) current.setAttribute('aria-labelledby', tabs[active].id);
      const t = tabs[active];
      if (tablist && t && tablist.scrollWidth > tablist.clientWidth) {
        tablist.scrollTo({ left: t.offsetLeft - (tablist.clientWidth - t.offsetWidth) / 2, behavior: reduced() ? 'auto' : 'smooth' });
      }
    };
    const show = (i) => {
      if (i === active) return;
      active = i;
      render();
      mount();
    };
    const select = (i) => {
      auto = false;
      render();
      show(i);
    };
    const step = (i, key) => {
      if (key === 'Home') return 0;
      if (key === 'End') return n - 1;
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[key];
      return d ? (i + d + n) % n : null;
    };
    buttons.forEach((b, i) => {
      b?.addEventListener('click', () => select(i));
      b?.addEventListener('keydown', (e) => {
        const j = step(i, e.key);
        if (j === null) return;
        e.preventDefault();
        select(j);
        buttons[j]?.focus();
      });
    });
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(i));
      t.addEventListener('keydown', (e) => {
        const j = step(i, e.key);
        if (j === null) return;
        e.preventDefault();
        select(j);
        tabs[j]?.focus();
      });
    });
    // CSS runs the 6.5s progress line on the selected item; when it ends, move on
    items.forEach((li, i) => {
      $('.l-hublist__progress', li)?.addEventListener('animationend', () => {
        if (i !== active || !auto) return;
        show((active + 1) % n);
      });
    });
    panel.addEventListener('focusin', () => {
      auto = false;
      render();
    });
    inView(panel, (v) => {
      visible = v;
      render();
      m.setLive(live());
      start();
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        ([e]) => {
          half = (e?.intersectionRatio ?? 0) >= 0.5;
          start();
        },
        { threshold: [0, 0.5] }
      ).observe(plate);
    }
    plateStory(plate, {}); // only its entrance (data-in)
    render();
    m.reset('rest');
  }

  // Closing figures (Rr): count up as they cross the develop line; already on screen at load = no count
  const FIGURE_AT = (i) => 300 + i * 100;
  const FIGURE_MS = 600;
  function oneClose(section) {
    const close = $('.l-one__close', section);
    if (!close) return;
    const nums = $$('.l-num', close);
    if (!('IntersectionObserver' in window)) return setIn(close, true);
    if (!reduced()) nums.forEach((el) => snap(el, 0));
    let first = true;
    const io = new IntersectionObserver(
      ([e]) => {
        const wasFirst = first;
        first = false;
        if (!e?.isIntersecting) return;
        io.disconnect();
        setIn(close, wasFirst);
        nums.forEach((el, i) => {
          const to = Number(el.dataset.num);
          if (wasFirst) snap(el, to);
          else num(el, to, FIGURE_MS, FIGURE_AT(i));
        });
      },
      { rootMargin: zone(ZONE.develop) }
    );
    io.observe(close);
  }

  // Both sections are optional: the homepage experiment replaces them with stacking cards (credit-stack.js)
  KW.add('credit-solutions', () => $('#credit-solutions') && solutions($('#credit-solutions')));
  KW.add('yield-solutions', () => $('#yield-solutions') && solutions($('#yield-solutions')));
  KW.add('kamino-one', () => {
    const section = $('#kamino-one');
    if (!section) return;
    oneList(section); // clones the stage's surfaces first, while they still show their end state
    oneStage(section);
    oneClose(section);
  });
})();
