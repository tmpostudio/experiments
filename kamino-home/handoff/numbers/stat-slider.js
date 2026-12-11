/* Kamino in numbers: the stat cards as an auto slider.
   One card rests on the page's left margin (lined up with the title), grows 8% as it settles
   (.is-active, CSS), holds for HOLD ms, then eases to the next one in MOVE ms.
   The stats row is copied (aria-hidden) so there are always cards either side of it; the
   slider starts on the first copy, and when it reaches the second copy it jumps back one row width
   with no transition, which looks identical, so it loops forever. Copies follow the original's
   count-up. Pauses off screen; with reduced motion it stays on the first card. */
(function () {
  var HOLD = 2500;
  var MOVE = 650;
  var EASE = 'cubic-bezier(.7, 0, .2, 1)';

  function init() {
    var marq = document.querySelector('#numbers .l-statmarq');
    if (!marq) return;
    var track = marq.querySelector('.l-statmarq__track');
    var row = track.querySelector('.l-statcards');
    var count = row.children.length;
    var reduce = matchMedia('(prefers-reduced-motion: reduce)');
    var copies = [];
    var cards = [];
    var index = count; // first card of the first copy
    var timer = 0;
    var visible = false;
    var lastW = 0;

    function build() {
      var vw = document.documentElement.clientWidth;
      if (vw === lastW && copies.length) return;
      lastW = vw;
      copies.forEach(function (c) { c.remove(); });
      copies = [];
      marq.classList.add('is-on'); // measure with the slider's padding, not the static one
      var rowW = row.getBoundingClientRect().width;
      if (!rowW) { marq.classList.remove('is-on'); return; }
      var rows = Math.max(3, Math.ceil(vw / rowW) + 2);
      for (var i = 1; i < rows; i++) {
        var c = row.cloneNode(true);
        c.setAttribute('aria-hidden', 'true');
        c.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
        track.appendChild(c);
        copies.push(c);
      }
      cards = Array.prototype.slice.call(track.querySelectorAll('.l-hubstats__stat'));
      mirror();
      go(index, false);
    }

    // Translate so card i's left edge sits on the title's left edge, and make it the active card
    var title = document.querySelector('#numbers-title');
    function go(i, animate) {
      var card = cards[i];
      if (!card) return;
      var edge = title ? title.getBoundingClientRect().left - marq.getBoundingClientRect().left : 0;
      var x = edge - card.offsetLeft;
      track.style.transition = animate ? 'transform ' + MOVE + 'ms ' + EASE : 'none';
      track.style.transform = 'translate3d(' + x + 'px, 0, 0)';
      cards.forEach(function (c) {
        if (c === card) return;
        if (!animate) c.classList.add('is-instant');
        c.classList.remove('is-active');
      });
      if (!animate) card.classList.add('is-instant');
      card.classList.add('is-active');
      if (!animate) requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          cards.forEach(function (c) { c.classList.remove('is-instant'); });
        });
      });
      index = i;
    }

    function next() {
      timer = 0;
      if (!visible || reduce.matches) return;
      go(index + 1, true);
      setTimeout(function () {
        if (index >= count * 2) go(index - count, false); // same picture, one row back
        schedule();
      }, MOVE);
    }
    function schedule() {
      clearTimeout(timer);
      timer = visible && !reduce.matches ? setTimeout(next, HOLD) : 0;
    }

    // Copies show what the original shows: same data-played state, same figures while they count
    function mirror() {
      var played = row.hasAttribute('data-played');
      var figs = row.querySelectorAll('.l-hubstats__figure');
      copies.forEach(function (c) {
        c.toggleAttribute('data-played', played);
        c.querySelectorAll('.l-hubstats__figure').forEach(function (f, i) {
          if (figs[i] && f.innerHTML !== figs[i].innerHTML) f.innerHTML = figs[i].innerHTML;
        });
      });
    }
    var until = 0;
    function follow() {
      mirror();
      if (performance.now() < until) requestAnimationFrame(follow);
    }
    new MutationObserver(function () {
      until = performance.now() + 2500; // the count-up runs ~1.5s
      follow();
    }).observe(row, { attributes: true, attributeFilter: ['data-played'] });

    build();
    var t;
    addEventListener('resize', function () { clearTimeout(t); t = setTimeout(build, 200); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { lastW = 0; build(); });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) {
        visible = !!(e[0] && e[0].isIntersecting);
        if (visible) { if (!timer) schedule(); }
        else { clearTimeout(timer); timer = 0; }
      }).observe(marq);
    } else {
      visible = true;
      schedule();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
