// hero: section behaviour for home.html (registered with KW.add, run by boot.js).
// Ported from routes-*.js. The hero itself (HomeHero / DashHero) has no JS: the word rise, lede,
// buttons, stage tilt-up and sheen are all CSS keyframes (l-dash-word, l-dash-in, l-dash-rise,
// l-dash-sheen). What needs JS is the app demo in the stage and the logo marquee's off-screen pause.
// The "We're hiring" tab (HiringTab) is a plain link; its pull-out on hover is CSS only.
(() => {
  /* ---------- App demo iframe (Demo component) ---------- */
  const DEMO_WIDTH = 1536; // the iframe renders the app at 1536x960 and is scaled to fit
  const PLAY_RATIO = 0.6; // play once 60% of the frame is visible
  // demoMessages-*.js: the handshake between the page and the iframe
  const MSG = {
    ready: 'kamino-demo:ready',
    hello: 'kamino-demo:hello',
    play: 'kamino-demo:play',
    reset: 'kamino-demo:reset',
  };

  KW.add('hero-demo', () => {
    const box = KW.$('.l-hero .l-demo');
    const frame = box && KW.$('.l-demo__frame', box);
    if (!frame) return;

    // Scale the 1536px-wide app to the stage width. CSS already does this with a container-query
    // trick; the source sets --demo-scale from a ResizeObserver as well, so we do too.
    if ('ResizeObserver' in window) {
      new ResizeObserver(([e]) => {
        const w = e?.contentRect.width;
        if (w) frame.style.setProperty('--demo-scale', String(w / DEMO_WIDTH));
      }).observe(box);
    }

    // Tell the demo to play its swap sequence when the frame is mostly in view, and to reset when it
    // leaves the viewport, so it replays on every return.
    if (!('IntersectionObserver' in window)) return;
    const origin = location.origin;
    let ready = false, visible = false, played = false;
    const send = (type) => frame.contentWindow?.postMessage({ type }, origin);
    const maybePlay = () => {
      if (ready && visible && !played) {
        played = true;
        send(MSG.play);
      }
    };
    window.addEventListener('message', (e) => {
      if (e.source !== frame.contentWindow || e.origin !== origin) return;
      if (e.data?.type === MSG.ready) {
        ready = true;
        maybePlay();
      }
    });
    send(MSG.hello);
    new IntersectionObserver(([e]) => {
      if (!e) return;
      visible = e.intersectionRatio >= PLAY_RATIO;
      if (!e.isIntersecting && played) {
        played = false;
        send(MSG.reset);
      }
      maybePlay();
    }, { threshold: [0, PLAY_RATIO] }).observe(frame);
  });

  /* ---------- Logo marquee (Marquee component) ---------- */
  // The scroll is a CSS animation over two copies of the row (the second is aria-hidden in the
  // markup). JS only pauses it while the section is off screen: data-paused sets
  // animation-play-state: paused. There is no hover pause in the source.
  KW.add('hero-marquee', () => {
    const el = KW.$('section.l-marquee');
    if (!el || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(([e]) => {
      if (e?.isIntersecting) delete el.dataset.paused;
      else el.dataset.paused = '';
    }).observe(el);
  });
})();
