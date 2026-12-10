// The illustrated cover uses an eight-pose strip of the original paper fox.
const CELL_WIDTH = 244;
const beats = [
  [0, 0], [.14, 1], [.24, 2], [.31, 3], [.42, 4], [.54, 5],
  [1.04, 6], [1.22, 7], [1.43, 0],
];
export const LISTEN_DURATION = beats[beats.length - 1][0];

export function listeningFrame(elapsed, reducedMotion) {
  if (reducedMotion) return 6;
  let frame = 0;
  for (const [time, pose] of beats) {
    if (time > elapsed) break;
    frame = pose;
  }
  return frame;
}

export async function animateCoverCub(strip) {
  const cover = strip.closest('#cover');
  const poster = cover.querySelector('.cub-poster');
  const sheet = new Image();
  sheet.src = strip.getAttribute('href');
  try { await sheet.decode(); } catch { return; }
  strip.style.visibility = 'visible';
  poster.style.visibility = 'hidden';
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const keyframes = beats.map(([time, frame]) => ({
    transform: 'translateX(' + -frame * CELL_WIDTH + 'px)',
    offset: time / LISTEN_DURATION,
    easing: 'steps(1, end)',
  }));
  let animation;
  function present() {
    animation?.cancel();
    if (cover.hidden) return;
    if (preference.matches) {
      strip.style.transform = 'translateX(' + -listeningFrame(0, true) * CELL_WIDTH + 'px)';
      return;
    }
    strip.style.transform = '';
    animation = strip.animate(keyframes, { duration: LISTEN_DURATION * 1000, delay: 420, fill: 'both' });
  }
  new MutationObserver(present).observe(cover, {attributes: true, attributeFilter: ['hidden']});
  preference.addEventListener('change', present);
  present();
}
