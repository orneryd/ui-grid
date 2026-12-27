interface TouchPanState {
  id: number;
  x: number;
  y: number;
  left: number;
  top: number;
  previousX: number;
  previousY: number;
  time: number;
  velocityX: number;
  velocityY: number;
  moved: boolean;
}

/** iPadOS may present a desktop user agent while still using iOS touch scrolling. */
export function needsTouchPan(
  userAgent: string,
  platform: string,
  maxTouchPoints: number,
): boolean {
  return /iPad|iPhone|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
}

/** Allow pinch zoom while driving one-finger scrolling for the iOS overflow viewport. */
export function bindTouchPan(view: HTMLElement): () => void {
  const previousAction = view.style.touchAction;
  view.style.touchAction = 'pinch-zoom';
  let state: TouchPanState | undefined;
  let animation: number | undefined;

  const stopAnimation = () => {
    if (animation !== undefined) cancelAnimationFrame(animation);
    animation = undefined;
  };
  const start = (event: TouchEvent) => {
    stopAnimation();
    if (event.touches.length !== 1) {
      state = undefined;
      return;
    }
    const touch = event.touches[0];
    state = {
      id: touch.identifier,
      x: touch.clientX,
      y: touch.clientY,
      left: view.scrollLeft,
      top: view.scrollTop,
      previousX: touch.clientX,
      previousY: touch.clientY,
      time: performance.now(),
      velocityX: 0,
      velocityY: 0,
      moved: false,
    };
  };
  const move = (event: TouchEvent) => {
    if (!state) return;
    if (event.touches.length !== 1) {
      state = undefined;
      return;
    }
    const touch = Array.from(event.changedTouches).find((value) => value.identifier === state!.id);
    if (!touch) return;
    const dx = touch.clientX - state.x;
    const dy = touch.clientY - state.y;
    if (!state.moved && Math.hypot(dx, dy) < 5) return;
    state.moved = true;
    if (event.cancelable) event.preventDefault();
    const now = performance.now();
    const elapsed = Math.max(1, now - state.time);
    state.velocityX = (state.previousX - touch.clientX) / elapsed;
    state.velocityY = (state.previousY - touch.clientY) / elapsed;
    state.previousX = touch.clientX;
    state.previousY = touch.clientY;
    state.time = now;
    view.scrollLeft = state.left - dx;
    view.scrollTop = state.top - dy;
  };
  const end = (event: TouchEvent) => {
    if (!state || !Array.from(event.changedTouches).some((touch) => touch.identifier === state!.id))
      return;
    const ended = state;
    state = undefined;
    if (!ended.moved || event.type === 'touchcancel' || performance.now() - ended.time > 100)
      return;
    let velocityX = Math.max(-2, Math.min(2, ended.velocityX));
    let velocityY = Math.max(-2, Math.min(2, ended.velocityY));
    let last = performance.now();
    const tick = (now: number) => {
      const elapsed = Math.min(32, now - last);
      last = now;
      const left = view.scrollLeft;
      const top = view.scrollTop;
      view.scrollLeft += velocityX * elapsed;
      view.scrollTop += velocityY * elapsed;
      if (view.scrollLeft === left) velocityX = 0;
      if (view.scrollTop === top) velocityY = 0;
      const friction = Math.pow(0.94, elapsed / 16);
      velocityX *= friction;
      velocityY *= friction;
      animation =
        Math.max(Math.abs(velocityX), Math.abs(velocityY)) > 0.02
          ? requestAnimationFrame(tick)
          : undefined;
    };
    animation = requestAnimationFrame(tick);
  };
  view.addEventListener('touchstart', start, { passive: true });
  view.addEventListener('touchmove', move, { passive: false });
  view.addEventListener('touchend', end, { passive: true });
  view.addEventListener('touchcancel', end, { passive: true });
  return () => {
    stopAnimation();
    state = undefined;
    view.style.touchAction = previousAction;
    view.removeEventListener('touchstart', start);
    view.removeEventListener('touchmove', move);
    view.removeEventListener('touchend', end);
    view.removeEventListener('touchcancel', end);
  };
}
