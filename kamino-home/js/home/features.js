// features: section behaviour for home.html (registered with KW.add, run by boot.js).
// Covers #commodity, #numbers, #partner (l-stmt) + the l-infra cards below it, and #vision.
// Ported from CommodityFeature-*.js, list-panel-*.js (HubStats), routes-*.js (l-lit, l-infra, l-vision),
// useStory-*.js, useRun-*.js and VaultInterestPaid-*.js in the live build.
(() => {
  const { $, $$, reduced, flag, inView } = KW;

  // Run cb once, the first time el enters view (the build's onceInView helper)
  const once = (el, cb, rootMargin = '0px') => {
    if (!el) return;
    if (!('IntersectionObserver' in window)) return cb();
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      cb();
    }, { rootMargin });
    io.observe(el);
  };
  // Put an .l-num at a value without a tween (NumberFlow before it starts animating)
  const rest = (el, v) => {
    if (!el) return;
    cancelAnimationFrame(el._raf);
    clearTimeout(el._delay);
    el.dataset.now = v;
    KW.paint(el, v);
  };

  /* ---------- Video modal (VideoModal in CommodityFeature) ---------- */
  // Native <dialog>: showModal from the trigger, Close button and backdrop click close it, Escape is native.
  // A YouTube iframe only exists while open; a file video mounts on first open, plays while open,
  // and pauses + rewinds on close. The source adds no scroll lock or open/close animation.
  function videoModal(dialog, trigger, video) {
    if (!dialog || !trigger) return;
    const media = $('.l-modal__media', dialog);
    const close = $('.l-modal__frame > button', dialog);
    const title = $('.l-modal__frame > span', dialog)?.textContent || '';
    let player = null;
    const sync = () => {
      const open = dialog.open;
      if ('youtube' in video) {
        if (open && !player) {
          player = document.createElement('iframe');
          player.className = 'l-modal__player';
          player.src = `https://www.youtube-nocookie.com/embed/${video.youtube}?autoplay=1`;
          player.title = title;
          player.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
          player.referrerPolicy = 'strict-origin-when-cross-origin';
          media.append(player);
        } else if (!open && player) {
          player.remove();
          player = null;
        }
        return;
      }
      if (open && !player) {
        player = document.createElement('video');
        player.className = 'l-modal__player';
        player.src = video.src;
        player.poster = video.poster;
        player.controls = true;
        player.playsInline = true;
        player.preload = 'none';
        media.append(player);
      }
      if (!player) return;
      if (open) player.play().catch(() => {});
      else {
        player.pause();
        player.currentTime = 0;
      }
    };
    new MutationObserver(sync).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
    close?.addEventListener('click', () => dialog.close());
    trigger.addEventListener('click', () => dialog.showModal());
  }

  /* ---------- #commodity (CommodityFeature) ---------- */
  KW.add('commodity', () => {
    const sec = $('#commodity');
    if (!sec) return;
    const media = $('.l-iycomm__media', sec);
    const video = $('.l-iycomm__video', sec);
    const canvas = $('.l-iycomm__dots', sec);

    // Footage: plays while any of it is on screen, pauses when it leaves (skipped for reduced motion)
    if (video && !reduced() && 'IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => (e?.isIntersecting ? video.play().catch(() => {}) : video.pause())).observe(video);
    }
    // Dot field under the pointer, default white look
    if (media && canvas) KW.hoverDots(media, canvas, () => ({ color: '#fff', alpha: 1 }));

    // Current APY: CountUp, decimals 1, delay 600
    KW.countUp($('.l-iycomm__apy .l-num', sec), { delay: 600 });

    // "Watch the commodities explainer" opens a file video (not YouTube) in the source
    const btn = $$('.l-iycomm__actions button', sec)[0];
    videoModal($('dialog.l-modal', sec), btn, {
      src: 'assets/commodity-explainer.mp4',
      poster: 'assets/commodity-explainer.webp',
    });
  });

  /* ---------- #numbers (HubStats look="band") ---------- */
  // On first view (rootMargin 0 0 -10% 0) the dl gets data-played (CSS fades figures, draws rules),
  // and each figure counts up from 0 after index * 90ms over 1200ms.
  const STAT_GAP = 90, STAT_TIME = 1200;
  KW.add('numbers', () => {
    const dl = $('#numbers .l-hubstats');
    if (!dl) return;
    const nums = $$('.l-hubstats__figure .l-num', dl);
    if (!reduced()) nums.forEach((el) => rest(el, 0));
    once(dl, () => {
      dl.setAttribute('data-played', '');
      nums.forEach((el, i) => KW.setNum(el, Number(el.dataset.num), { delay: i * STAT_GAP, duration: STAT_TIME }));
    }, '0px 0px -10% 0px');
  });

  /* ---------- #partner statement (Lit, with the sweep from routes) ---------- */
  // The lit words sweep on once the reveal around them is done and the text's centre
  // has scrolled above 60% of the viewport. Per-word delay and time are inline (27ms per char).
  const SWEEP_AT = 0.6;
  function sweep(el) {
    const host = el.closest('[data-reveal]');
    let revealed = !host || host.dataset.revealed === 'done', passed = false, raf = 0;
    const fire = () => {
      if (!passed || !revealed) return;
      el.toggleAttribute('data-sweep', true);
      stop();
    };
    const check = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      if (r.top + r.height / 2 > SWEEP_AT * innerHeight) return;
      passed = true;
      removeEventListener('scroll', onScroll);
      fire();
    };
    function onScroll() {
      raf ||= requestAnimationFrame(check);
    }
    const onEnd = (e) => {
      if (e.target === host && e.propertyName === 'opacity') {
        revealed = true;
        fire();
      }
    };
    const mo = new MutationObserver(() => {
      if (host?.dataset.revealed === 'done') {
        revealed = true;
        fire();
      }
    });
    function stop() {
      cancelAnimationFrame(raf);
      removeEventListener('scroll', onScroll);
      host?.removeEventListener('transitionend', onEnd);
      mo.disconnect();
    }
    if (host && !revealed) {
      host.addEventListener('transitionend', onEnd);
      mo.observe(host, { attributeFilter: ['data-revealed'] });
    }
    addEventListener('scroll', onScroll, { passive: true });
    check();
  }
  KW.add('statement', () => {
    const lit = $('#partner .l-lit');
    if (lit && !reduced()) sweep(lit);
  });

  /* ---------- l-infra cards (InfraCard + YieldScene / CreditScene) ---------- */
  // useStory: data-story rest -> play when the 1px .l-infra__seen marker is in view, -> done after
  // the card's duration. CSS runs the entrance off data-story and the --*-at delays.
  const STORY = { yield: 2300, credit: 3300 };
  // useRun steps inside the story: yield [rate, count - rate], credit [choose, step - choose]
  const STEPS = { yield: [420, 1330], credit: [1550, 950] };
  const ROLL = 700; // NumberFlow timing for the APY and rate figures
  const TICK = 300; // NumberFlow timing for the interest counter
  // Live stats the page was rendered with (React stream data in the live page.html)
  const VAULT = { usd: 23170946.556670833, at: 1796842130979, perSecond: 0.5198268258182328 };
  const SNAPSHOT_AT = Date.parse('2026-11-27T00:16:00Z'); // liveStats snapshot; newer data counts as live
  // Credit curve: terms and fixed rates, chart scale 4..9%
  const TERMS = [['7D', 4.9], ['30D', 5.3], ['90D', 5.9], ['180D', 6.6], ['1Y', 7.4]];
  const SCALE = [4, 9];
  const PLAYED = ['90D', '180D']; // terms picked during the story
  const CYCLE = ['180D', '1Y', '90D']; // hover cycle once told
  const CYCLE_FIRST = 600, CYCLE_EVERY = 1900;
  const rate = (id) => TERMS.find(([t]) => t === id)?.[1] ?? 0;
  const point = (id, w, h) => {
    const i = TERMS.findIndex(([t]) => t === id);
    return { x: Math.round((i / (TERMS.length - 1)) * w), y: Math.round(h - ((rate(id) - SCALE[0]) / (SCALE[1] - SCALE[0])) * h) };
  };

  function story(card, onChange) {
    const stage = $('.l-infra__stage', card);
    const seen = $('.l-infra__seen', card);
    let state = 'rest';
    const set = (s) => {
      state = s;
      stage.dataset.story = s;
      onChange(s);
    };
    if (reduced()) return set('done');
    set('rest');
    inView(seen, (v) => {
      if (!v || state !== 'rest') return;
      set('play');
      setTimeout(() => set('done'), STORY[card.dataset.card]);
    });
  }
  // useRun: walks 0 -> steps.length while the story plays; done counts as the last step
  const run = (steps, onStep) => {
    let t = 0, at = 0;
    onStep(0);
    const next = () => {
      if (at >= steps.length) return;
      t = setTimeout(() => {
        at++;
        onStep(at);
        next();
      }, steps[at]);
    };
    next();
    return () => clearTimeout(t);
  };

  function yieldScene(card) {
    const scene = $('.l-infra__scene', card);
    const apy = $('.l-infra__apy', card);
    const count = $('.l-infra__count', card);
    const live = VAULT.at > SNAPSHOT_AT;
    const target = Number(apy?.dataset.num);
    let step = 0, visible = false, timer = 0;
    const value = () => Math.floor(VAULT.usd + VAULT.perSecond * Math.max(0, (Date.now() - VAULT.at) / 1000));

    // Interest paid: ticks once a second while live, the scene is in view and the story has counted
    const ticking = () => {
      const on = live && !reduced() && visible && step >= STEPS.yield.length;
      if (on && !timer) {
        const tick = () => KW.setNum(count, value(), { duration: TICK });
        setTimeout(tick, 0);
        timer = setInterval(tick, 1000);
      } else if (!on && timer) {
        clearInterval(timer);
        timer = 0;
      }
    };
    // Paint the figure as a fresh server render would (rolls forward from the stats timestamp)
    if (count && live && !reduced()) rest(count, value());
    inView(scene, (v) => {
      visible = v;
      ticking();
    });

    const stepTo = (s) => {
      step = s;
      // 90-day APY rolls in from 0 at the first step
      if (s > 0) KW.setNum(apy, target, { duration: ROLL });
      else rest(apy, 0);
      ticking();
    };
    let cancel = null;
    story(card, (s) => {
      cancel?.();
      if (s === 'play') cancel = run(STEPS.yield, stepTo);
      else stepTo(s === 'done' ? STEPS.yield.length : 0);
    });
  }

  function creditScene(card, pointed) {
    const plots = $$('.l-infra__plot', card);
    const tickets = $$('[data-place="ticket"]', card);
    let term = null, rolling = false, told = false, cycleAt = 0, cycleCount = 0, cycleTimer = 0;

    const render = () => {
      const shown = term ?? PLAYED[0];
      for (const plot of plots) {
        const w = Number(plot.style.getPropertyValue('--w')), h = Number(plot.style.getPropertyValue('--h'));
        const p = point(shown, w, h);
        plot.style.setProperty('--sx', p.x);
        plot.style.setProperty('--sy', p.y);
        flag(plot, 'data-chosen', !!term);
        $$('.l-infra__term', plot).forEach((el) => flag(el, 'data-selected', $('.l-infra__tenor', el).textContent === term));
        const tip = $('.l-infra__tip .l-num', plot);
        rolling ? KW.setNum(tip, rate(shown), { duration: ROLL }) : rest(tip, rate(shown));
      }
      for (const t of tickets) {
        const fig = $('.l-num', t);
        rolling ? KW.setNum(fig, term ? rate(term) : 0, { duration: ROLL }) : rest(fig, term ? rate(term) : 0);
        // Base UI tabs: the active trigger carries data-active and aria-selected
        $$('[role="tab"]', t).forEach((tab) => {
          const on = tab.textContent.trim() === term;
          flag(tab, 'data-active', on);
          flag(tab, 'data-composite-item-active', on);
          tab.setAttribute('aria-selected', String(on));
        });
      }
    };

    // Hovering the card (mouse, not pressed) once the story is told cycles 180D -> 1Y -> 90D
    const cycle = () => {
      clearTimeout(cycleTimer);
      if (!active) return;
      cycleTimer = setTimeout(() => {
        cycleAt = (cycleAt + 1) % CYCLE.length;
        cycleCount++;
        term = CYCLE[cycleAt];
        render();
        cycle();
      }, cycleCount === 0 ? CYCLE_FIRST : CYCLE_EVERY);
    };
    // Restart from the short first delay each time the cycle switches on (Mn in the source)
    let active = false;
    const hover = () => {
      const on = pointed() && told && !reduced();
      if (on === active) return;
      active = on;
      if (on) cycleCount = 0;
      cycle();
    };

    let cancel = null;
    story(card, (s) => {
      cancel?.();
      if (s === 'play') {
        cancel = run(STEPS.credit, (i) => {
          rolling = i > 0;
          term = i > 0 ? PLAYED[i - 1] : null;
          render();
        });
      } else if (s === 'done') {
        told = true;
        rolling = true;
        term = CYCLE[cycleAt];
        render();
        hover();
      } else {
        rolling = false;
        term = null;
        render();
      }
    });
    return hover;
  }

  KW.add('infra', () => {
    $$('.l-infra__card').forEach((card) => {
      // InfraCard pointer state: mouse hover on the card link, cleared while pressed
      const action = $('.l-infra__action', card);
      let hovered = false, pressed = false, onPointed = () => {};
      const pointed = () => hovered && !pressed;
      const mouse = (e) => e.pointerType === 'mouse';
      action?.addEventListener('pointerenter', (e) => {
        hovered = mouse(e);
        onPointed();
      });
      action?.addEventListener('pointerleave', () => {
        hovered = pressed = false;
        onPointed();
      });
      action?.addEventListener('pointerdown', (e) => {
        pressed = mouse(e);
        onPointed();
      });
      for (const type of ['pointerup', 'pointercancel']) {
        action?.addEventListener(type, () => {
          pressed = false;
          onPointed();
        });
      }
      if (card.dataset.card === 'yield') yieldScene(card);
      else if (card.dataset.card === 'credit') onPointed = creditScene(card, pointed);
    });
  });

  /* ---------- #vision (VisionCard) ---------- */
  KW.add('vision', () => {
    const sec = $('#vision');
    if (!sec) return;
    const btn = $$('.l-vision__actions button', sec)[0];
    videoModal($('dialog.l-modal', sec), btn, { youtube: 'dpvRCkXwieI' });
  });
})();
