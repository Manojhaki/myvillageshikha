// The original trail coordinates stay on the ground plane: x is east, y is south.
// Heights are in the same world units and increase upwards.
export function groundHeight(x, y) {
  const northernBench = 21 * (1 + Math.tanh((650 - y) / 240));
  const cedarX = (x - 280) / 212;
  const cedarY = (y - 463) / 218;
  const cedarRise = 72 * Math.exp(-cedarX * cedarX - cedarY * cedarY);
  const rolling = 6 * Math.sin(x / 145 + y / 210) + 4 * Math.cos(y / 125 - x / 330);
  return 14 + northernBench + cedarRise + rolling;
}

const pitch = 31 * Math.PI / 180;
const sinPitch = Math.sin(pitch);
const cosPitch = Math.cos(pitch);
const halfFieldOfView = 31 * Math.PI / 180;
// Bounds on the analytic surface above, including the parts outside the playable trail.
const lowestGround = 4;
const highestGround = 138;

export function createTerraceCamera(surfaceHeight = groundHeight) {
  let tracking = false;
  let focusX = 0, focusY = 0;
  let eyeY = 0, eyeHeight = 0;
  let centerX = 0, centerY = 0, focalLength = 1;

  function snap() { tracking = false; }

  function update(player, viewportWidth, viewportHeight, dt = 0, reducedMotion = false, basin = null, reveal = 0) {
    const width = Math.max(1, viewportWidth), height = Math.max(1, viewportHeight);
    const follow = tracking && !reducedMotion ? -Math.expm1(-7 * Math.max(0, dt)) : 1;
    // As the last channel fills, share the frame between Maya on the bank and the pool.
    const dy = basin ? basin.y - player.y : 0;
    let shotX = player.x, shotWidth = 1;
    if (basin && reveal > 0) {
      const west = Math.min(player.x-24,basin.x-basin.radiusX-10);
      const east = Math.max(player.x+24,basin.x+basin.radiusX+10);
      shotX = (west + east) / 2;
      shotWidth = east - west;
    }
    const lead = reducedMotion || !tracking || basin&&reveal>0 ? 0 : .117;
    focusX += (player.x + (player.vx??0)*lead + (shotX-player.x)*reveal - focusX) * follow;
    focusY += (player.y + (player.vy??0)*lead + dy * reveal * .55 - focusY) * follow;
    tracking = true;

    centerX = width * .5;
    centerY = height * .56;
    focalLength = height / (2 * Math.tan(halfFieldOfView));
    const framing = Math.min(2.28, Math.max(1.54, 1.74 + (width - 390) * .00073));
    const landscapeFit = Math.min(1, Math.max(.62, height / 540));
    const playerScale = framing * landscapeFit;
    const basinScale = Math.min(playerScale, width * .88 / shotWidth, height / (Math.abs(dy) + 190));
    const distance = focalLength / (playerScale + (basinScale - playerScale) * reveal);
    eyeY = focusY + distance * cosPitch;
    eyeHeight = surfaceHeight(focusX, focusY) + distance * sinPitch;
  }

  function project(x, y, height = surfaceHeight(x, y)) {
    const south = y - eyeY, up = height - eyeHeight;
    const depth = -cosPitch * south - sinPitch * up;
    // A caller can clip a primitive using its signed depth before drawing it.
    const scale = focalLength / Math.max(1, depth);
    return {
      x: centerX + (x - focusX) * scale,
      y: centerY + (sinPitch * south - cosPitch * up) * scale,
      depth, scale,
    };
  }

  function unproject(screenX, screenY) {
    const right = (screenX - centerX) / focalLength;
    // An offscreen drag beyond the horizon still resolves to distant ground.
    const down = Math.max((screenY - centerY) / focalLength, -.99 * Math.tan(pitch));
    const south = -cosPitch + down * sinPitch;
    const up = -sinPitch - down * cosPitch;
    const first = Math.max(0, (highestGround - eyeHeight) / up);
    const last = (lowestGround - eyeHeight) / up;
    const aboveGround = depth => eyeHeight + depth * up
      - surfaceHeight(focusX + right * depth, eyeY + south * depth);

    // Select the first crossing of the ray, including where a ridge hides its far side.
    let near = first, far = last;
    for (let step = 1; step <= 24; step++) {
      far = first + (last - first) * step / 24;
      if (aboveGround(far) <= 0) break;
      near = far;
    }
    for (let step = 0; step < 20; step++) {
      const middle = (near + far) / 2;
      if (aboveGround(middle) > 0) near = middle;
      else far = middle;
    }
    const depth = (near + far) / 2;
    return { x: focusX + right * depth, y: eyeY + south * depth };
  }

  function view() {
    return { eyeX: focusX, eyeY, eyeHeight, centerX, centerY, focalLength, sinPitch, cosPitch };
  }

  return { update, project, unproject, snap, view, groundHeight: surfaceHeight };
}
