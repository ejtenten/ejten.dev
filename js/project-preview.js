(() => {
  const projects = [...document.querySelectorAll('.project:has(.project__preview)')];
  if (!projects.length) return;

  const desktop = matchMedia('(min-width: 48rem) and (hover: hover)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const viewportMargin = 28;
  const stiffness = 100;
  const damping = 12;
  let project;
  let preview;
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
    const placeAbove = row.top > clientHeight - row.bottom;
    const cursor = reducedMotion.matches ? null : pointer;

    // Keep the entire row readable while following the cursor.
    const left = cursor ? cursor.x + 18 : row.right - width - 12;
    const top = placeAbove
      ? row.top - height - 16 - (cursor ? (row.bottom - cursor.y) / 2 : 0)
      : row.bottom + 16 + (cursor ? (cursor.y - row.top) / 2 : 0);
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

  function hidePreview() {
    if (!project) return;
    stopGlide();
    project.removeAttribute('data-preview-active');
    project = null;
    preview = null;
    pointer = null;
  }

  function updatePlacement() {
    if (project && desktop.matches) positionPreview();
  }

  function revealPreview(row, cursor = null) {
    if (!desktop.matches) return;

    if (row !== project) {
      hidePreview();
      project = row;
      preview = row.querySelector('.project__preview');
      project.setAttribute('data-preview-active', '');
    }
    pointer = cursor;
    positionPreview();
  }

  function followPointer(event) {
    if (event.currentTarget !== project || event.pointerType !== 'mouse' || reducedMotion.matches) return;

    const { clientX: x, clientY: y } = event;
    if (pointer?.x === x && pointer.y === y) return;

    pointer = { x, y };
    positionPreview(true);
  }

  projects.forEach((row) => {
    row.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') revealPreview(row, { x: event.clientX, y: event.clientY });
    });
    row.addEventListener('pointermove', followPointer);
    row.addEventListener('pointerleave', () => {
      if (row !== project) return;
      if (row.matches(':focus-visible')) revealPreview(row);
      else hidePreview();
    });
    row.addEventListener('focus', () => {
      if (row.matches(':focus-visible')) revealPreview(row);
    });
    row.addEventListener('blur', () => {
      if (row === project && !row.matches(':hover')) hidePreview();
    });
  });

  window.addEventListener('resize', updatePlacement);
  window.addEventListener('scroll', updatePlacement, { passive: true });
  desktop.addEventListener('change', () => {
    if (!desktop.matches) return hidePreview();
    const row = projects.find((item) => item.matches(':hover, :focus-visible'));
    if (row) revealPreview(row);
  });
  reducedMotion.addEventListener('change', updatePlacement);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hidePreview();
  });
})();
