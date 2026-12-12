import {
  WORLD, HOME, LANDMARKS, LANTERN_RADIUS, STUDY_RADIUS, OUTLET_RADIUS,
  MIST_RADIUS, PULSE_DURATION, waypoint,
} from './trail.js';
import { createTrailCharacters } from './trail-characters.js';
import { drawMeshCharacter } from './character-raster.js';
import { createValleyMagic } from './valley-magic.js';
import { terraceCues } from './terrace-actors.js';

const turn = Math.PI * 2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const between = (start, end, fraction) => start + (end - start) * fraction;

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, turn);
  ctx.fill();
}

function glow(ctx, x, y, radius, inner, middle, edge) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, inner);
  light.addColorStop(.4, middle);
  light.addColorStop(1, edge);
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function polygon(ctx, points, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function shadow(ctx, x, y, width) {
  ellipse(ctx, x + 2, y, width + 3, width * .35, 'rgba(28,29,23,.17)');
  ellipse(ctx, x, y - .5, width, width * .26, 'rgba(21,25,21,.28)');
}

function drawHearth(ctx, t) {
  ctx.save();
  ctx.translate(HOME.x, HOME.y - 10);
  glow(ctx, 0, 0, 64, 'rgba(255,183,75,.31)', 'rgba(248,162,56,.16)', 'rgba(236,147,48,0)');
  shadow(ctx, 0, 0, 15);
  ellipse(ctx, 0, -1, 11.8, 5.5, '#674635');
  for (let i = 0; i < 8; i++) {
    const angle = i * turn / 8;
    const x = Math.cos(angle) * 12, y = Math.sin(angle) * 4.9;
    ellipse(ctx, x, y, 3.2, 2.1, '#554b3d');
    ellipse(ctx, x, y - 1.3, 3, 1.9, i % 2 ? '#ab9070' : '#c1a17b');
  }
  const flicker = Math.sin(t * 6.5) * 1.2;
  polygon(ctx, [[-7,-2],[-6,-9],[-3,-7],[-2,-14],[1,-20+flicker],[4,-11],[6,-13],[7,-6],[5,-2],[0,0]], '#e57e30', '#775333');
  polygon(ctx, [[-4,-2],[-4,-6],[-1,-10],[1,-14+flicker],[2,-7],[4,-7],[3,-2],[0,-1]], '#ffe099');
  for (let i = 0; i < 3; i++) {
    const phase = (t * .42 + i / 3) % 1;
    ellipse(ctx, Math.sin(phase * 6 + i) * 3, -14 - phase * 16, .8, 1.2, 'rgba(255,224,141,' + (1 - phase) * .75 + ')');
  }
  ctx.restore();
}

// Three small trail signs carry the same landmarks that appear in the journal.
function drawSign(ctx, spot, i) {
  const offsets = [[-27, 10], [27, 20], [27, 4]];
  ctx.save();
  ctx.translate(spot.x + offsets[i][0], spot.y + offsets[i][1]);
  shadow(ctx, 0, 0, 5);
  polygon(ctx, [[-2,0],[-1,-19],[2,-20],[2,0]], '#735237', '#44392c');
  polygon(ctx, [[-10,-23],[8,-24],[12,-19],[8,-15],[-10,-15]], '#a87745', '#4e3d2e', 1.2);
  ctx.strokeStyle = '#efd197';
  ctx.fillStyle = '#efd197';
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (i === 0) {
    ctx.moveTo(0,-16.7); ctx.lineTo(0,-21.8);
    ctx.moveTo(-3,-18); ctx.lineTo(0,-21.8); ctx.lineTo(3,-18);
  } else if (i === 1) {
    ctx.moveTo(-4,-17.7); ctx.quadraticCurveTo(0,-23.2,4,-17.7);
    ctx.moveTo(-4,-18.4); ctx.lineTo(4,-18.4);
  } else {
    ctx.moveTo(-2.5,-16.8); ctx.lineTo(-2.5,-22); ctx.lineTo(3.8,-20.5); ctx.lineTo(-2.5,-19.4);
  }
  ctx.stroke();
  ctx.restore();
}

// Field notes and water controls use the same ring to show which places are
// available, in progress, or finished. The symbols stay legible on small screens.
function drawSiteBadge(ctx, x, y, status, progress, water, t) {
  const waiting = status === 'waiting', done = status === 'done';
  const ink = water ? '#21524e' : '#68462f';
  const paper = water ? '#c2efe2' : '#ffdea0';
  ctx.save();
  ctx.translate(x, y + (status === 'ready' ? Math.sin(t * 2.3) * 1.3 : 0));
  if (waiting || done) ctx.scale(.77, .77);
  if (status === 'ready') glow(ctx,0,0,20,water ? '#c5fce242' : '#ffdb8b55',water ? '#b0ffe41b' : '#ffd77920','rgba(0,0,0,0)');
  ctx.strokeStyle = '#3d4134'; ctx.lineWidth = 2;
  ellipse(ctx,0,0,10.5,10.5,waiting ? '#bab49a' : done ? '#36594a' : paper); ctx.stroke();
  ctx.strokeStyle = done ? '#ffedb8' : ink;
  ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  if (done) {
    ctx.moveTo(-4.2,.1); ctx.lineTo(-1,3.2); ctx.lineTo(4.8,-3.6);
  } else if (water) {
    ctx.moveTo(0,-6); ctx.bezierCurveTo(-1.2,-3.8,-4.1,-.9,-4.1,1.4);
    ctx.bezierCurveTo(-4.1,6,4.1,6,4.1,1.4); ctx.quadraticCurveTo(4.1,-.8,0,-6);
  } else {
    ctx.moveTo(0,-3.5); ctx.quadraticCurveTo(-2,-5.1,-5.3,-4.6); ctx.lineTo(-5.3,3.3);
    ctx.quadraticCurveTo(-1.9,2.7,0,4.4); ctx.quadraticCurveTo(2.3,2.7,5.3,3.3);
    ctx.lineTo(5.3,-4.6); ctx.quadraticCurveTo(2.2,-5.1,0,-3.5); ctx.lineTo(0,4.4);
  }
  ctx.stroke();
  if (status === 'studying') {
    ctx.lineWidth = 3.3; ctx.strokeStyle = '#39483e';
    ctx.beginPath(); ctx.arc(0,0,13.2,0,turn); ctx.stroke();
    ctx.strokeStyle = water ? '#91ebd9' : '#ffcf65';
    ctx.beginPath(); ctx.arc(0,0,13.2,-Math.PI/2,-Math.PI/2 + turn * clamp(progress,0,1)); ctx.stroke();
  }
  ctx.restore();
}

function drawWaterControl(ctx, site, t) {
  ctx.save(); ctx.translate(site.x,site.y);
  shadow(ctx,0,0,13);
  // A slate marker by the channel shows where Maya can work with the water.
  polygon(ctx,[[-13,-3],[-10,-13],[-4,-16],[9,-15],[13,-8],[12,-2],[1,1]],'#697973','#3d504b',1.1);
  polygon(ctx,[[-11,-10],[-5,-15],[8,-14],[11,-10],[-3,-8]],'#9ba79a');
  const wet = site.status === 'done';
  ctx.strokeStyle = wet ? '#b4ede2' : '#dfd4a7'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  for (const y of [-7,-4]) {
    ctx.beginPath(); ctx.moveTo(-6,y); ctx.bezierCurveTo(-3,y-2,0,y+2,4,y); ctx.stroke();
  }
  ctx.restore();
  drawSiteBadge(ctx,site.x-19,site.y-33,site.status,site.progress,true,t);
}

function measureChannel(points) {
  const lengths = [0];
  for (let i=1; i<points.length; i++) {
    lengths.push(lengths[i-1] + Math.hypot(points[i].x-points[i-1].x, points[i].y-points[i-1].y));
  }
  const channel = { points, lengths, total:lengths[lengths.length-1], samples:[] };
  for (let d=0; d<channel.total; d+=4.5) channel.samples.push(channelPoint(channel,d));
  channel.samples.push(channelPoint(channel,channel.total));
  return channel;
}

function channelPoint(channel, distance) {
  const { points, lengths } = channel;
  let i = 1;
  while (i < points.length-1 && lengths[i] < distance) i++;
  const a = points[i-1], b = points[i];
  const length = lengths[i]-lengths[i-1] || 1;
  const factor = clamp((distance-lengths[i-1]) / length,0,1);
  return {
    x:between(a.x,b.x,factor), y:between(a.y,b.y,factor),
    nx:-(b.y-a.y)/length, ny:(b.x-a.x)/length, d:distance,
    left:6.5 + 1.7*Math.sin(distance*.057) + 1.2*Math.sin(distance*.21+.5),
    right:6 + 1.9*Math.sin(distance*.079+2) + Math.cos(distance*.24),
  };
}

// Translucent, uneven edges leave the painted pebbles visible through the water.
function drawWaterWash(ctx, samples, width, offset, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  samples.forEach((p,i) => {
    const edge = p.left*width+offset;
    const x = p.x+p.nx*edge, y = p.y+p.ny*edge;
    if (i === 0) ctx.moveTo(x,y);
    else ctx.lineTo(x,y);
  });
  for (let i=samples.length-1; i>=0; i--) {
    const p = samples[i], edge = offset-p.right*width;
    ctx.lineTo(p.x+p.nx*edge,p.y+p.ny*edge);
  }
  ctx.closePath(); ctx.fill();
}

function drawWater(ctx, channels, game, t) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  channels.forEach((channel, i) => {
    const front = game.flow?.segment === i ? game.flow : null;
    const extent = i < game.waterDelivered ? 1 : front?.progress ?? 0;
    if ((!front && extent <= 0) || !channel.total) return;
    const reach = channel.total * clamp(extent,0,1);
    const tip = front ?? channelPoint(channel, reach);
    let wetSamples = channel.samples;
    if (front) {
      const last = {...channelPoint(channel,reach),x:tip.x,y:tip.y};
      wetSamples = channel.samples.slice(0,Math.ceil(reach/4.5)).concat(last);
    }
    drawWaterWash(ctx,wetSamples,1.12,0,'rgba(46,108,108,.29)');
    drawWaterWash(ctx,wetSamples,.83,-.4,'rgba(75,157,148,.38)');
    drawWaterWash(ctx,wetSamples,.47,.7,'rgba(127,185,163,.21)');
    // Small, staggered glints pass over the textured bed in the direction of flow.
    for (let j=0; j*28-9<reach; j++) {
      const wave = Math.sin(j*9.16+i*2.65);
      const d = j*28 + wave*5 + (t*10+j*4.3)%13;
      const span = 2.8 + (1+wave)*2.1;
      if (d<0 || d+span>reach) continue;
      const a = channelPoint(channel,d), b = channelPoint(channel,d+span);
      const offset = Math.sin(j*3.67)*3.6;
      ctx.strokeStyle = 'rgba(220,238,215,'+(.46+wave*.15)+')'; ctx.lineWidth = 1 + wave*.24;
      ctx.beginPath(); ctx.moveTo(a.x+a.nx*offset,a.y+a.ny*offset);
      ctx.lineTo(b.x+b.nx*(offset+.5),b.y+b.ny*(offset+.5)); ctx.stroke();
    }
    if (front && extent < 1) {
      glow(ctx,tip.x,tip.y,15,'#c3fff864','#9aece430','rgba(148,237,225,0)');
      ellipse(ctx,tip.x,tip.y,4,2.6,'#d5f4e5');
      // The tip waits for Maya. This droplet remains visible when the water stops.
      drawSiteBadge(ctx,tip.x,tip.y-16,'ready',0,true,t);
    }
  });
  ctx.restore();
}

function drawDestination(ctx, point, water, t) {
  const {x, y} = point;
  const fill = water ? '#a5e7dd' : '#ffe1a0';
  ctx.save(); ctx.translate(x,y);
  glow(ctx,0,-4,37,water ? '#98e7d555' : '#ffd68955',water ? '#7adae021' : '#ffc36022','rgba(0,0,0,0)');
  ctx.lineWidth = 1.4; ctx.strokeStyle = fill;
  for (let i=0; i<2; i++) {
    const phase = (t*.38+i*.5)%1;
    ctx.globalAlpha = .72 * (1-phase);
    ctx.beginPath(); ctx.ellipse(0,0,11+16*phase,4+5*phase,0,0,turn); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  polygon(ctx,[[-8,-17],[0,-24],[8,-17],[5,-17],[5,-11],[-5,-11],[-5,-17]],fill,'#51523b',1.6);
  ctx.restore();
}

// The outlet and the journal's destination marker sit on dry land. These
// widening arcs belong to the water itself, beside the leaf painted in the basin.
function drawBasinRipples(ctx, center, elapsed, reducedMotion) {
  ctx.save();
  ctx.translate(center.x, center.y);
  // The floating leaf is part of the painted background. Mask its outline so
  // reflected light passes beneath it when a ring reaches the leaf.
  ctx.beginPath(); ctx.rect(-124,-54,248,108);
  ctx.moveTo(34,4); ctx.lineTo(43,0); ctx.lineTo(47,-4); ctx.lineTo(54,-4);
  ctx.lineTo(58,-7); ctx.lineTo(66,-7); ctx.lineTo(79,-4); ctx.lineTo(91,-2);
  ctx.lineTo(85,2); ctx.lineTo(83,6); ctx.lineTo(74,9); ctx.lineTo(72,11);
  ctx.lineTo(49,11); ctx.lineTo(40,7); ctx.closePath(); ctx.clip('evenodd');
  ctx.lineCap = 'round';
  for (let i=0; i<3; i++) {
    const age = reducedMotion ? .77-i*.23 : (elapsed+.12-i*.29) / 1.96;
    if (age <= 0 || age >= 1) continue;
    const expansion = 1 - (1-age)**1.7;
    const x = 48 - expansion*42, y = 2+expansion;
    const radius = 6 + expansion*91;
    const strength = Math.min(1,age*7) * (1-age);
    ctx.globalAlpha = reducedMotion ? .56 : strength;
    for (const [from,to] of [[.09,2.47],[2.62,4.33],[4.61,6.07]]) {
      ctx.beginPath(); ctx.ellipse(x,y,radius,radius*.37,-.11,from,to);
      ctx.lineWidth = 2.7; ctx.strokeStyle = 'rgba(34,91,87,.37)'; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x,y-.65,radius,radius*.37,-.11,from,to);
      ctx.lineWidth = 1.4; ctx.strokeStyle = '#d3ead7'; ctx.stroke();
    }
  }
  ctx.restore();
}

function drawGuide(ctx, player, guide, t) {
  const dx = guide.x - player.x, dy = guide.y - player.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 32) return;
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(Math.atan2(dy, dx));
  // Little pairs of gold leaves rest directly on the safe route to the next turn.
  for (let i = 0; i < 3; i++) {
    const x = 31 + i * 15;
    if (x > distance - 5) break;
    ctx.globalAlpha = .74 + .13 * Math.sin(t * 2.9 - i * .68);
    polygon(ctx, [[x-3,-3.4],[x+3.2,0],[x-3,3.4],[x-1.2,0]], '#f7d78b', '#725733', .8);
  }
  ctx.restore();
}

function drawPulse(ctx, player, pulse, reduced, chapter) {
  if (pulse <= 0) return;
  const water = chapter === 3;
  const reach = chapter === 1 ? LANTERN_RADIUS : water ? OUTLET_RADIUS : STUDY_RADIUS;
  const progress = clamp(1 - pulse / PULSE_DURATION, 0, 1);
  const radius = reduced ? reach : 10 + (reach - 10) * (1 - (1 - progress) ** 2);
  const strength = (1 - progress) ** .7;
  ctx.save();
  ctx.translate(player.x, player.y);
  const ring = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  ring.addColorStop(0, 'rgba(255,222,138,0)');
  ring.addColorStop(.74, water ? 'rgba(144,229,216,.025)' : 'rgba(255,206,108,.025)');
  ring.addColorStop(.97, water ? 'rgba(163,241,225,.23)' : 'rgba(255,212,123,.23)');
  ring.addColorStop(1, water ? 'rgba(197,249,232,.06)' : 'rgba(255,219,143,.05)');
  ctx.globalAlpha = strength;
  ellipse(ctx, 0, 0, radius, radius, ring);
  ctx.lineWidth = reduced ? 1.5 : 1.6 + strength;
  ctx.strokeStyle = water ? '#c5f4e5' : '#ffe6a6';
  ctx.beginPath(); ctx.arc(0,0,radius,0,turn); ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = i * turn / 12 + .22;
    const x = Math.cos(a)*radius, y = Math.sin(a)*radius;
    polygon(ctx, [[x,y-2.1],[x+1.2,y],[x,y+2.1],[x-1.2,y]], water ? '#d8f6ee' : '#fff2c0');
  }
  ctx.restore();
}

// Painted maps use the same articulated models on a fixed oblique projection.
function paintCharacter(ctx, model, lamp, pixelRatio) {
  const base = model.anchor;
  const camera = {
    groundHeight: () => base.z,
    project(x, y, z = base.z) {
      const dy=y-base.y, rise=z-base.z;
      return {x,y:base.y+.66*dy-.88*rise,depth:1000-.88*dy-.66*rise,scale:1};
    },
  };
  if (model.emitter && lamp) {
    const light=camera.project(lamp.x,lamp.y,lamp.z);
    glow(ctx,light.x,light.y,18,'rgba(255,205,112,.23)','rgba(247,178,65,.08)','rgba(247,178,65,0)');
  }
  drawMeshCharacter(ctx,model,camera,lamp,pixelRatio);
}

function drawWisp(ctx, wisp, trail, t) {
  if (wisp.dispelled > 0) return;
  const clock = t + wisp.place * 1.7;
  ctx.save();
  // The fading tail follows the mist's actual footsteps, even when the patrol turns.
  for (let i = 0; i < trail.length; i++) {
    const u = (i + 1) / (trail.length + 1), point = trail[i];
    ellipse(ctx, point.x, point.y - 7 + Math.sin(clock*3+i*.6)*2, 3+u*11, 1.5+u*3, 'rgba(175,207,225,'+(.018+u*.055)+')');
  }
  ctx.translate(wisp.x,wisp.y);
  glow(ctx,0,-3,MIST_RADIUS,'rgba(159,182,218,.29)','rgba(135,177,210,.15)','rgba(112,160,195,0)');
  const breeze = Math.sin(clock*2.2) * 3.4;
  for (let band = 0; band < 3; band++) {
    const x = Math.sin(clock*1.8+band*1.6) * 4;
    const y = band*4.8 - 13 + Math.sin(clock*2.7+band)*2;
    const span = 28 - band*5;
    ctx.beginPath(); ctx.moveTo(x-span-5,y+3);
    ctx.bezierCurveTo(x-span*.5,y+5+breeze,x-span*.2,y-10,x+span*.4,y-5);
    ctx.quadraticCurveTo(x+span*.7,y-4.5,x+span,y-9+breeze);
    ctx.quadraticCurveTo(x+span*.6,y+1.5,x+span*.25,y-1.3);
    ctx.bezierCurveTo(x-span*.25,y-5,x-span*.42,y+9,x-span-5,y+3);
    ctx.fillStyle = ['rgba(202,225,236,.48)','rgba(175,208,225,.52)','rgba(131,181,202,.39)'][band];
    ctx.fill();
  }
  ellipse(ctx, -1, -8 + Math.sin(clock*2), 2.2, 1.2, 'rgba(222,241,246,.91)');
  ctx.restore();
}

const fireflies = Array.from({length: 56}, (_, i) => ({
  x: ((i * .61803399 + .14) % 1) * WORLD.width,
  y: ((i * .75487767 + .28) % 1) * WORLD.height,
  phase: i * 2.39996,
}));

export function createScene(canvas, images, reducedMotion = false) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const updateCharacters = createTrailCharacters();
  const magic = createValleyMagic();
  const mapCamera = {
    groundHeight: () => 0,
    project: (x,y,z=0) => ({x, y:y-.88*z, depth:2000-y, scale:1}),
  };
  let left = 0, top = 0, baseScale = 1, screenX = 0, screenY = 0;
  let previousGame, needsSnap = true, guide, guideRefresh = -1, guideState = '';
  let channels = [];
  let wispTrails = [], lastTrailTime = -1;
  let width = 0, height = 0, dpr = 0, vignette;

  function snap() {
    needsSnap = true;
    guideRefresh = -1;
    lastTrailTime = -1;
    wispTrails = [];
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return false;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (w === width && h === height && ratio === dpr &&
      canvas.width === Math.round(w*ratio) && canvas.height === Math.round(h*ratio)) return true;
    width = w; height = h; dpr = ratio;
    canvas.width = Math.round(width*dpr);
    canvas.height = Math.round(height*dpr);
    const viewWidth = clamp(480 * (width/height), 450, 960);
    baseScale = Math.max(width/viewWidth, width/WORLD.width, height/WORLD.height);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    vignette = ctx.createRadialGradient(width*.5,height*.48,Math.min(width,height)*.22,width*.5,height*.48,Math.hypot(width,height)*.55);
    vignette.addColorStop(0,'rgba(9,26,32,0)');
    vignette.addColorStop(.65,'rgba(9,26,32,.035)');
    vignette.addColorStop(1,'rgba(7,22,30,.23)');
    return true;
  }

  function draw(game, dt = 0) {
    if (!resize()) return;
    if (game !== previousGame) {
      snap();
      previousGame = game;
      channels = game.level.waterPaths.map(measureChannel);
    }
    const { chapter, player, sites } = game;
    const water = chapter === 3;
    const basin = game.level.basinSurface;
    const finale = game.finale;
    const cameraTime = finale ? reducedMotion ? 1 : clamp(finale.elapsed/.9,0,1) : 0;
    const ease = cameraTime*cameraTime*(3-2*cameraTime);
    // Look down the last stretch while it fills. The first ripple and its sound
    // then land in the same shot even when Maya follows on the far side of the bank.
    const lastDelivery = game.flow && game.flow.segment === game.level.waterPaths.length-1;
    const approach = lastDelivery && !reducedMotion ? clamp((game.flow.progress-.68)/.32,0,1) : 0;
    const focus = finale ? .84+.16*ease : .84*approach*approach*(3-2*approach);
    // Frame both the pool and its observer when she arrives on the far bank.
    // On a particularly narrow screen, keep the water and its ripples in view.
    const shotWidth = basin ? Math.max(340,Math.abs(player.x-basin.x)+180) : 340;
    const basinScale = Math.max(baseScale, Math.min(baseScale*1.28, width/shotWidth));
    const scale = between(baseScale,basinScale,ease);
    const visibleWidth = width/scale, visibleHeight = height/scale;
    let focusX = player.x;
    if (focus) {
      const halfWidth = width/basinScale/2;
      const twoShot = clamp(basin.x,player.x-halfWidth+25,player.x+halfWidth-25);
      const margin = Math.max(0,halfWidth-142);
      focusX = between(player.x,clamp(twoShot,basin.x-margin,basin.x+margin),focus);
    }
    const focusY = focus ? between(player.y,basin.y,focus) : player.y;
    const targetX = clamp(focusX - visibleWidth*.5,0,WORLD.width-visibleWidth);
    const targetY = clamp(focusY - visibleHeight*(.57-.07*focus),0,WORLD.height-visibleHeight);
    const blend = needsSnap || reducedMotion ? 1 : 1 - Math.exp(-Math.min(dt,.2)*8.5);
    left = between(left,targetX,blend); top = between(top,targetY,blend);
    // A rotation/resize can move a world edge inside the viewport in one frame.
    left = clamp(left,0,WORLD.width-visibleWidth); top = clamp(top,0,WORLD.height-visibleHeight);
    needsSnap = false;
    screenX = (player.x-left)*scale; screenY = (player.y-top)*scale;
    const t = reducedMotion ? 0 : game.time;
    const cast = updateCharacters(game, mapCamera, dt, reducedMotion, true);
    cast.push(...magic(game,mapCamera,reducedMotion));
    const inView = (x,y,margin=65) => x>left-margin && y>top-margin && x<left+visibleWidth+margin && y<top+visibleHeight+margin;

    ctx.setTransform(dpr*scale,0,0,dpr*scale,-left*dpr*scale,-top*dpr*scale);
    ctx.imageSmoothingEnabled = true;
    const background = images[chapter] ?? (chapter === 1 ? images.map : water ? images.spring : images.remembered);
    ctx.drawImage(background, 0, 0, WORLD.width, WORLD.height);
    ctx.fillStyle = chapter === 1 ? 'rgba(12, 27, 49, .17)' : water ? 'rgba(27, 62, 64, .055)' : 'rgba(90, 57, 25, .04)';
    ctx.fillRect(left, top, visibleWidth, visibleHeight);
    if (chapter === 1) {
      if (inView(HOME.x,HOME.y)) drawHearth(ctx,t);
      LANDMARKS.forEach((p,i)=>{ if (inView(p.x,p.y)) drawSign(ctx,p,i); });
    } else {
      if (water) drawWater(ctx,channels,game,t);
      if (finale) drawBasinRipples(ctx,basin,finale.elapsed,reducedMotion);
      const readyToReturn = !game.level.explore && !water && game.progress === sites.length;
      const exit = game.level.exit;
      if (readyToReturn && inView(exit.x,exit.y)) drawDestination(ctx,exit,water,t);
    }

    const state = game.level.explore ? game.pinned : (chapter === 1 ? game.cubs : sites).map(actor=>actor.status).join('/') + game.waterDelivered;
    if (game.level.explore && !game.pinned) guide = null;
    else if (!game.finished && !finale) {
      if (game.time>=guideRefresh || state!==guideState || !guide) {
        guide=waypoint(game); guideRefresh=game.time+.12; guideState=state;
      }
      if (!game.level.explore) drawGuide(ctx,player,guide,t);
    }
    if (!game.level.explore) drawPulse(ctx,player,game.pulse,reducedMotion,chapter);

    const sample = game.time-lastTrailTime >= .12 || lastTrailTime < 0;
    for (const wisp of game.wisps) {
      const trail = wispTrails[wisp.place] ??= [];
      if (wisp.dispelled>0 || reducedMotion) trail.length=0;
      else if (sample) {
        trail.push({x:wisp.x,y:wisp.y});
        if (trail.length>12) trail.shift();
      }
      if (inView(wisp.x,wisp.y)) drawWisp(ctx,wisp,trail,t);
    }
    if (sample) lastTrailTime=game.time;

    // Ground contacts set the drawing order with the illustrated landmarks.
    const actors = [...(game.level.explore ? [] : sites), ...cast.map(model => ({...model.anchor,model}))].sort((a,b)=>a.y-b.y);
    const lamp = cast[0].emitter && {...cast[0].emitter,pulse:game.pulse/PULSE_DURATION};
    const cues = game.level.explore ? terraceCues(game,mapCamera,reducedMotion,guide,lamp) : [];
    for (const cue of cues) if (cue.ground) cue.draw(ctx);
    for (const actor of actors) {
      if (!inView(actor.x,actor.y,95)) continue;
      if (actor.model) paintCharacter(ctx, actor.model, lamp, Math.min(2,dpr*scale));
      else if (water) drawWaterControl(ctx,actor,t);
      else drawSiteBadge(ctx,actor.x-15,actor.y-38,actor.status,actor.progress,false,t);
    }
    for (const cue of cues) if (!cue.ground) cue.draw(ctx);
    for (const fly of fireflies) {
      if (!inView(fly.x,fly.y,8)) continue;
      const light = (Math.sin(t*1.15+fly.phase)+1)/2;
      if (light<.4) continue;
      const x=fly.x+Math.sin(t*.65+fly.phase)*3, y=fly.y+Math.cos(t*.9+fly.phase)*2;
      ellipse(ctx,x,y,2.8,2.4,'rgba(248,209,128,'+(light*.11)+')');
      ellipse(ctx,x,y,.85,.85,'rgba(255,222,151,'+(light*.82)+')');
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle=vignette; ctx.fillRect(0,0,width,height);
  }

  return {
    draw, snap,
    setReducedMotion(reduce) { reducedMotion = reduce; },
    getPlayerScreen() {
      const bounds = canvas.getBoundingClientRect();
      return {x:bounds.left+screenX, y:bounds.top+screenY};
    },
  };
}
