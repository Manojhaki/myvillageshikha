const directions = new Map([
  ['KeyW', [0, -1]], ['ArrowUp', [0, -1]],
  ['KeyS', [0, 1]], ['ArrowDown', [0, 1]],
  ['KeyA', [-1, 0]], ['ArrowLeft', [-1, 0]],
  ['KeyD', [1, 0]], ['ArrowRight', [1, 0]],
]);

function limitMove(x, y) {
  const length = Math.max(1, Math.hypot(x, y));
  return { x: x / length, y: y / length };
}

export function bindControls({ surface, stick, knob, pulseButton, powerButton, onPower, isPlaying, onPulse, onPause, onMap, onSound, getPlayerScreen, getMouseMove }) {
  const keys = new Set();
  let stickId = null;
  let stickMove = { x: 0, y: 0 };
  let mouse = null;

  function placeKnob(x, y) {
    knob.style.translate = `${x}px ${y}px`;
  }

  function updateStick(event) {
    const box = stick.getBoundingClientRect();
    const thumb = knob.getBoundingClientRect();
    const travel = Math.max(1, (Math.min(box.width, box.height) - Math.min(thumb.width, thumb.height)) / 2);
    const x = (event.clientX - box.left - box.width / 2) / travel;
    const y = (event.clientY - box.top - box.height / 2) / travel;
    const move = limitMove(x, y);
    placeKnob(move.x * travel, move.y * travel);
    stickMove = Math.hypot(x, y) < 0.10 ? { x: 0, y: 0 } : move;
  }

  function releaseStick() {
    const id = stickId;
    stickId = null;
    stickMove = { x: 0, y: 0 };
    placeKnob(0, 0);
    stick.classList.remove('engaged');
    if (id !== null && stick.hasPointerCapture(id)) stick.releasePointerCapture(id);
  }

  function releaseMouse() {
    const id = mouse?.id;
    mouse = null;
    if (id !== undefined && surface.hasPointerCapture(id)) surface.releasePointerCapture(id);
  }

  function reset() {
    keys.clear();
    releaseStick();
    releaseMouse();
  }

  function readMove() {
    if (!isPlaying()) return { x: 0, y: 0 };
    if (keys.size) {
      let x = 0, y = 0;
      for (const key of keys) {
        const [dx, dy] = directions.get(key);
        x += dx;
        y += dy;
      }
      return limitMove(Math.sign(x), Math.sign(y));
    }
    if (stickId !== null) return stickMove;
    if (!mouse) return { x: 0, y: 0 };
    let center = getPlayerScreen?.();
    if (!center) {
      const rect = surface.getBoundingClientRect();
      center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    const dx = mouse.x - center.x, dy = mouse.y - center.y;
    if (Math.hypot(dx, dy) < 5) return { x: 0, y: 0 };
    return getMouseMove?.(dx,dy) ?? limitMove(dx / 40, dy / 40);
  }

  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
    if (event.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
    const key = event.code;
    if (directions.has(key)) {
      if (!isPlaying()) return;
      event.preventDefault();
      keys.add(key);
      return;
    }
    if(key==='KeyE' && isPlaying()) {
      event.preventDefault();
      if(!event.repeat)onPower();
    } else if (key === 'Space') {
      if (!isPlaying() || event.target.closest?.('button, a[href], [role="button"]')) return;
      event.preventDefault();
      if (!event.repeat) onPulse();
    } else if (key === 'Escape' || key === 'KeyM' || key === 'KeyV') {
      event.preventDefault();
      if (event.repeat) return;
      if (key === 'KeyV') { onSound(); return; }
      reset();
      if (key === 'Escape') onPause();
      else onMap();
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.code));

  stick.addEventListener('pointerdown', event => {
    if (!isPlaying() || stickId !== null || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    stickId = event.pointerId;
    stick.setPointerCapture(stickId);
    stick.classList.add('engaged');
    updateStick(event);
  });
  stick.addEventListener('pointermove', event => {
    if (event.pointerId === stickId) updateStick(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stick.addEventListener(type, event => { if (event.pointerId === stickId) releaseStick(); });
    surface.addEventListener(type, event => { if (event.pointerId === mouse?.id) releaseMouse(); });
  }

  surface.addEventListener('pointerdown', event => {
    if (!isPlaying() || event.pointerType === 'touch' || event.button !== 0 || mouse) return;
    if (event.target.closest?.('button, a[href], [role="button"]')) return;
    event.preventDefault();
    surface.focus({ preventScroll: true });
    mouse = { id: event.pointerId, x: event.clientX, y: event.clientY };
    surface.setPointerCapture(mouse.id);
  });
  surface.addEventListener('pointermove', event => {
    if (event.pointerId !== mouse?.id) return;
    if ((event.buttons & 1) === 0) { releaseMouse(); return; }
    mouse.x = event.clientX;
    mouse.y = event.clientY;
  });

  // A second thumb can pulse while the first holds the stick. Native button
  // clicks still support keyboard and assistive technology activation.
  for(const [button,activate] of [[pulseButton,onPulse],[powerButton,onPower]]) {
    button.addEventListener('pointerdown', event => {
      if (!isPlaying() || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      activate();
    });
    button.addEventListener('click', event => {
      if (event.detail === 0 && isPlaying()) activate();
    });
  }

  function pauseOnLeave() {
    reset();
    if (isPlaying()) onPause();
  }
  window.addEventListener('blur', pauseOnLeave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseOnLeave(); });
  return { readMove, reset };
}
