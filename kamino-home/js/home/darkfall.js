// darkfall: experiment on the homepage. The background falls from white into black between Yield solutions
// and Kamino ONE (.l-darkfall). Modelled on the CodePen "3D image scroll reveal", without GSAP/Lenis: the pen turns
// a tall dome image from rotateX(90deg) to 0 while its section travels from the bottom of the screen to off the top.
// Without perspective that is a vertical squash by cos(angle), i.e. sin(progress x 90deg) on scaleY; see update() for
// the curve actually used.
(() => {
  const { $, reduced } = KW;
  const CARRY = 0.5; // 0 = linear, 1 = eases to a stop at the end like the old sine

  function darkfall() {
    const band = $('.l-darkfall');
    if (!band) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      if (reduced()) return band.style.setProperty('--fold', 1);
      const r = band.getBoundingClientRect(), vh = innerHeight;
      // 0 when the band's top meets the bottom of the screen, 1 when its bottom leaves the top (pen: 'top bottom' -> 'bottom top')
      const p = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
      // Was sin(p x 90deg), the pen's curve, but that eases to a standstill: the last quarter of the band just scrolled
      // past as a still picture (on phones the colours left the screen with it moving at ~3% of its opening speed).
      // This one opens at about the same pace and is at the same place halfway, but keeps unfolding to the end
      // (speed 1.5 -> 0.5 instead of 1.57 -> 0), so the black keeps growing until the colours are off the screen.
      band.style.setProperty('--fold', (p + (CARRY * Math.sin(Math.PI * p)) / Math.PI).toFixed(4));
    };
    const queue = () => raf || (raf = requestAnimationFrame(update));
    // With Lenis, update on its tick (same frame the page moves); otherwise on the next frame after a native scroll
    if (KW.lenis) KW.lenis.on('scroll', update); else addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    update();
  }

  KW.add('darkfall', darkfall);
})();
