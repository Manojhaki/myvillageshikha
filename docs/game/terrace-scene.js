import { waypoint, PULSE_DURATION } from './trail.js';
import { createTerraceCamera } from './terrace-camera.js';
import { createTerraceWorld } from './terrace-world.js';
import { terraceCues } from './terrace-actors.js';
import { createValleyMagic } from './valley-magic.js';
import { createTrailCharacters } from './trail-characters.js';
import { drawMeshCharacter } from './character-raster.js';
import { createTerraceSurface } from './terrace-surface.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
function smoothstep(low, high, value) {
  const t = clamp((value-low)/(high-low),0,1);
  return t*t*(3-2*t);
}

// Crop the distant ridges from Shikha's paintings; the foreground belongs to the modeled set.
function paintSky(ctx, width, height, drift, focusY, painting, chapter) {
  const horizon = chapter === 1 ? '#677e81' : chapter === 2 ? '#a4b5a1' : '#8faea8';
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 0, width, height);
  if (!painting) return;

  if (chapter !== 1) {
    // Above Aama's terrace roofs, the distant snow range moves with a slower parallax.
    const span = Math.max(width * 1.22, height * 1.5);
    const sw = painting.width * .79, sh = painting.height * .35;
    const band = sh * span / sw;
    const left = (width - span) / 2 - drift * .045;
    ctx.drawImage(painting, painting.width * .195, painting.height * .065, sw, sh, left, 0, span, band);
    const haze = ctx.createLinearGradient(0, 0, 0, band);
    haze.addColorStop(0, chapter === 2 ? 'rgba(255,222,166,.13)' : 'rgba(185,218,207,.11)');
    haze.addColorStop(1, horizon);
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, width, band);
    return;
  }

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
function prepareFaces(world, groundHeight) {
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
  const {width,height,lamp,daylight} = frame;
  const redLight = .84+.12*daylight, greenLight = .89+.08*daylight;
  const fogColor = [92+45*daylight,117+29*daylight,125+9*daylight];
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
    const dist = lamp && receivesLamp ? Math.hypot(x-lamp.x,y-lamp.y,z-lamp.z) : Infinity;
    const warmth = lamp ? Math.max(0,1-dist/(85+lamp.pulse*125)) ** 1.7 * (.68+lamp.pulse*.65) : 0;
    const fog = clamp((depth-430)/1150,0,.53);
    const [r,g,b] = face.rgb;
    const channel = (n,target,light) => Math.round(clamp(n+(target-n)*fog+light*warmth,0,255));
    const red = channel(r*redLight,fogColor[0],133);
    const green = channel(g*greenLight,fogColor[1],75);
    const blue = channel(b*.97,fogColor[2],23);
    ctx.fillStyle = 'rgb('+red+','+green+','+blue+')';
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
  // Rills and sketches on the later trails belong under the banks, props and Maya.
  if (frame.chapter !== 1) {
    for (const job of actors) if (job.ground) job.draw(ctx);
  }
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
  if (lamp) {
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
  }
  const crossing = projectFaces(mesh.props).concat(frame.chapter === 1 ? actors : actors.filter(job => !job.ground));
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

export function createTerraceScene(canvas, images, reducedMotion, chapter = 1) {
  const ctx = canvas.getContext('2d', {alpha:false});
  let world = createTerraceWorld(chapter);
  let camera = createTerraceCamera(world.groundHeight);
  const surface = createTerraceSurface(world, canvas);
  const updateCharacters = createTrailCharacters();
  const magic=createValleyMagic();
  let softwareMesh, playerScreen, guide, lastState, gameBefore;
  let guideTime = -1, width, height, dpr, vignette;
  let quality=1,slowFrames=0,fastFrames=0;
  // Preserve the HUD and projection in CSS pixels. Lower the render buffer
  // only after sustained missed frames and recover slowly to avoid flicker.
  function renderRatio(dt) {
    if(dt>0 && dt<.1 && surface?.available) {
      slowFrames=dt>1/47?slowFrames+1:Math.max(0,slowFrames-1);
      fastFrames=dt<1/56?fastFrames+1:0;
      if(slowFrames>24 && quality>.66) {
        quality=Math.max(.66,quality-.17);slowFrames=fastFrames=0;
      } else if(fastFrames>220 && quality<1) {
        quality=Math.min(1,quality+.17);slowFrames=fastFrames=0;
      }
    }
    return Math.min(window.devicePixelRatio || 1,1.5)*quality;
  }
  function snap() {
    camera.snap(); guideTime = -1; guide = null; playerScreen = null;
  }
  function setChapter(id) {
    if (chapter === id) return;
    world = createTerraceWorld(id);
    camera = createTerraceCamera(world.groundHeight);
    surface?.setWorld(world);
    softwareMesh = null;
    chapter = id;
    snap();
  }
  function draw(game, dt = 0) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = renderRatio(dt);
    if (width !== w || height !== h || ratio !== dpr) {
      width=w; height=h; dpr=ratio;
      canvas.width=Math.round(w*ratio); canvas.height=Math.round(h*ratio);
      ctx.setTransform(dpr,0,0,dpr,0,0);
      vignette=ctx.createRadialGradient(w*.5,h*.46,Math.min(w,h)*.22,w*.5,h*.48,Math.hypot(w,h)*.58);
      vignette.addColorStop(0,'rgba(21,28,42,0)'); vignette.addColorStop(1,'rgba(19,27,38,.23)');
    }
    // The illustrated fallback can also resize this display canvas.
    if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
      canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    if (gameBefore !== game) { setChapter(game.chapter); snap(); gameBefore=game; }
    const {player} = game;
    const approachingBasin = game.flow?.segment === game.level.waterPaths.length - 1;
    const reveal = game.finale ? 1 : approachingBasin && !reducedMotion ? smoothstep(.68,1,game.flow.progress) : 0;
    camera.update(player,w,h,dt,reducedMotion,game.level.basinSurface,reveal);
    playerScreen=camera.project(player.x,player.y);
    const state = chapter === 1 ? game.cubs.map(c => c.status).join('/') : game.level.explore ? game.pinned : game.progress;
    if(game.level.explore && !game.pinned)guide=null;
    else if (!guide || state !== lastState || game.time >= guideTime) {
      guide = waypoint(game); guideTime=game.time+.12; lastState=state;
    }
    const characters = updateCharacters(game,camera,dt,reducedMotion,!surface?.available);
    characters.push(...magic(game,camera,reducedMotion));
    const emitter = characters[0].emitter;
    const warmth=game.gift?.hero==='aama' ? .67:0;
    const lamp = emitter && {...emitter,pulse:Math.max(warmth,clamp(game.pulse/PULSE_DURATION,0,1))};
    const jobs = terraceCues(game,camera,reducedMotion,guide,lamp,world.chimneys);
    const forest=game.level.explore ? smoothstep(340,710,player.y) : 0;
    const daylight = game.level.explore ? .11+.88*forest : chapter === 1 ? 0 : chapter === 2 || chapter===4 ? 1 : chapter===5 ? .04 : .65;
    const frame = {width,height,dpr,lamp,player,characters,chapter,daylight,wind:reducedMotion ? -1 : game.time};
    if(game.level.explore && forest<1) {
      paintSky(ctx,w,h,player.x-750,player.y,images.skyline,1);
      ctx.globalAlpha=forest;
    }
    paintSky(ctx,w,h,player.x-750,player.y,chapter === 1 || chapter===5 ? images.skyline : images.hillside,chapter===5 ? 1 : chapter);
    ctx.globalAlpha=1;
    if (!surface?.draw(ctx,camera,jobs,frame)) {
      softwareMesh ??= prepareFaces(world,camera.groundHeight);
      drawSoftware(ctx,softwareMesh,camera,jobs,frame);
    }
    ctx.fillStyle=vignette; ctx.fillRect(0,0,w,h);
  }
  return {
    draw, snap, setChapter,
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
