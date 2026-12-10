// credit-stack: experiment on the homepage. Credit solutions and Yield solutions as stacking cards (every .l-cstack:
// #credit-stack, #yield-stack).
// The section title stays pinned; each card sticks under it and zooms out a little as the next card
// slides up over it. Each card's scene (shared with solutions.js via KW.solScene) plays once when the
// card settles, and replays on hover.
(() => {
  const { $, $$, reduced } = KW;

  const ZOOM = 0.06; // how much a card shrinks once the next card fully covers it
  const VEIL = 0.35; // how much it fades toward the page colour
  const PLAY_AFTER = 600; // same delay the original list uses before a plate tells its story

  function creditStack(sec) {
    const head = $('.l-cstack__head', sec);
    const items = $$('.l-cstack__item', sec);
    const cards = items.map((li) => $('.l-cstack__card', li));
    const scenes = items.map((li) => {
      const plate = $('.l-solplate', li);
      return plate && KW.solScene ? KW.solScene(plate) : null;
    });
    const pinned = matchMedia('(min-width: 900px) and (min-height: 640px)');

    // Sizes the CSS needs: the pinned head's height and a card's height
    const measure = () => {
      sec.style.setProperty('--cstack-head-h', `${head.offsetHeight}px`);
      sec.style.setProperty('--cstack-card-h', `${cards[0].offsetHeight}px`);
    };
    new ResizeObserver(() => {
      measure();
      update();
    }).observe(cards[0]);

    // How far card i+1 has travelled over card i (0 = not yet touching, 1 = fully on top)
    let raf = 0;
    const update = () => {
      raf = 0;
      if (!pinned.matches || reduced()) {
        items.forEach((li) => li.style.removeProperty('--cstack-depth'));
        return;
      }
      // Cards, not items: later items carry the scroll gap as padding above their card
      const tops = cards.map((c) => c.getBoundingClientRect().top);
      const stick = parseFloat(getComputedStyle(items[0]).top) || 0;
      const h = cards[0].offsetHeight;
      const cover = tops.map((t) => Math.min(1, Math.max(0, 1 - (t - stick) / h)));
      items.forEach((li, i) => {
        // Every card above this one adds to how far it has been pushed back
        let depth = 0;
        for (let k = i + 1; k < items.length; k++) depth += cover[k];
        li.style.setProperty('--cstack-depth', depth.toFixed(4));
      });
    };
    const queue = () => raf || (raf = requestAnimationFrame(update));
    // With Lenis, update on its tick (same frame the page moves); otherwise on the next frame after a native scroll
    if (KW.lenis) KW.lenis.on('scroll', update); else addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    pinned.addEventListener('change', queue);
    sec.style.setProperty('--cstack-zoom', ZOOM);
    sec.style.setProperty('--cstack-veil', VEIL);

    // Tell a card's story once it has mostly come into view (settled under the title when pinned)
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          const i = cards.indexOf(e.target);
          io.unobserve(e.target);
          setTimeout(() => scenes[i]?.story === 'rest' && scenes[i].setStory('play'), PLAY_AFTER);
        });
      },
      { threshold: 0.75 }
    );
    cards.forEach((c) => io.observe(c));

    measure();
    update();
  }

  KW.add('credit-stack', () => KW.$$('.l-cstack').forEach(creditStack));
})();
