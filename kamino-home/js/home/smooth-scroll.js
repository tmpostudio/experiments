// smooth-scroll: Lenis (darkroom.engineering, MIT), the smooth scroll the darkfall CodePen uses. Loaded from jsDelivr
// in the <head>, pinned to 1.3.30 with an integrity hash. It eases the wheel/trackpad into a smooth glide and drives the
// page's scroll from one animation frame loop, so scroll-linked effects (darkfall, the credit stack) update on the
// same frame the page moves instead of one frame behind, which is what made the gradient stutter.
// Touch keeps the phone's own native scrolling (Lenis default). Off for reduced motion, or if the CDN didn't load.
(() => {
  if (!window.Lenis || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const lenis = new Lenis({ autoRaf: true, anchors: true, lerp: 0.1 });
  KW.lenis = lenis;
  // Same-frame scroll hook for effects: KW.onScroll(fn) runs fn on every Lenis tick (or every native scroll as a fallback)
  KW.onScroll = (fn) => lenis.on('scroll', fn);
})();
KW.onScroll = KW.onScroll || ((fn) => addEventListener('scroll', fn, { passive: true }));
