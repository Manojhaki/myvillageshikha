import { waypoint, PULSE_DURATION } from './trail.js';
import { createTerraceCamera, groundHeight } from './terrace-camera.js';
import { createTerraceWorld } from './terrace-world.js';
import { terraceCues } from './terrace-actors.js';
import { createTrailCharacters } from './trail-characters.js';
import { drawMeshCharacter } from './character-raster.js';
import { createTerraceSurface } from './terrace-surface.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
function smoothstep(low, high, value) {
  const t = clamp((value-low)/(high-low),0,1);
  return t*t*(3-2*t);
}

// The distant ridges come from Shikha's existing dusk painting. Only the middle
// valley enters the shot; the foreground trunks belong to the modeled set.
function paintSky(ctx, width, height, drift, focusY, painting) {
  ctx.fillStyle = '#677e81';
  ctx.fillRect(0, 0, width, height);
  if (!painting) return;

  const drawWidth = Math.max(width * 1.22, height * 1.26);
  const cropWidth = painting.width * .415;
  const scale = drawWidth / cropWidth;
  const drawHeight = painting.height * .47 * scale;
  const left = (width - drawWidth) * .5 - drift * .075;
  const top = height * .015 + (focusY - 600) * .02 - 65 * scale;
  ctx.drawImage(painting, painting.width * .343, painting.height * .083,
    cropWidth, painting.height * .47, left, top, drawWidth, drawHeight);

  // Valley haze joins the painted foothills to the far edge of the terrain.
  const haze = ctx.createLinearGradient(0, 0, 0, Math.max(1, top + drawHeight));
  haze.addColorStop(0, 'rgba(138,146,162,.12)');
  haze.addColorStop(.38, 'rgba(120,145,150,.38)');
  haze.addColorStop(1, '#677e81');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, width, Math.max(0, top + drawHeight));
}

// The software path uses the same mesh, elevations, lens and actor positions on
// browsers without WebGL2. Index vertices once so adjacent faces share projections.
function prepareFaces(world) {
  const vertices = [], indices = new Map();
  function vertex(point) {
    const key = point.join(' ');
    if (!indices.has(key)) { indices.set(key, vertices.length); vertices.push(point); }
    return indices.get(key);
  }
  function face(f) {
    const center = [0,0,0];
    for (const point of f.points) for (let axis=0; axis<3; axis++) center[axis] += point[axis] / f.points.length;
    const hex = parseInt(f.color.slice(1),16);
    return {indices:f.points.map(vertex), center, sortAt:f.sortAt, layer:f.layer || 0,
      rgb:[hex >> 16,(hex >> 8) & 255,hex & 255]};
  }
  const shadows = [];
  for (const prop of world.props) {
    if (!prop.points.some(([x,y,z]) => z-groundHeight(x,y) > 20)) continue;
    const outline = prop.points.map(([x,y,z]) => {
      const rise = Math.max(0,z-groundHeight(x,y));
      const sx = x+rise*.41, sy = y+rise*.24;
      return [sx,sy,groundHeight(sx,sy)];
    });
    let area = 0;
    for (let i=0; i<outline.length; i++) {
      const a=outline[i], b=outline[(i+1)%outline.length];
      area += a[0]*b[1]-a[1]*b[0];
    }
    if (Math.abs(area)<3) continue;
    if (area<0) outline.reverse();
    shadows.push(outline.map(vertex));
  }
  return {vertices, ground:world.ground.map(face), props:world.props.map(face), shadows};
}

function drawSoftware(ctx, mesh, camera, actors, frame) {
  const {width,height,lamp} = frame;
  const projected = mesh.vertices.map(p => camera.project(...p));
  function projectFaces(faces) {
    const visible = [];
    for (const face of faces) {
      let points = face.indices.map(i => projected[i]);
      if (points.every(p => p.depth < 2)) continue;
      if (points.some(p => p.depth < 2)) {
        const clipped = [];
        for (let i=0; i<points.length; i++) {
          const j=(i+1)%points.length, a=points[i], b=points[j];
          if (a.depth>=2) clipped.push(a);
          if ((a.depth>=2) === (b.depth>=2)) continue;
          const t=(2-a.depth)/(b.depth-a.depth);
          const from=mesh.vertices[face.indices[i]], to=mesh.vertices[face.indices[j]];
          clipped.push(camera.project(...from.map((v,axis) => v+(to[axis]-v)*t)));
        }
        points=clipped;
      }
      if (points.every(p => p.x < 0) || points.every(p => p.x > width)
        || points.every(p => p.y < 0) || points.every(p => p.y > height)) continue;
      const depth = face.sortAt ? camera.project(...face.sortAt).depth
        : points.reduce((total,p) => total+p.depth,0) / points.length;
      visible.push({face,points,depth,layer:face.layer});
    }
    return visible;
  }
  function drawFace(job, receivesLamp = true) {
    const {face,points,depth} = job;
    const [x,y,z] = face.center;
    const dist = Math.hypot(x-lamp.x,y-lamp.y,z-lamp.z);
    const warmth = receivesLamp ? Math.max(0,1-dist/(85+lamp.pulse*125)) ** 1.7 * (.68+lamp.pulse*.65) : 0;
    const fog = clamp((depth-430)/1150,0,.53);
    const [r,g,b] = face.rgb;
    const channel = (n,target,light) => Math.round(clamp(n+(target-n)*fog+light*warmth,0,255));
    ctx.fillStyle = 'rgb('+channel(r*.84,92,133)+','+channel(g*.89,117,75)+','+channel(b*.97,125,23)+')';
    ctx.globalAlpha = smoothstep(-195,55,y)*smoothstep(-305,-45,x)*(1-smoothstep(1550,1800,x));
    ctx.beginPath(); ctx.moveTo(points[0].x,points[0].y);
    for (let i=1;i<points.length;i++) ctx.lineTo(points[i].x,points[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle=ctx.fillStyle; ctx.lineWidth=.45; ctx.stroke();
    ctx.globalAlpha=1;
  }
  const ground = projectFaces(mesh.ground);
  ground.sort((a,b) => a.layer-b.layer || b.depth-a.depth);
  for (const job of ground) drawFace(job,false);
  ctx.beginPath();
  for (const outline of mesh.shadows) {
    const points = outline.map(i => projected[i]);
    if (points.some(p => p.depth < 2) || points.every(p => p.x < 0) || points.every(p => p.x > width)
      || points.every(p => p.y < 0) || points.every(p => p.y > height)) continue;
    ctx.moveTo(points[0].x,points[0].y);
    for (let i=1; i<points.length; i++) ctx.lineTo(points[i].x,points[i].y);
    ctx.closePath();
  }
  ctx.fillStyle='rgba(17,39,55,.28)'; ctx.fill();
  const pool = camera.project(lamp.x,lamp.y);
  const east = camera.project(lamp.x+1,lamp.y), south = camera.project(lamp.x,lamp.y+1);
  const radius = 63+lamp.pulse*86;
  ctx.save();
  ctx.transform(east.x-pool.x,east.y-pool.y,south.x-pool.x,south.y-pool.y,pool.x,pool.y);
  const light = ctx.createRadialGradient(0,0,1,0,0,radius);
  light.addColorStop(0,'rgba(255,184,78,.49)');
  light.addColorStop(.45,'rgba(255,177,66,.22)');
  light.addColorStop(1,'rgba(255,177,66,0)');
  ctx.fillStyle=light; ctx.fillRect(-radius,-radius,radius*2,radius*2); ctx.restore();
  const crossing = projectFaces(mesh.props).concat(actors);
  for (const model of frame.characters) {
    const {x,y,z}=model.anchor;
    const feet=camera.project(x,y,z);
    const margin=90*feet.scale;
    if (feet.depth<2 || feet.x < -margin || feet.x>width+margin || feet.y < -margin || feet.y>height+margin) continue;
    crossing.push({depth:feet.depth, draw:pen => drawMeshCharacter(pen,model,camera,lamp,frame.dpr)});
  }
  crossing.sort((a,b) => b.depth-a.depth);
  for (const job of crossing) {
    if (job.draw) job.draw(ctx);
    else drawFace(job);
  }
}

export function createTerraceScene(canvas, images, reducedMotion) {
  const ctx = canvas.getContext('2d', {alpha:false});
  const camera = createTerraceCamera(), world = createTerraceWorld();
  const surface = createTerraceSurface(world, canvas);
  const updateCharacters = createTrailCharacters();
  let softwareMesh, playerScreen, guide, lastState, gameBefore;
  let guideTime = -1, width, height, dpr, vignette;
  function snap() {
    camera.snap(); guideTime = -1; guide = null; playerScreen = null;
  }
  function draw(game, dt = 0) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    if (width !== w || height !== h || ratio !== dpr) {
      width=w; height=h; dpr=ratio;
      canvas.width=Math.round(w*ratio); canvas.height=Math.round(h*ratio);
      ctx.setTransform(dpr,0,0,dpr,0,0);
      vignette=ctx.createRadialGradient(w*.5,h*.46,Math.min(w,h)*.22,w*.5,h*.48,Math.hypot(w,h)*.58);
      vignette.addColorStop(0,'rgba(21,28,42,0)'); vignette.addColorStop(1,'rgba(19,27,38,.23)');
    }
    // The other chapters share the display canvas and may have resized its bitmap.
    if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
      canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    if (gameBefore !== game) { snap(); gameBefore=game; }
    const {player} = game;
    camera.update(player,w,h,dt,reducedMotion);
    playerScreen=camera.project(player.x,player.y);
    const state = game.cubs.map(c => c.status).join('/');
    if (!guide || state !== lastState || game.time >= guideTime) {
      guide = waypoint(game); guideTime=game.time+.12; lastState=state;
    }
    const characters = updateCharacters(game,camera,dt,reducedMotion,!surface);
    const lamp = {...characters[0].emitter,pulse:clamp(game.pulse/PULSE_DURATION,0,1)};
    const jobs = terraceCues(game,camera,reducedMotion,guide,lamp);
    const frame = {width,height,dpr,lamp,player,characters};
    paintSky(ctx,w,h,player.x-750,player.y,images.skyline);
    if (!surface?.draw(ctx,camera,jobs,frame)) {
      softwareMesh ??= prepareFaces(world);
      drawSoftware(ctx,softwareMesh,camera,jobs,frame);
    }
    ctx.fillStyle=vignette; ctx.fillRect(0,0,w,h);
  }
  return {
    draw, snap,
    setReducedMotion(value) { reducedMotion=value; },
    getPlayerScreen() {
      if (!playerScreen) return null;
      const rect=canvas.getBoundingClientRect();
      return {x:rect.left+playerScreen.x,y:rect.top+playerScreen.y};
    },
    mouseMove(dx,dy) {
      if (!playerScreen) return null;
      // Sample the ground immediately around Maya, even for clicks high in the sky.
      const distance=Math.hypot(dx,dy), step=Math.min(24,distance);
      if (distance < 5) return {x:0,y:0};
      const target=camera.unproject(playerScreen.x+dx*step/distance,playerScreen.y+dy*step/distance);
      const x=target.x-gameBefore.player.x, y=target.y-gameBefore.player.y;
      const speed=Math.min(1,distance/40)/Math.max(.001,Math.hypot(x,y));
      return {x:x*speed,y:y*speed};
    },
  };
}
