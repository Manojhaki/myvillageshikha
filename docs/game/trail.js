import { WORLD, HOME, LANDMARKS, ROUTES, CHAPTERS, chapterConfig } from './chapters.js';
import { buildNavigation } from './navigation.js';
export { WORLD, HOME, LANDMARKS, ROUTES, CHAPTERS, chapterConfig };

export const TRAIL_RADIUS = 48;
export const HOME_RADIUS = 76;
export const LANTERN_RADIUS = 142;
export const PULSE_DURATION = 0.62;
export const PULSE_COOLDOWN = 2.2;
export const MIST_RADIUS = 43;
export const STUDY_RADIUS = 76;
export const OUTLET_RADIUS = 82;
export const WATER_FOLLOW_RADIUS = 145;
export const BASIN_BEAT_DURATION = 2.4;
const studyDuration = 1.3;
const waterSpeed = 108;
const playerSpeed = 178;
const cubSpeed = 222;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const navigation = new Map(CHAPTERS.map(level => {
  const clearings = [
    { ...level.start, radius: level.clearingRadius ?? HOME_RADIUS },
    { ...level.exit, radius: level.clearingRadius ?? HOME_RADIUS },
    ...level.landmarks.map(p => ({ ...p, radius: level.clearingRadius ?? 66 })),
  ];
  if (level.id === 1) {
    clearings.push(...ROUTES[4].slice(2, -1).map(p => ({ ...p, radius: 91 })));
  }
  return [level.id, buildNavigation(level, clearings, level.trailRadius ?? TRAIL_RADIUS, WORLD)];
}));

export function isWalkable(x, y, chapter = 1) {
  return navigation.get(chapter).isWalkable(x, y);
}

const patrols = [
  { x: 436, y: 734, acrossX: 64, acrossY: -10, phase: 0.8 },
  { x: 646, y: 281, acrossX: 11, acrossY: 65, phase: 2.1 },
  { x: 1147, y: 633, acrossX: 23, acrossY: 55, phase: 4.6 },
];

function moveMist(game) {
  for (const wisp of game.wisps) {
    const p = patrols[wisp.place];
    const drift = Math.sin(game.time * 0.87 + p.phase);
    wisp.x = p.x + p.acrossX * drift;
    wisp.y = p.y + p.acrossY * drift;
  }
}

export function newGame(chapter = 1) {
  const level = chapterConfig(chapter);
  const game = {
    chapter, level, progress: 0, waterDelivered: 0, flow: null, finale: null,
    player: { x: level.start.x, y: level.start.y, facing: 'up', walking: false },
    cubs: chapter === 1 ? LANDMARKS.map(({ x, y }, place) => ({ x, y, place, status: 'lost' })) : [],
    wisps: chapter === 1 ? patrols.map((p, place) => ({ x: p.x, y: p.y, place, dispelled: 0 })) : [],
    sites: chapter === 1 ? [] : level.landmarks.map((site, i) => ({
      ...site, status: i === 0 ? 'ready' : 'waiting', progress: 0,
    })),
    time: 0, cooldown: 0, pulse: 0, finished: false, message: '', messageUntil: 0,
  };
  moveMist(game);
  return game;
}

function say(game, message) {
  game.message = message;
  game.messageUntil = game.time + 3.2;
}

function canCallCub(player, cub) {
  return (cub.status === 'lost' || cub.status === 'scared') && distance(player, cub) <= LANTERN_RADIUS;
}

function withinSiteReach(game, site) {
  return distance(game.player, site) <= (game.chapter === 2 ? STUDY_RADIUS : OUTLET_RADIUS);
}

export function lanternAction(game) {
  if (game.cooldown > 0 && game.lastLanternAction) return game.lastLanternAction;
  if (game.chapter === 1) return game.cubs.some(cub => canCallCub(game.player, cub)) ? 'Call cub' : 'Shine';
  const site = game.sites[game.progress];
  if (!game.flow && site?.status === 'ready' && withinSiteReach(game, site)) {
    return game.chapter === 2 ? 'Sketch' : 'Open outlet';
  }
  return 'Shine';
}

function lightSite(game) {
  const site = game.sites[game.progress];
  if (!site || game.flow) return;
  if (!withinSiteReach(game, site)) {
    if (game.sites.some(s => s.status === 'waiting' && withinSiteReach(game, s))) {
      say(game, game.chapter === 2 ? 'Find ' + site.name + ' first.' : 'The water must reach this outlet first.');
    }
    return;
  }
  if (site.status !== 'ready') return;
  if (game.chapter === 2) {
    site.status = 'studying';
    say(game, 'Stay close while Maya sketches.');
  } else {
    // Each outlet releases the next section of stream. The second and third
    // outlets stay closed until water actually reaches them.
    site.status = 'done';
    site.progress = 1;
    const channel = game.level.waterPaths[game.progress];
    const length = channel.slice(1).reduce((sum, point, i) => sum + distance(channel[i], point), 0);
    game.flow = { segment: game.progress, progress: 0, ...channel[0], edge: 0, length };
    game.progress++;
    say(game, 'Water is moving. Walk beside it.');
  }
}

function pulseLantern(game) {
  game.lastLanternAction = lanternAction(game);
  game.pulse = PULSE_DURATION;
  game.cooldown = PULSE_COOLDOWN;
  if (game.chapter !== 1) {
    lightSite(game);
    return;
  }
  let called = 0, cleared = false;
  for (const wisp of game.wisps) {
    if (distance(game.player, wisp) <= LANTERN_RADIUS + MIST_RADIUS) {
      wisp.dispelled = 3.8;
      cleared = true;
    }
  }
  for (const cub of game.cubs) {
    if (canCallCub(game.player, cub)) {
      cub.status = 'following';
      called++;
    }
  }
  if (called) say(game, called === 1 ? 'A cub is following your light.' : 'The cubs are following your light.');
  else if (cleared) say(game, 'The mist has lifted. Lead the way!');
}

function updateCubs(game, dt) {
  const atHome = distance(game.player, HOME) <= HOME_RADIUS;
  let leader = game.player;
  for (const cub of game.cubs) {
    if (cub.status !== 'following') continue;
    const destination = atHome ? HOME : leader;
    const spacing = atHome ? 0 : 36;
    const room = distance(cub, destination) - spacing;
    if (room > 0.01) {
      const guide = navigation.get(1).nextTurn(cub, destination);
      const length = distance(cub, guide);
      if (length > 0.01) {
        const scale = Math.min(length, room, dt * cubSpeed) / length;
        navigation.get(1).move(cub, cub.x + (guide.x - cub.x) * scale, cub.y + (guide.y - cub.y) * scale);
      }
    }
    if (distance(cub, HOME) <= HOME_RADIUS) {
      cub.status = 'home';
      cub.x = HOME.x + (cub.place - 1) * 30;
      cub.y = HOME.y + 24;
      say(game, 'One more cub safe at home.');
    } else if (game.wisps.some(w => w.dispelled === 0 && distance(cub, w) <= MIST_RADIUS)) {
      cub.status = 'scared';
      say(game, 'A cub is hiding in the mist. Call it back with your lantern.');
    } else {
      leader = cub;
    }
  }
  game.progress = game.cubs.filter(c => c.status === 'home').length;
  if (game.progress === game.cubs.length) {
    game.finished = true;
    game.player.walking = false;
    say(game, 'All three cubs are home.');
  }
}

function finishAtExit(game, message) {
  if (distance(game.player, game.level.exit) <= (game.level.clearingRadius ?? HOME_RADIUS)) {
    game.player.walking = false;
    game.finished = true;
    say(game, message);
  }
}

export function skipFinale(game) {
  if (!game.finale || game.finished) return false;
  game.finale.elapsed = BASIN_BEAT_DURATION;
  game.finished = true;
  return true;
}

function advanceFinale(game, dt) {
  const elapsed = Math.min(dt, BASIN_BEAT_DURATION - game.finale.elapsed);
  game.time += elapsed;
  game.finale.elapsed += elapsed;
  if (game.finale.elapsed >= BASIN_BEAT_DURATION) game.finished = true;
}

function updateSketch(game, dt) {
  const site = game.sites[game.progress];
  if (!site) {
    finishAtExit(game, 'Maya reaches the ridge with all three sketches.');
    return;
  }
  if (site.status !== 'studying') return;
  if (distance(game.player, site) > STUDY_RADIUS) {
    site.status = 'ready';
    site.progress = 0;
    say(game, 'Come closer and shine to finish the sketch.');
    return;
  }
  site.progress = Math.min(1, site.progress + dt / studyDuration);
  if (site.progress === 1) {
    site.status = 'done';
    game.progress++;
    const nextSite = game.sites[game.progress];
    if (nextSite) nextSite.status = 'ready';
    say(game, site.name + ' added to the journal.');
  }
}

function updateWater(game, dt) {
  const flow = game.flow;
  if (!flow) return;
  if (distance(game.player, flow) > WATER_FOLLOW_RADIUS) return;
  const path = game.level.waterPaths[flow.segment];
  let remaining = waterSpeed * dt;
  while (remaining > 0 && flow.edge < path.length - 1) {
    const end = path[flow.edge + 1], edgeDistance = distance(flow, end);
    const travel = Math.min(remaining, edgeDistance);
    if (travel === edgeDistance) {
      flow.x = end.x; flow.y = end.y;
      flow.edge++;
    } else {
      flow.x += (end.x - flow.x) * travel / edgeDistance;
      flow.y += (end.y - flow.y) * travel / edgeDistance;
    }
    flow.progress = Math.min(1, flow.progress + travel / flow.length);
    remaining -= travel;
  }
  if (flow.edge === path.length - 1) {
    game.waterDelivered++;
    game.flow = null;
    const nextSite = game.sites[game.waterDelivered];
    if (nextSite) {
      nextSite.status = 'ready';
      say(game, 'Water has reached ' + nextSite.name + '.');
    } else {
      game.finale = { elapsed: 0 };
      game.player.walking = false;
      const basin = game.level.basinSurface;
      game.player.facing = facingDirection(basin.x-game.player.x, basin.y-game.player.y);
      game.pulse = 0;
      say(game, 'Fresh water flows into the village basin.');
    }
  }
}

function facingDirection(dx, dy) {
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
}

export function stepGame(game, dx = 0, dy = 0, dt = 0, pulsePressed = false) {
  if (game.finished || !Number.isFinite(dt) || dt < 0) return game;
  if (game.finale) {
    advanceFinale(game, dt);
    return game;
  }
  if (pulsePressed && game.cooldown === 0) pulseLantern(game);
  const magnitude = Math.hypot(dx, dy);
  if (magnitude > 1) { dx /= magnitude; dy /= magnitude; }
  if (magnitude > 0) {
    game.player.facing = facingDirection(dx,dy);
  } else game.player.walking = false;
  // Short physics slices keep mist contact and cornering consistent on slower devices.
  const steps = Math.ceil(dt * 60);
  for (let i = 0; i < steps && !game.finished; i++) {
    const slice = dt / steps;
    game.time += slice;
    game.cooldown = Math.max(0, game.cooldown - slice);
    game.pulse = Math.max(0, game.pulse - slice);
    for (const wisp of game.wisps) wisp.dispelled = Math.max(0, wisp.dispelled - slice);
    moveMist(game);
    const player = game.player, x = player.x, y = player.y;
    navigation.get(game.chapter).move(player, x + dx * slice * playerSpeed, y + dy * slice * playerSpeed);
    player.walking = Math.abs(x - player.x) + Math.abs(y - player.y) > 0.001;
    if (game.chapter === 1) updateCubs(game, slice);
    else if (game.chapter === 2) updateSketch(game, slice);
    else {
      updateWater(game, slice);
      if (game.finale) {
        advanceFinale(game, (steps - i - 1) * slice);
        break;
      }
    }
  }
  return game;
}

function nearestCub(game, status) {
  let nearest, shortest = Infinity;
  for (const cub of game.cubs) {
    const d = distance(cub, game.player);
    if (cub.status === status && d < shortest) { nearest = cub; shortest = d; }
  }
  return nearest;
}

export function objective(game) {
  if (game.flow) {
    const label = game.flow.segment === game.level.waterPaths.length - 1 ? 'Walk the water home' : 'Follow the water';
    return { x: game.flow.x, y: game.flow.y, label };
  }
  if (game.chapter !== 1) {
    const destination = game.sites[game.progress] || game.level.exit;
    return { x: destination.x, y: destination.y, label: destination.name };
  }
  const scared = nearestCub(game, 'scared');
  if (scared) return { x: scared.x, y: scared.y, label: 'Call back the cub' };
  if (game.cubs.some(c => c.status === 'following')) return { ...HOME, label: 'Village home' };
  const cub = nearestCub(game, 'lost');
  return cub ? { x: cub.x, y: cub.y, label: LANDMARKS[cub.place].name } : { ...HOME, label: 'All cubs home' };
}

export function chapterHint(game) {
  const goal = objective(game);
  if (game.chapter === 1) {
    const canCall = game.cubs.some(cub => canCallCub(game.player, cub));
    if (canCall) return 'Shine your lantern to call the cub';
    if (goal.label === 'Village home') return 'Guide the cubs home';
    if (goal.label === 'Call back the cub' || game.finished) return goal.label;
    return 'Find a cub · ' + goal.label;
  }
  if (game.flow) {
    if (game.flow.segment === game.level.waterPaths.length - 1) return goal.label;
    return distance(game.player, game.flow) > WATER_FOLLOW_RADIUS
      ? 'Catch up to the water' : 'Walk beside the water';
  }
  if (game.finale) return 'Fresh water reaches the basin';
  const site = game.sites[game.progress];
  if (!site) return game.chapter === 2 ? 'Reach the ridge shelter' : 'Return to the village basin';
  if (site.status === 'studying') return 'Stay close while Maya sketches';
  if (game.chapter === 2) {
    return withinSiteReach(game, site) ? 'Sketch ' + site.name : 'Find ' + site.name;
  }
  return withinSiteReach(game, site) ? 'Open ' + site.name : 'Reach ' + site.name;
}

export function waypoint(game) {
  const goal = objective(game);
  const nav = navigation.get(game.chapter);
  const destination = game.flow ? nav.nearestSegment(goal.x, goal.y) : goal;
  const turn = nav.nextTurn(game.player, destination);
  return { x: turn.x, y: turn.y, label: goal.label };
}
