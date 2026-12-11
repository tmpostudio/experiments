/* Kamino ONE window background: the brand "dark angle" gradient, drawn by the kamino-backgrounds
   engine (js/home/kamino-bg-engine.js + assets/home/kamino-bg-recipe.json, copied unchanged from the
   kamino-backgrounds skill, recipe v0.14.1). Colour swaps, at the user's request (SWAP): the deepest
   layer is a very dark grey instead of black, and the light corner (the k-blue layer and the
   k-blue-light base it sits on) is a mid steel blue instead of the pale Kamino blues, dark enough for
   white text yet clearly lighter than the lake mid layer (#12437B). Shapes, order and blur unchanged. The engine paints blurred ellipses into a
   canvas at the window's own size (re-rendered when that size changes), so the gradient is never
   stretched or cropped. Desktop only (>=1100px), where the window exists. */
(function () {
  var SWAP = { black: '#141518', 'k-blue': '#3d78a3', 'k-blue-light': '#4682ad' };
  var MQ = matchMedia('(min-width: 1100px)');

  function init() {
    var win = document.querySelector('#kamino-one .l-one__window');
    if (!win || !window.KaminoBG) return;
    var canvas = document.createElement('canvas');
    canvas.className = 'l-one__bg';
    canvas.setAttribute('aria-hidden', 'true');
    win.prepend(canvas);
    var recipe = null;
    var drawn = '';

    function draw() {
      if (!recipe || !MQ.matches) return;
      var W = Math.round(win.clientWidth), H = Math.round(win.clientHeight);
      if (!W || !H || drawn === W + 'x' + H) return;
      drawn = W + 'x' + H;
      var rgba = window.KaminoBG.renderRGBA(recipe, 'dark-angle', { W: W, H: H });
      canvas.width = W;
      canvas.height = H;
      canvas.getContext('2d').putImageData(new ImageData(rgba, W, H), 0, 0);
      win.classList.add('has-bg');
    }

    fetch('assets/home/kamino-bg-recipe.json')
      .then(function (r) { return r.json(); })
      .then(function (r) {
        Object.keys(SWAP).forEach(function (k) { r.colors[k].hex = SWAP[k]; });
        recipe = r;
        draw();
      })
      .catch(function () {});

    var t;
    if ('ResizeObserver' in window) {
      new ResizeObserver(function () { clearTimeout(t); t = setTimeout(draw, 150); }).observe(win);
    } else {
      addEventListener('resize', function () { clearTimeout(t); t = setTimeout(draw, 150); });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
