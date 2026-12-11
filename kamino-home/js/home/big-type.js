/* Big type is medium weight.
   Any text whose computed font-size is over 32px gets data-big-type, and
   home-tweaks.css sets those to font-weight 500. Sizes are fluid (clamp),
   so this re-checks on resize and when sections add text. The signature
   display face (MD Thermochrome) is left alone. */
(function () {
  var LIMIT = 32;
  var SKIP_FAMILY = /Thermochrome/i;

  function hasOwnText(el) {
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3 && n.textContent.trim()) return true;
    }
    return false;
  }

  function scan() {
    var els = document.body.querySelectorAll('*');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest('svg, script, style')) continue;
      if (!hasOwnText(el)) { el.removeAttribute('data-big-type'); continue; }
      var cs = getComputedStyle(el);
      var big = parseFloat(cs.fontSize) > LIMIT && !SKIP_FAMILY.test(cs.fontFamily);
      if (big) el.setAttribute('data-big-type', '');
      else el.removeAttribute('data-big-type');
    }
  }

  var t;
  function later() { clearTimeout(t); t = setTimeout(scan, 150); }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan);
  else scan();
  window.addEventListener('load', scan);
  window.addEventListener('resize', later);
  new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].addedNodes.length) { later(); return; }
    }
  }).observe(document.body, { childList: true, subtree: true });
})();
