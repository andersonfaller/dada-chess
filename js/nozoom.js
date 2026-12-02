// Keep the page at 1:1 on touch devices. iOS Safari ignores user-scalable=no, so a
// stray double tap would zoom in — and since the game blocks touch gestures (for
// dragging pieces), pinching back out would then be impossible. So: never let it
// zoom, and if it ever does, put it back.
const DOUBLE_TAP_MS = 350;
let lastTouchEnd = 0;

const block = (e) => e.preventDefault();

export function lockZoom() {
  // Safari's own pinch gestures
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, block, { passive: false });
  document.addEventListener('dblclick', block, { passive: false });

  // two-finger moves
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1 || (window.visualViewport && window.visualViewport.scale > 1.01)) e.preventDefault();
    },
    { passive: false },
  );

  // a second tap right after the first must not become a double-tap zoom
  document.addEventListener(
    'touchend',
    (e) => {
      const now = e.timeStamp || performance.now();
      if (now - lastTouchEnd < DOUBLE_TAP_MS && e.changedTouches.length === 1) {
        e.preventDefault();
        // preventDefault also swallows the click, so deliver it ourselves
        const btn = e.target instanceof Element && e.target.closest('button');
        if (btn && !btn.disabled) btn.click();
      }
      lastTouchEnd = now;
    },
    { passive: false },
  );

  // if the page got zoomed anyway (e.g. an accessibility gesture), zoom it back
  const vv = window.visualViewport;
  if (vv) {
    let t = 0;
    vv.addEventListener('resize', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        if (vv.scale > 1.01) resetZoom();
      }, 120);
    });
  }
}

export function resetZoom() {
  const meta = document.querySelector('meta[name="viewport"]');
  if (!meta) return;
  const base = meta.getAttribute('content');
  // changing the viewport tag makes Safari re-apply its scale limits
  meta.setAttribute('content', `${base}, minimum-scale=1`);
  setTimeout(() => meta.setAttribute('content', base), 350);
}
