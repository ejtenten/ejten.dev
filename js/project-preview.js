(() => {
  const project = document.querySelector('.project');
  const preview = project.querySelector('.project__preview');
  const desktop = matchMedia('(min-width: 48rem) and (hover: hover)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const viewportMargin = 28;
  const stiffness = 100;
  const damping = 12;
  let pointer;
  let target;
  let position;
  let velocityX = 0;
  let velocityY = 0;
  let frameId = 0;
  let previousFrame = 0;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(value, max));
  }

  function paintPreview() {
    const tilt = -2 + clamp(velocityX / 155, -5, 5);
    preview.style.setProperty('--preview-x', `${position.x}px`);
    preview.style.setProperty('--preview-y', `${position.y}px`);
    preview.style.setProperty('--preview-tilt', `${tilt}deg`);
  }

  function stopGlide() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    previousFrame = 0;
    velocityX = 0;
    velocityY = 0;
  }

  function settlePreview() {
    stopGlide();
    position = { x: target.x, y: target.y };
    paintPreview();
  }

  function glide(time) {
    // Cap the time step so dropped frames do not destabilize the spring.
    const seconds = previousFrame ? Math.min((time - previousFrame) / 1000, 1 / 30) : 1 / 60;
    previousFrame = time;

    const deltaX = target.x - position.x;
    const deltaY = target.y - position.y;
    if (Math.hypot(deltaX, deltaY) < .5 && Math.hypot(velocityX, velocityY) < 3) {
      settlePreview();
      return;
    }

    velocityX += (deltaX * stiffness - velocityX * damping) * seconds;
    velocityY += (deltaY * stiffness - velocityY * damping) * seconds;
    const nextX = position.x + velocityX * seconds;
    const nextY = position.y + velocityY * seconds;
    position = {
      x: clamp(nextX, viewportMargin, target.maxX),
      y: clamp(nextY, viewportMargin, target.maxY),
    };
    if (position.x !== nextX) velocityX = 0;
    if (position.y !== nextY) velocityY = 0;

    paintPreview();
    frameId = requestAnimationFrame(glide);
  }

  function positionPreview(animate = false) {
    const row = project.getBoundingClientRect();
    preview.style.setProperty('--preview-width', `${row.width * .7}px`);
    const scale = Number(getComputedStyle(preview).getPropertyValue('--intro-scale'));
    const width = preview.offsetWidth * scale;
    const height = preview.offsetHeight * scale;
    const { clientWidth, clientHeight } = document.documentElement;
    const defaultTop = row.top + 24;
    const roomBelow = clientHeight - defaultTop;
    const placeAbove = height + viewportMargin > roomBelow && row.top > roomBelow;
    const cursor = reducedMotion.matches ? null : pointer;

    const left = cursor ? cursor.x + 18 : row.right - width - 12;
    const top = cursor
      ? cursor.y + (placeAbove ? -height - 16 : 14)
      : defaultTop - (placeAbove ? height : 0);
    const maxX = clientWidth - width - viewportMargin;
    const maxY = clientHeight - height - viewportMargin;
    target = {
      x: clamp(left, viewportMargin, maxX),
      y: clamp(top, viewportMargin, maxY),
      maxX,
      maxY,
    };

    if (animate && position) {
      if (!frameId) frameId = requestAnimationFrame(glide);
      return;
    }

    settlePreview();
  }

  function previewIsActive() {
    return desktop.matches
      && project.matches(':hover, :focus-visible')
      && !project.hasAttribute('data-preview-dismissed');
  }

  function updatePlacement() {
    if (previewIsActive()) positionPreview();
  }

  function revealPreview(event) {
    if (!desktop.matches) return;

    project.removeAttribute('data-preview-dismissed');
    pointer = event.type === 'pointerenter' && event.pointerType === 'mouse'
      ? { x: event.clientX, y: event.clientY }
      : null;
    positionPreview();
  }

  function followPointer(event) {
    if (event.pointerType !== 'mouse' || reducedMotion.matches || !previewIsActive()) return;

    const { clientX: x, clientY: y } = event;
    if (pointer?.x === x && pointer.y === y) return;

    pointer = { x, y };
    positionPreview(true);
  }

  project.addEventListener('pointerenter', revealPreview);
  project.addEventListener('pointermove', followPointer);
  project.addEventListener('pointerleave', () => {
    pointer = null;
    updatePlacement();
  });
  project.addEventListener('focus', (event) => {
    if (project.matches(':focus-visible')) revealPreview(event);
  });
  window.addEventListener('resize', updatePlacement);
  window.addEventListener('scroll', updatePlacement, { passive: true });
  desktop.addEventListener('change', updatePlacement);
  reducedMotion.addEventListener('change', updatePlacement);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && previewIsActive()) {
      stopGlide();
      project.setAttribute('data-preview-dismissed', '');
    }
  });
})();
