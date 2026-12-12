import { WORLD, HOME, LANDMARKS, ROUTES, CHAPTERS, chapterConfig } from './chapters.js';
import { exploreDestination, startExploring, updateExploration, updatePower, exploreAction, exploreHint, greet } from './explore.js';
import { heroes } from './heroes.js';
import { groundHeight } from './terrace-camera.js';
import { springGroundHeight } from './chapter-elevation.js';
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
    ...(level.clearings ?? []),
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

export function chooseHero(game, id) {
  if (!Object.hasOwn(heroes,id)) throw new RangeError('Unknown trail character');
  game.hero = id;
  return game;
}

export function newGame(chapter = 1, hero = 'maya', restored = [], memories = []) {
  const level = chapterConfig(chapter);
  const game = {
    gift:null, giftNumber:0, giftWait:0,
    chapter, level, pinned:null, discovered:false, boost:0, recharge:PULSE_COOLDOWN, progress: 0, waterDelivered: 0, flow: null, finale: null,
    player: { x: level.start.x, y: level.start.y, facing: 'up', walking: false, vx:0, vy:0, distance:0 },
    cubs: chapter === 1 ? LANDMARKS.map(({ x, y }, place) => ({ x, y, place, status: 'lost' })) : [],
    wisps: chapter === 1 ? patrols.map((p, place) => ({ x: p.x, y: p.y, place, dispelled: 0 })) : [],
    sites: chapter === 1 ? [] : level.landmarks.map((site, i) => ({
      ...site, status: i === 0 || level.freeOrder ? 'ready' : 'waiting', progress: 0,
    })),
    time: 0, cooldown: 0, pulse: 0, finished: false, message: '', messageUntil: 0,
  };
  moveMist(game);
  if(level.explore)startExploring(game,restored,memories);
  return chooseHero(game,hero);
}

function say(game, message) {
  game.message = message;
  game.messageUntil = game.time + 3.2;
}

export function reach(game) {
  const base = game.chapter === 1 ? LANTERN_RADIUS : game.chapter === 3 ? OUTLET_RADIUS : STUDY_RADIUS;
  return base * (game.hero === 'mukunda' ? 1.55 : 1);
}

function canCallCub(game, cub) {
  return (cub.status === 'lost' || cub.status === 'scared') && distance(game.player, cub) <= reach(game);
}

function withinSiteReach(game, site) {
  return distance(game.player, site) <= reach(game);
}

// A pin only steers the guide. Walking up to another station still works.
function nextStation(game, interaction=false) {
  const available = game.sites.filter(site => site.status !== 'done');
  const nearest = available.sort((a,b) => distance(game.player,a) - distance(game.player,b))[0];
  if (interaction && nearest && withinSiteReach(game,nearest)) return nearest;
  if (game.pinned === 'lookout' && !game.discovered) return game.level.lookout;
  return available.find(site => site.name === game.pinned) ?? nearest ?? game.level.exit;
}

function playStation(game) {
  const site = nextStation(game,true);
  if (!site.status || !withinSiteReach(game,site)) return;
  if (game.chapter === 5) {
    // A second tap answers each sounded beat. There is no timeout for
    // players using the visual count, but answering on beat earns a burst.
    const elapsed = game.time - (site.lastBeat ?? -Infinity);
    site.lastBeat = game.time;
    site.hits = (site.hits ?? 0) + 1;
    site.progress = site.hits / site.beats;
    if (elapsed <= 1.25) game.boost = 4;
    game.cooldown = game.recharge = .75;
    if (site.hits < site.beats) {
      site.status = 'studying';
      say(game, 'Beat ' + site.hits + ' of ' + site.beats + ' · Tap again when the ring fills.');
      return;
    }
    say(game,site.name + (elapsed <= 1.25 ? ' · In time! A tailwind lifts you.' : ' answers your call.'));
  } else {
    say(game,site.crop + ' packed in the doko.');
  }
  site.status = 'done';
  site.progress = 1;
  game.progress++;
  if (game.pinned === site.name) game.pinned = null;
}

function visitValley(game) {
  for (const site of game.sites) {
    if (!site.greeted && site.status==='ready' && site.host!==game.hero &&
        distance(game.player,site)<115 && game.messageUntil<=game.time) {
      site.greeted=true;
      say(game,site.greeting);
    }
  }
  if (!game.discovered && distance(game.player,game.level.lookout)<65) {
    game.discovered = true;
    if (game.pinned === 'lookout') game.pinned = null;
    say(game,'You found the little owl! A new page for the journal.');
  }
  if (game.progress === game.sites.length) finishAtExit(game, 'Everyone is here.');
}

export function lanternAction(game) {
  if(game.level.explore)return exploreAction(game);
  if (game.cooldown > 0 && game.lastLanternAction) return game.lastLanternAction;
  if (game.chapter === 1) return game.cubs.some(cub => canCallCub(game, cub)) ? 'Call cub' : 'Shine';
  if (game.level.freeOrder) {
    const spot = nextStation(game,true);
    if (spot.status && withinSiteReach(game,spot)) return game.chapter === 4 ? 'Gather' : 'Beat';
    return 'Shine';
  }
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
    say(game, 'Stay close to finish the sketch.');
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
  game.cooldown = game.recharge = PULSE_COOLDOWN * (game.hero === 'aama' ? .5 : 1);
  if (game.level.explore) return greet(game);
  if (game.level.freeOrder) return playStation(game);
  if (game.chapter !== 1) {
    lightSite(game);
    return;
  }
  let called = 0, cleared = false;
  for (const wisp of game.wisps) {
    if (distance(game.player, wisp) <= reach(game) + MIST_RADIUS) {
      wisp.dispelled = game.hero === 'aama' ? 7.6 : 3.8;
      cleared = true;
    }
  }
  for (const cub of game.cubs) {
    if (canCallCub(game, cub)) {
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
        const scale = Math.min(length, room, dt * (game.hero==='pintu' ? cubSpeed*1.23 : cubSpeed)) / length;
        navigation.get(1).move(cub, cub.x + (guide.x - cub.x) * scale, cub.y + (guide.y - cub.y) * scale);
      }
    }
    if (distance(cub, HOME) <= HOME_RADIUS) {
      cub.status = 'home';
      cub.x = HOME.x + (cub.place - 1) * 30;
      cub.y = HOME.y + 24;
      say(game, 'One more cub safe at home.');
    } else if (game.hero !== 'bhumi' && game.wisps.some(w => w.dispelled === 0 && distance(cub, w) <= MIST_RADIUS)) {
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
    finishAtExit(game, 'All three sketches reached the ridge.');
    return;
  }
  if (site.status !== 'studying') return;
  if (!withinSiteReach(game,site)) {
    site.status = 'ready';
    site.progress = 0;
    say(game, 'Come closer and shine to finish the sketch.');
    return;
  }
  site.progress = Math.min(1, site.progress + dt * (game.hero === 'maya' ? 2 : 1) / studyDuration);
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

// Integrate a damped velocity analytically, including the distance travelled
// during acceleration. Discard the blocked component after a glancing hit.
function walk(game,dx,dy,dt) {
  const p = game.player, {x,y} = p;
  const terrain = game.chapter === 3 ? springGroundHeight : groundHeight;
  const grade = (terrain(x+dx*6,y+dy*6)-terrain(x,y))/6;
  const burden = game.chapter === 4 ? .065 * game.progress : 0;
  const resistance = game.hero === 'bhumi' ? 0 : burden + Math.max(0,grade-.12)*.95;
  const pace = playerSpeed * (game.hero === 'pintu' ? 1.33 : 1) * (1-resistance) * (game.boost>0 ? 1.22 : 1);
  const damping = dx || dy ? 13 : 23;
  const blend = -Math.expm1(-damping*dt);
  const ax = (dx*pace-p.vx)*blend, ay = (dy*pace-p.vy)*blend;
  const toX = x+dx*pace*dt-ax/damping, toY = y+dy*pace*dt-ay/damping;
  p.vx += ax; p.vy += ay;
  navigation.get(game.chapter).move(p,toX,toY);
  const nx = toX-p.x, ny = toY-p.y;
  const length2 = nx*nx+ny*ny;
  if (length2 > 1e-10) {
    const block = Math.max(0,(p.vx*nx+p.vy*ny)/length2);
    p.vx -= block*nx; p.vy -= block*ny;
  }
  const travel = Math.hypot(x-p.x,y-p.y);
  p.walking = travel > 2*dt;
  p.distance += travel;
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
    game.boost = Math.max(0,game.boost-slice);
    walk(game,dx,dy,slice);
    updatePower(game,slice);
    if (game.chapter === 1) updateCubs(game, slice);
    else if (game.chapter === 2) updateSketch(game, slice);
    else if (game.level.explore) updateExploration(game,navigation.get(game.chapter),slice);
    else if (game.level.freeOrder) visitValley(game);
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
  if(game.level.explore) {
    const goal=exploreDestination(game);
    return goal ? {x:goal.x,y:goal.y,label:goal.name} : {x:game.player.x,y:game.player.y,label:'Explore Shikha'};
  }
  if (game.flow) {
    const label = game.flow.segment === game.level.waterPaths.length - 1 ? 'Walk the water home' : 'Follow the water';
    return { x: game.flow.x, y: game.flow.y, label };
  }
  if (game.chapter !== 1) {
    const destination = game.level.freeOrder ? nextStation(game) : game.sites[game.progress] || game.level.exit;
    return { x: destination.x, y: destination.y, label: destination.name };
  }
  const scared = nearestCub(game, 'scared');
  if (scared) return { x: scared.x, y: scared.y, label: 'Call back the cub' };
  if (game.cubs.some(c => c.status === 'following')) return { ...HOME, label: 'Village home' };
  const cub = nearestCub(game, 'lost');
  return cub ? { x: cub.x, y: cub.y, label: LANDMARKS[cub.place].name } : { ...HOME, label: 'All cubs home' };
}

export function chapterHint(game) {
  if(game.level.explore)return exploreHint(game);
  const goal = objective(game);
  if (game.chapter === 1) {
    const canCall = game.cubs.some(cub => canCallCub(game, cub));
    if (canCall) return 'Shine your lantern to call the cub';
    if (goal.label === 'Village home') return 'Guide the cubs home';
    if (goal.label === 'Call back the cub' || game.finished) return goal.label;
    return 'Find a cub · ' + goal.label;
  }
  if (game.level.freeOrder) {
    const site = nextStation(game,true);
    if (site === game.level.lookout) return 'Explore · ' + site.name;
    if (site === game.level.exit) return 'Return to ' + site.name;
    if (!withinSiteReach(game,site)) return 'Explore · ' + site.name;
    if (game.chapter === 4) return 'Gather ' + site.crop.toLowerCase();
    return 'Beat ' + (site.hits ?? 0) + ' / ' + site.beats + ' · ' + site.name;
  }
  if (game.flow) {
    if (game.flow.segment === game.level.waterPaths.length - 1) return goal.label;
    return distance(game.player, game.flow) > WATER_FOLLOW_RADIUS
      ? 'Catch up to the water' : 'Walk beside the water';
  }
  if (game.finale) return 'Fresh water reaches the basin';
  const site = game.sites[game.progress];
  if (!site) return game.chapter === 2 ? 'Reach the ridge shelter' : 'Return to the village basin';
  if (site.status === 'studying') return 'Stay close to finish the sketch';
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
