import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTerraceCamera, groundHeight } from '../docs/game/terrace-camera.js';
import { springGroundHeight } from '../docs/game/chapter-elevation.js';
import { createTerraceWorld } from '../docs/game/terrace-world.js';
import { createTerraceScene } from '../docs/game/terrace-scene.js';
import { terraceCues } from '../docs/game/terrace-actors.js';
import { createTrailCharacters } from '../docs/game/trail-characters.js';
import { CEDAR_TRUNK, CHAPTERS, WORLD } from '../docs/game/chapters.js';
import {
  HOME, LANDMARKS, LANTERN_RADIUS, PULSE_COOLDOWN, PULSE_DURATION, ROUTES, STUDY_RADIUS, OUTLET_RADIUS,
  BASIN_BEAT_DURATION, chapterHint, isWalkable, lanternAction, newGame, objective, skipFinale, stepGame, waypoint,
} from '../docs/game/trail.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const tick = 1 / 30;
const terrainFor = chapter => chapter === 3 ? springGroundHeight : groundHeight;

function cuesAt(game, point) {
  const camera = createTerraceCamera(terrainFor(game.chapter));
  camera.update(point, 390, 844);
  // Suppress unrelated guide arrows and the lantern mote when checking a site.
  const jobs = terraceCues(game, camera, true, null, null);
  for (const { depth, bounds } of jobs) {
    assert.ok(Number.isFinite(depth) && depth > 0);
    assert.ok([bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite));
    assert.ok(bounds.width > 0 && bounds.height > 0);
  }
  return { jobs, feet: camera.project(point.x, point.y) };
}

// A playable character must occupy all three axes in both rendering paths.
// Chapter 2 swaps Maya's held lantern for an open sketchbook during study.
for (const software of [false, true]) {
  const camera = createTerraceCamera();
  const cast = createTrailCharacters();
  const trail = newGame(1);
  camera.update(trail.player, 390, 844);
  const actors = cast(trail, camera, tick, true, software);
  assert.equal(actors.length, 4);
  for (const actor of actors) {
    assert.ok(actor.count > 0 && actor.count % 3 === 0);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < actor.count * 3; i++) {
      const axis = i % 3, value = actor.positions[i];
      assert.ok(Number.isFinite(value) && Number.isFinite(actor.normals[i]));
      assert.ok(actor.colors[i] >= 0 && actor.colors[i] <= 1);
      min[axis] = Math.min(min[axis], value);
      max[axis] = Math.max(max[axis], value);
    }
    assert.ok(max.every((upper, axis) => upper - min[axis] > 5));
  }
  assert.ok(actors[0].emitter.z > actors[0].anchor.z);
  const study = newGame(2);
  study.sites[0].status = 'studying';
  assert.equal(cast(study, camera, tick, true, software)[0].emitter, null);
  study.sites[0].status = 'done';
  assert.ok(cast(study, camera, tick, true, software)[0].emitter);
  const springRun = newGame(3);
  const springCamera = createTerraceCamera(springGroundHeight);
  for (const site of [springRun.level.start, ...springRun.sites]) {
    Object.assign(springRun.player, { x: site.x, y: site.y });
    springCamera.update(springRun.player, 390, 844, tick, true);
    const [maya] = cast(springRun, springCamera, tick, true, software);
    assert.equal(maya.anchor.z, springGroundHeight(site.x, site.y), 'Maya stands on the active chapter terrain');
  }
}

// A projected click on either side of a slope must resolve to the same
// walkable ground that keyboard and touch movement use.
for (const [width, height] of [[390, 844], [844, 390], [1280, 720]]) {
  for (const level of CHAPTERS) {
    const heightAt = terrainFor(level.id);
    const camera = createTerraceCamera(heightAt);
    for (const spot of [level.start, ...level.landmarks, level.exit]) {
      camera.snap();
      camera.update(spot, width, height);
      const feet = camera.project(spot.x, spot.y);
      assert.deepEqual(feet, camera.project(spot.x, spot.y, heightAt(spot.x, spot.y)));
      assert.ok(feet.x > 0 && feet.x < width && feet.y > 0 && feet.y < height);
      assert.ok(camera.project(spot.x, spot.y, heightAt(spot.x, spot.y) + 45).y < feet.y);
      for (const [dx,dy] of [[-24,-12],[16,21]]) {
        const x = spot.x + dx, y = spot.y + dy;
        const screen = camera.project(x, y);
        assert.ok(distance(camera.unproject(screen.x, screen.y), {x,y}) < .01);
      }
    }
  }
}
assert.ok(groundHeight(LANDMARKS[0].x, LANDMARKS[0].y) > groundHeight(HOME.x, HOME.y));
assert.equal(isWalkable(CEDAR_TRUNK.x, CEDAR_TRUNK.y), false);
const behindCedar = newGame(1);
Object.assign(behindCedar.player, {x:CEDAR_TRUNK.x-15, y:CEDAR_TRUNK.y});
stepGame(behindCedar, 1, 0, .2);
assert.ok(behindCedar.player.x <= CEDAR_TRUNK.x-CEDAR_TRUNK.radius+.001);
assert.ok(isWalkable(behindCedar.player.x, behindCedar.player.y));
Object.assign(behindCedar.player, {x:CEDAR_TRUNK.x+70, y:CEDAR_TRUNK.y});
const follower = behindCedar.cubs[0];
Object.assign(follower, {x:CEDAR_TRUNK.x-32, y:CEDAR_TRUNK.y, status:'following'});
for (let i=0; i<90; i++) {
  stepGame(behindCedar, 0, 0, tick);
  assert.ok(isWalkable(follower.x, follower.y));
}
assert.ok(follower.x > CEDAR_TRUNK.x + CEDAR_TRUNK.radius, 'the cub finds its way around the trunk');
function coversGroundPoint({ points }, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i], [bx, by] = points[j];
    if ((ay > y) !== (by > y) && x < ax + (y - ay) * (bx - ax) / (by - ay)) inside = !inside;
  }
  return inside;
}
for (const level of CHAPTERS) {
  const world = createTerraceWorld(level.id);
  const { ground, props } = world;
  for (const faces of [ground, props]) {
    assert.ok(faces.length > 0);
    for (const { points, color } of faces) {
      assert.match(color, /^#[\da-f]{6}$/i);
      assert.ok(points.length >= 3 && points.every(p => p.length === 3 && p.every(Number.isFinite)));
    }
  }
  const heightAt = terrainFor(level.id);
  for (const face of ground.filter(face => !face.layer)) {
    for (const [x, y, z] of face.points) {
      if (x > 0 && x < WORLD.width && y > 0 && y < WORLD.height) {
        assert.ok(Math.abs(z - heightAt(x, y)) < .001, 'the playable ground mesh matches the terrain used for movement');
      }
    }
  }
  for (const spot of [level.start, ...level.landmarks]) {
    assert.equal((world.groundHeight ?? groundHeight)(spot.x, spot.y), heightAt(spot.x, spot.y));
  }
  // The route that collision and guidance follow must also be visible on the mesh.
  const markings = ground.filter(face => face.layer > 0);
  for (const route of level.routes) {
    for (let i = 1; i < route.length; i++) {
      const x = (route[i - 1].x + route[i].x) / 2, y = (route[i - 1].y + route[i].y) / 2;
      assert.ok(markings.some(face => coversGroundPoint(face, x, y)),
        `Chapter ${level.id} has no modeled path at ${x}, ${y}`);
    }
  }
  for (const site of level.landmarks) {
    const hasLandmark = props.some(({ points }) => points.some(([x, y, z]) =>
      Math.hypot(x - site.x, y - site.y) < (level.trailRadius ?? 48) * 2 && z > heightAt(x, y) + 5));
    assert.ok(hasLandmark, `${site.name} is missing its raised landmark`);
  }
}

// The game constructs effect URLs at runtime, outside the HTML link check.
for (const name of ['fx-lantern', 'fx-water', 'fx-madal']) {
  const mp3 = readFileSync(new URL(`../docs/game/audio/${name}.mp3`, import.meta.url));
  assert.ok(mp3.length > 4 && (mp3.toString('ascii', 0, 3) === 'ID3' ||
    (mp3[0] === 0xff && (mp3[1] & 0xe0) === 0xe0)), `Missing playable MP3 for ${name}`);
}

// The button advertises only an action the lantern can perform, then keeps
// that verb visible while recharging even if the target changes state.
for (const [chapter, verb, radius] of [[1, 'Call cub', LANTERN_RADIUS], [2, 'Sketch', STUDY_RADIUS], [3, 'Open outlet', OUTLET_RADIUS]]) {
  const run = newGame(chapter);
  const target = chapter === 1 ? run.cubs[0] : run.sites[0];
  assert.equal(lanternAction(run), 'Shine');
  if (chapter > 1) {
    Object.assign(run.player, { x: run.sites[1].x, y: run.sites[1].y });
    assert.equal(lanternAction(run), 'Shine', 'a later site is still locked');
  }
  Object.assign(run.player, { x: target.x + radius + 1, y: target.y });
  assert.equal(lanternAction(run), 'Shine');
  run.player.x = target.x + radius - 0.1;
  assert.equal(lanternAction(run), verb);
  stepGame(run, 0, 0, 0, true);
  assert.equal(lanternAction(run), verb);
  assert.equal(run.cooldown, PULSE_COOLDOWN);
  Object.assign(run.player, run.level.start);
  stepGame(run, 0, 0, PULSE_COOLDOWN + tick);
  assert.equal(lanternAction(run), 'Shine');
}

// Every path on the map must be traversable, including the meadow shortcut.
for (const route of ROUTES) {
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i];
    for (let part = 0; part <= 10; part++) {
      assert.ok(isWalkable(a.x + (b.x - a.x) * part / 10, a.y + (b.y - a.y) * part / 10));
    }
  }
}
assert.ok(LANDMARKS.every(p => isWalkable(p.x, p.y)));
const wall = newGame();
stepGame(wall, 0, -1, 2);
assert.ok(isWalkable(wall.player.x, wall.player.y));
assert.ok(wall.player.y > 700, 'the village buildings stop a direct shortcut north');
assert.ok(!isWalkable(750, 665));

// Normalize diagonal input, and run the same walk through a quiet part
// of the trail with two different frame rates.
const slow = newGame(), fast = newGame(), straight = newGame();
for (let i = 0; i < 5; i++) stepGame(slow, -1, -1, 1 / 20);
for (let i = 0; i < 30; i++) stepGame(fast, -1, -1, 1 / 120);
stepGame(straight, -1, 0, 0.25);
assert.ok(distance(slow.player, fast.player) < 0.001);
assert.ok(Math.abs(distance(slow.player, HOME) - distance(straight.player, HOME)) < 0.001);

// A cub caught by the mist waits where it was frightened. A nearby pulse
// recovers it and suppresses the mist, but cannot be repeated during cooldown.
const rescue = newGame();
const cub = rescue.cubs[0], wisp = rescue.wisps[0];
Object.assign(rescue.player, { x: wisp.x, y: wisp.y });
Object.assign(cub, { x: wisp.x, y: wisp.y, status: 'following' });
stepGame(rescue, 0, 0, tick);
assert.equal(cub.status, 'scared');
assert.equal(objective(rescue).label, 'Call back the cub');
stepGame(rescue, 0, 0, 0, true);
assert.equal(cub.status, 'following');
assert.equal(rescue.pulse, PULSE_DURATION);
assert.equal(rescue.cooldown, PULSE_COOLDOWN);
assert.ok(wisp.dispelled > PULSE_COOLDOWN);
const second = rescue.cubs[1];
Object.assign(second, { x: rescue.player.x, y: rescue.player.y });
stepGame(rescue, 0, 0, tick, true);
assert.equal(second.status, 'lost');
assert.equal(rescue.cubs[2].status, 'lost');
stepGame(rescue, 0, 0, PULSE_COOLDOWN);
stepGame(rescue, 0, 0, 0, true);
assert.equal(second.status, 'following');
stepGame(rescue, 0, 0, 4);
assert.equal(wisp.dispelled, 0, 'mist eventually returns');

// Complete a fresh game from the actual start using only public direction
// and lantern inputs. Following the guidance must never lead into a dead end.
const game = newGame();
assert.equal(objective(game).label, 'Cedar Hollow');
const visited = new Set();
for (let frame = 0; frame < 30 * 180 && !game.finished; frame++) {
  const target = waypoint(game);
  assert.ok(isWalkable(target.x, target.y), 'guidance must point onto a trail');
  const length = distance(game.player, target);
  const stop = length < 5;
  const nearbyCub = game.cubs.some(c => ['scared', 'lost'].includes(c.status) && distance(c, game.player) < 92);
  const nearbyMist = game.cubs.some(c => c.status === 'following')
    && game.wisps.some(w => w.dispelled === 0 && distance(w, game.player) < LANTERN_RADIUS - 8);
  stepGame(game, stop ? 0 : (target.x - game.player.x) / length,
    stop ? 0 : (target.y - game.player.y) / length, tick, nearbyCub || nearbyMist);
  for (const c of game.cubs) {
    assert.ok(isWalkable(c.x, c.y));
    if (c.status === 'following') visited.add(c.place);
  }
}
assert.ok(game.finished, 'the three cubs must be deliverable using the marked paths');
assert.equal(visited.size, 3);
assert.ok(game.cubs.every(c => c.status === 'home'));
assert.ok(newGame().cubs.every(c => c.status === 'lost'), 'replay starts fresh');
console.log('Verified lantern trail travel, navigation, mist encounters, cooldown and a complete three-cub rescue.');

// Only a close, ordered observation becomes a journal entry. Moving away
// halfway through a sketch allows a retry without advancing to the next clue.
const study = newGame(2);
const [stump, fern] = study.sites;
stepGame(study, 0, 0, PULSE_COOLDOWN + tick, true);
assert.equal(stump.status, 'ready', 'a distant pulse cannot start an observation');
Object.assign(study.player, { x: fern.x, y: fern.y });
stepGame(study, 0, 0, PULSE_COOLDOWN + tick, true);
assert.equal(fern.status, 'waiting', 'the fern is not the first trail sign');
Object.assign(study.player, { x: stump.x, y: stump.y });
stepGame(study, 0, 0, 0.5, true);
assert.equal(stump.status, 'studying');
assert.ok(stump.progress > 0 && stump.progress < 1);
const studyCues = cuesAt(study, stump);
assert.ok(studyCues.jobs.some(({ ground, foot }) => !ground && foot.y < studyCues.feet.y &&
  distance(foot, studyCues.feet) < STUDY_RADIUS * studyCues.feet.scale),
  'a studying landmark must display a cue above the trail');
Object.assign(study.player, study.level.start);
stepGame(study, 0, 0, PULSE_COOLDOWN);
assert.equal(stump.status, 'ready');
assert.equal(stump.progress, 0);
assert.equal(study.progress, 0);
Object.assign(study.player, { x: stump.x, y: stump.y });
stepGame(study, 0, 0, 2, true);
assert.deepEqual(study.sites.map(s => s.status), ['done', 'ready', 'waiting']);

// The upstream release advances gradually. An unaccompanied stream waits
// for Maya, and a downstream outlet cannot skip the dry stretch between them.
const spring = newGame(3);
const [eye, gate] = spring.sites;
const elevation = ({ x, y }) => springGroundHeight(x, y);
const outlets = [...spring.sites, spring.level.basinSurface];
for (let i = 1; i < outlets.length; i++) {
  assert.ok(elevation(outlets[i]) < elevation(outlets[i - 1]), 'successive water outlets lead downhill to the basin');
}
for (const channel of spring.level.waterPaths) {
  let floor = elevation(channel[0]);
  for (let i = 1; i < channel.length; i++) {
    const a = channel[i - 1], b = channel[i];
    const steps = Math.ceil(distance(a, b) / 4);
    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      const z = springGroundHeight(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
      assert.ok(z <= floor + .01, 'the water cannot flow uphill within a channel');
      floor = Math.min(floor, z);
    }
  }
}
assert.ok(!isWalkable(800, 430, 2), 'the remembered hillside terrace is outside the trail');
assert.ok(!isWalkable(770, 810, 3), 'the middle of the stone pool is outside the bank path');
Object.assign(spring.player, { x: gate.x, y: gate.y });
stepGame(spring, 0, 0, PULSE_COOLDOWN + tick, true);
assert.equal(spring.progress, 0);
Object.assign(spring.player, { x: eye.x, y: eye.y });
stepGame(spring, 0, 0, 0, true);
assert.equal(distance(spring.flow, spring.level.waterPaths[0][0]), 0, 'the stream starts in the carved channel');
assert.ok(distance(spring.flow, eye) > 0, 'the player opens the spring from the dry bank');
stepGame(spring, 0, 0, 0.4);
assert.ok(spring.flow.progress > 0 && spring.flow.progress < 1);
assert.equal(spring.flow.segment, 0);
assert.equal(spring.waterDelivered, 0);
const previousTip = { ...spring.flow };
Object.assign(spring.player, { x: gate.x, y: gate.y });
stepGame(spring, 0, 0, PULSE_COOLDOWN + tick);
stepGame(spring, 0, 0, tick, true);
assert.deepEqual(spring.flow, previousTip, 'water waits when the player walks too far ahead');
assert.equal(gate.status, 'waiting');
assert.equal(spring.progress, 1);
Object.assign(spring.player, { x: spring.flow.x, y: spring.flow.y });
stepGame(spring, 0, 0, tick);
assert.ok(spring.flow.progress > previousTip.progress, 'walking back to the stream resumes the flow');

// Reach both new endings through ordinary movement and lantern presses. The
// pathfinder and collision map must use the chapter's own terrain every tick.
for (const chapter of [2, 3]) {
  const adventure = newGame(chapter);
  const completed = [];
  const delivered = [];
  const seenWaterFronts = new Set();
  for (const path of adventure.level.routes) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      for (let t = 0; t <= 1; t += 0.1) {
        assert.ok(isWalkable(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, chapter));
      }
    }
  }
  for (let i = 0; i < 30 * 180 && !adventure.finished; i++) {
    const before = adventure.progress, traced = adventure.waterDelivered;
    const site = adventure.sites[before];
    const point = waypoint(adventure), player = adventure.player;
    const gap = distance(player, point), stop = gap < 5 || site?.status === 'studying';
    const reach = chapter === 2 ? STUDY_RADIUS : OUTLET_RADIUS;
    const shine = site?.status === 'ready' && distance(player, site) < reach - 10;
    stepGame(adventure, stop ? 0 : (point.x - player.x) / gap,
      stop ? 0 : (point.y - player.y) / gap, tick, shine);
    assert.ok(isWalkable(player.x, player.y, chapter));
    if (adventure.progress !== before) completed.push(site.name);
    if (adventure.waterDelivered !== traced) delivered.push(adventure.waterDelivered);
    // Water travels in the carved rill. The lantern points Maya along its bank.
    if (adventure.flow) {
      assert.ok(isWalkable(point.x, point.y, chapter));
      const flow = adventure.flow;
      if (flow.progress > .5 && !seenWaterFronts.has(flow.segment)) {
        const { jobs, feet } = cuesAt(adventure, flow);
        assert.ok(jobs.some(job => job.ground && distance(job.foot, feet) < 5 * feet.scale),
          'flowing water is anchored to the current front');
        seenWaterFronts.add(flow.segment);
      }
    }
  }
  assert.ok(adventure.finished, 'chapter ' + chapter + ' must be completable by following its directions');
  assert.deepEqual(completed, adventure.level.landmarks.map(p => p.name));
  assert.deepEqual(delivered, chapter === 3 ? [1, 2, 3] : []);
  assert.equal(seenWaterFronts.size, chapter === 3 ? 3 : 0);
  if (chapter === 2) assert.ok(distance(adventure.player, adventure.level.exit) <= 76);
  else assert.ok(distance(adventure.player, adventure.level.waterPaths.at(-1).at(-1)) <= 145);
  const replay = newGame(chapter);
  assert.equal(replay.progress, 0);
  assert.equal(replay.flow, null);
  assert.equal(replay.waterDelivered, 0);
}
console.log('Verified the ordered sketchbook, guided water flow, both chapter maps and both journeys to their endings.');

// The player can read the final instruction throughout the third delivery,
// including when she has walked too far from the water for it to advance.
const arrival = newGame(3);
const lastChannel = arrival.level.waterPaths.at(-1);
const mouth = lastChannel.at(-1);
const penultimate = lastChannel.at(-2);
const endLength = distance(penultimate, mouth);
arrival.progress = 3;
arrival.waterDelivered = 2;
arrival.sites.forEach(site => { site.status = 'done'; site.progress = 1; });
arrival.flow = {
  ...mouth, segment: 2, edge: lastChannel.length - 2, length: endLength, progress: .99,
  x: mouth.x + (penultimate.x - mouth.x) * .01,
  y: mouth.y + (penultimate.y - mouth.y) * .01,
};
assert.equal(chapterHint(arrival), 'Walk the water home');
assert.equal(objective(arrival).label, 'Walk the water home');
assert.equal(skipFinale(arrival), false, 'the ending cannot skip unfinished delivery');
Object.assign(arrival.player, arrival.sites[0]);
assert.equal(chapterHint(arrival), 'Walk the water home');
stepGame(arrival, 0, 0, tick);
assert.equal(arrival.flow.progress, .99);
Object.assign(arrival.player, arrival.level.routes.at(-1).at(-4));
assert.ok(isWalkable(arrival.player.x,arrival.player.y,3));
assert.ok(distance(arrival.player,arrival.level.exit) > arrival.level.clearingRadius);
stepGame(arrival, 0, 0, tick);
assert.equal(arrival.waterDelivered, 3);
assert.ok(arrival.finale, 'the third delivery starts the basin scene right at the inlet');
assert.equal(arrival.finished, false, 'the restored basin is visible before the journal opens');
for (const [w, h] of [[390, 844], [844, 390], [1280, 720]]) {
  const camera = createTerraceCamera(springGroundHeight), basin = arrival.level.basinSurface;
  camera.update(arrival.player, w, h, tick, true, basin, 1);
  const rim = [-1,1].map(side => ({ x: basin.x + side * basin.radiusX, y: basin.y }));
  for (const point of [arrival.player, basin, ...rim]) {
    const screen = camera.project(point.x, point.y);
    assert.ok(screen.x > 0 && screen.x < w && screen.y > 0 && screen.y < h,
      'the final shot must frame both Maya and the restored pool');
  }
}
const skip = structuredClone(arrival);
const feet = { ...arrival.player };
stepGame(arrival, 1, -1, BASIN_BEAT_DURATION - .1, true);
assert.equal(arrival.finished, false);
assert.deepEqual(arrival.player, feet);
assert.equal(arrival.pulse, 0);
const poolCues = cuesAt(arrival, arrival.level.basinSurface);
assert.ok(poolCues.jobs.some(job => job.ground && distance(job.foot, poolCues.feet) < 5 * poolCues.feet.scale),
  'the restored pool is visible inside the village basin');
stepGame(arrival, -1, 1, .11, true);
assert.ok(arrival.finished);
assert.equal(arrival.finale.elapsed, BASIN_BEAT_DURATION);
assert.equal(skipFinale(skip), true);
assert.equal(skip.finished, true);
assert.equal(skipFinale(skip), false, 'an ending can be skipped once per playthrough');
assert.equal(newGame(3).finale, null);
assert.equal(skipFinale(newGame(2)), false);
console.log('Verified the final delivery objective, timed basin finale, frozen controls, and explicit skip.');

// Exercise the same scene the browser starts, with WebGL unavailable. Keep the
// actual terrain projection, cue drawing and CPU character rasterizer in the loop.
function testCanvas() {
  const canvas = {
    width: 390, height: 844, clientWidth: 390, clientHeight: 844, blits: 0,
    ownerDocument: { createElement: testCanvas },
    getBoundingClientRect() { return { left: 0, top: 0 }; },
    getContext(type) { return type === '2d' ? context : null; },
  };
  function checkNumbers(...args) {
    for (const value of args) {
      if (typeof value === 'number') assert.ok(Number.isFinite(value), 'Invalid projected coordinate');
    }
  }
  function gradient(...coords) {
    checkNumbers(...coords);
    return { addColorStop: checkNumbers };
  }
  const context = new Proxy({
    canvas, createRadialGradient: gradient, createLinearGradient: gradient,
    drawImage(source, ...coords) { checkNumbers(...coords); canvas.blits++; },
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  }, {
    get(object, key) { return object[key] ?? checkNumbers; },
    set(object, key, value) {
      checkNumbers(value);
      if (typeof value === 'string') assert.doesNotMatch(value, /NaN|Infinity/);
      object[key] = value;
      return true;
    },
  });
  return canvas;
}
globalThis.window = { devicePixelRatio: 1 };
try {
  const display = testCanvas(), scene = createTerraceScene(display, {}, true);
  for (const id of [2, 3, 2]) {
    const run = newGame(id);
    scene.setChapter(id);
    scene.draw(run);
    const { x, y } = scene.getPlayerScreen();
    assert.ok(x > 0 && x < display.width && y > 0 && y < display.height);
    assert.ok(scene.mouseMove(30, 0).x > 0);
    assert.ok(scene.mouseMove(0, -30).y < 0);
    Object.assign(run.player, { x: run.sites[0].x, y: run.sites[0].y });
    stepGame(run, 0, 0, .4, true);
    if (id === 2) assert.equal(run.sites[0].status, 'studying');
    else assert.ok(run.flow.progress > 0);
    const before = display.blits;
    scene.draw(run, tick);
    // With no supplied backdrop or WebGL surface, this blit is Maya's 3D mesh.
    assert.ok(display.blits > before, 'Maya remains visible during chapter interactions');
  }
  scene.draw({ ...arrival, finished: false, finale: { elapsed: BASIN_BEAT_DURATION / 2 } });
} finally {
  delete globalThis.window;
}
console.log('Verified chapter terrain, projected input, and software 3D rendering across chapter switches.');
