import assert from 'node:assert/strict';
import {
  HOME, LANDMARKS, LANTERN_RADIUS, PULSE_COOLDOWN, PULSE_DURATION, ROUTES, STUDY_RADIUS, OUTLET_RADIUS,
  isWalkable, newGame, objective, stepGame, waypoint,
} from '../docs/game/trail.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const tick = 1 / 30;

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
    if (adventure.flow) assert.ok(isWalkable(point.x, point.y, chapter));
  }
  assert.ok(adventure.finished, 'chapter ' + chapter + ' must be completable by following its directions');
  assert.deepEqual(completed, adventure.level.landmarks.map(p => p.name));
  assert.deepEqual(delivered, chapter === 3 ? [1, 2, 3] : []);
  assert.ok(distance(adventure.player, adventure.level.exit) <= 76);
  const replay = newGame(chapter);
  assert.equal(replay.progress, 0);
  assert.equal(replay.flow, null);
  assert.equal(replay.waterDelivered, 0);
}
console.log('Verified the ordered sketchbook, guided water flow, both chapter maps and both journeys to their endings.');
