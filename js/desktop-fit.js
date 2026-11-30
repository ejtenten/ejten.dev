(() => {
  if (!CSS.supports('zoom', '0.5')) return;

  const page = document.documentElement;
  const intro = document.querySelector('.intro');
  const scaleProperty = '--intro-scale';

  function fitsViewport() {
    const { innerHeight, innerWidth } = window;
    return page.clientWidth === innerWidth
      && page.scrollHeight <= innerHeight
      && intro.getBoundingClientRect().height <= innerHeight;
  }

  function fitDesktop() {
    intro.style.removeProperty(scaleProperty);
    // The desktop media query defines the scale property.
    const desktopScale = getComputedStyle(intro).getPropertyValue(scaleProperty);
    if (!desktopScale || !window.innerHeight || fitsViewport()) return;

    // Keep the full viewport width during measurement so a scrollbar can't change line wraps.
    const overflow = page.style.overflow;
    page.style.overflow = 'hidden';
    try {
      let fittingScale = 0;
      let overflowingScale = 1;
      // Find the largest scale that fits to within 1/256 of the original size.
      for (let step = 0; step < 8; step++) {
        const scale = (fittingScale + overflowingScale) / 2;
        intro.style.setProperty(scaleProperty, scale);
        if (fitsViewport()) fittingScale = scale;
        else overflowingScale = scale;
      }
      intro.style.setProperty(scaleProperty, fittingScale || overflowingScale);
    } finally {
      page.style.overflow = overflow;
    }
  }

  window.addEventListener('resize', fitDesktop);
  document.fonts.ready.then(fitDesktop);
  new ResizeObserver(() => {
    if (!fitsViewport()) fitDesktop();
  }).observe(intro);
  fitDesktop();
})();
