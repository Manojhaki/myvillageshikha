import { HOME, LANTERN_RADIUS, MIST_RADIUS, PULSE_DURATION, WATER_FOLLOW_RADIUS } from './trail.js';
import { HEARTH } from './chapters.js';
import { groundHeight } from './terrace-camera.js';
const circle = 2 * Math.PI;
const badgeSides = new WeakMap();
const waterCourses = new WeakMap();
// Grass and low branches alongside the Cedar Hollow trail. The last coordinate
// is the hover height above the local terrain.
const fireflyPerches = [
  [563,752,17], [433,689,36], [385,653,15], [231,553,28], [248,506,16],
  [197,473,38], [227,439,23], [302,400,31], [350,375,18], [428,355,34],
];


function valleyHaze(distance) {
  const amount = Math.max(0, Math.min(1, (distance - 215) / 510));
  return amount*amount*(3-2*amount);
}

function line(ctx, points, close = false) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  if (close) ctx.closePath();
}

function glow(ctx, x, y, radius, inner, outer) {
  const brush = ctx.createRadialGradient(x, y, 0, x, y, radius);
  brush.addColorStop(0, inner);
  brush.addColorStop(.38, outer);
  brush.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = brush;
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

function groundRing(camera, x, y, rx, ry, samples) {
  return Array.from({length:samples}, (_, i) => {
    const angle = i * circle / samples;
    return camera.project(x + Math.cos(angle) * rx, y + Math.sin(angle) * ry);
  });
}

function bounds(points, padX, padY = padX) {
  const left = Math.min(...points.map(p => p.x)) - padX;
  const top = Math.min(...points.map(p => p.y)) - padY;
  return {
    x: Math.floor(left), y: Math.floor(top),
    width: Math.ceil(Math.max(...points.map(p => p.x)) + padX - left) + 1,
    height: Math.ceil(Math.max(...points.map(p => p.y)) + padY - top) + 1,
  };
}

function addJob(jobs, point, draw, box, ground = false) {
  if (point.depth <= 1) return;
  jobs.push({ depth: point.depth, foot: point, ground, bounds:box, draw(ctx) {
    ctx.save();
    draw(ctx);
    ctx.restore();
  } });
}

function addMote(jobs, camera, lamp, pulse) {
  if (!lamp) return;
  const light = camera.project(lamp.x,lamp.y,lamp.z);
  const radius = (7 + pulse*5)*light.scale;
  if (light.depth<=1 || radius<.5) return;
  addJob(jobs,light,ctx => {
    glow(ctx,light.x,light.y,radius,'rgba(255,224,143,.38)','rgba(255,188,81,.10)');
  },bounds([light],radius+1));
}

function addCubBadges(jobs, game, camera, t) {
  const playerFeet = camera.project(game.player.x,game.player.y);
  const playerHead = camera.project(game.player.x,game.player.y,groundHeight(game.player.x,game.player.y)+60);
  for (const cub of game.cubs) {
    const scared = cub.status === 'scared';
    if (!scared && cub.status !== 'lost') continue;
    const distance = Math.hypot(cub.x-game.player.x,cub.y-game.player.y);
    const alpha = Math.min(1,(280-distance)/45);
    if (alpha<=0) continue;
    const p = camera.project(cub.x,cub.y,groundHeight(cub.x,cub.y)+37+Math.sin(t*2+cub.place)*.7);
    if (p.depth<=1) continue;
    let offset = 0;
    const width = (playerFeet.y-playerHead.y)*.22 + p.scale*7;
    const dx = p.x - playerFeet.x;
    if (p.depth>playerHead.depth && p.y>playerHead.y && p.y<playerFeet.y && Math.abs(dx)<width) {
      if (!badgeSides.has(cub) || Math.abs(dx)>4*p.scale) badgeSides.set(cub,dx>=0?1:-1);
      const sign=badgeSides.get(cub);
      offset=sign*(width-sign*dx);
    }
    const center={x:p.x+offset,y:p.y};
    addJob(jobs,p,ctx => {
      ctx.globalAlpha=alpha;
      ctx.strokeStyle='#79563b'; ctx.lineWidth=Math.max(.8,p.scale);
      if (Math.abs(offset)>4*p.scale) {
        line(ctx,[{x:p.x,y:p.y+4*p.scale},center]); ctx.stroke();
      }
      ctx.translate(center.x,center.y); ctx.scale(p.scale,p.scale);
      line(ctx,[{x:0,y:-5.6},{x:5.3,y:0},{x:0,y:5.6},{x:-5.3,y:0}],true);
      ctx.fillStyle=scared?'#ad5b48':'#f6ce82'; ctx.fill(); ctx.stroke();
      ctx.fillStyle=scared?'#fff2ce':'#916237';
      ctx.fillRect(-.75,-2.6,1.5,scared?2.9:5.2);
      if (scared) ctx.fillRect(-.7,1.4,1.4,1.3);
      else ctx.fillRect(-2.1,-.65,4.2,1.3);
    },bounds([p,center],8*p.scale+1));
  }
}

function addWisps(jobs,game,camera,t) {
  for (const wisp of game.wisps) {
    if (wisp.dispelled > 0) continue;
    const base = camera.project(wisp.x,wisp.y);
    const haze = valleyHaze(Math.hypot(wisp.x-game.player.x,wisp.y-game.player.y));
    addJob(jobs,base,ctx => {
      ctx.globalAlpha = 1-.88*haze;
      const clock = t*1.75+wisp.place*2.1;
      const center = camera.project(wisp.x,wisp.y,groundHeight(wisp.x,wisp.y)+12+2*Math.sin(clock));
      ctx.translate(center.x,center.y); ctx.scale(center.scale,center.scale);
      glow(ctx,0,0,MIST_RADIUS*.9,'rgba(168,206,218,.28)','rgba(157,197,217,.11)');
      ctx.lineCap = 'round';
      for (let i=0;i<3;i++) {
        const span = 29-4*i, y = i*4-6, bend = Math.sin(clock+i)*3.1;
        ctx.beginPath(); ctx.moveTo(-span,y+4);
        ctx.bezierCurveTo(-span*.44,y+8+bend,-span*.28,y-9,span*.17,y-4);
        ctx.quadraticCurveTo(span*.74,y,span,y-7+bend);
        ctx.bezierCurveTo(span*.48,y+4,0,y-6,-span*.52,y+4);
        ctx.quadraticCurveTo(-span*.77,y+7,-span,y+4);
        ctx.fillStyle = ['rgba(186,212,222,.46)','rgba(214,233,234,.62)','rgba(134,183,205,.49)'][i];
        ctx.fill();
      }
    },bounds([base],MIST_RADIUS*1.2*base.scale));
  }
}

function addFireflies(jobs, player, camera, time) {
  for (const [i,[x,y,height]] of fireflyPerches.entries()) {
    if ((x-player.x)**2 + (y-player.y)**2 > 300**2) continue;
    const phase = i * 2.39996;
    const light = Math.max(0,Math.sin(time*(.73+.06*(i%3))+phase));
    if (light < .16) continue;
    const px = x+4*Math.sin(time*.51+phase);
    const py = y+2.6*Math.sin(time*.63+2*phase);
    const point = camera.project(px,py,groundHeight(px,py)+height+2.2*Math.cos(time*.67+phase));
    const core = Math.min(1.6,Math.max(.55,.85*point.scale));
    addJob(jobs,point,ctx => {
      ctx.globalAlpha = light*light*.86;
      glow(ctx,point.x,point.y,4*core,'#f5ca72','rgba(250,197,98,.24)');
      ctx.fillStyle = '#ffe4a2';
      ctx.beginPath(); ctx.arc(point.x,point.y,core,0,circle); ctx.fill();
    },bounds([point],4*core+1));
  }
}

function addRoute(jobs, game, camera, guide, t) {
  if (!guide || game.finished || game.finale) return;
  const {x,y} = game.player;
  const dx = guide.x-x, dy = guide.y-y, distance = Math.hypot(dx,dy);
  if (distance < 30) return;
  const ux = dx/distance, uy = dy/distance;
  for (let i=0;i<3;i++) {
    const ahead = 31+i*15;
    if (ahead > distance-4) break;
    const px = x+ahead*ux, py = y+ahead*uy;
    const leaf = (forward,across) => camera.project(px+ux*forward-uy*across,py+uy*forward+ux*across);
    const point = leaf(0,0);
    const shape = [leaf(-4.1,-4.6),leaf(4.3,0),leaf(-4.1,4.6),leaf(-1.9,0)];
    addJob(jobs,point,ctx => {
      line(ctx,shape,true);
      ctx.globalAlpha = .89+.09*Math.sin(t*2.9-i*.68);
      ctx.fillStyle = '#f6d48a';ctx.fill();
      ctx.strokeStyle = '#72513c';ctx.lineWidth = Math.max(.65,point.scale*.9);ctx.stroke();
    },bounds(shape,2*point.scale),true);
  }
}

function addPulse(jobs,game,camera,reduced) {
  if (game.pulse <= 0) return;
  const remaining = Math.min(1,game.pulse/PULSE_DURATION);
  const radius = reduced ? LANTERN_RADIUS : 10+(LANTERN_RADIUS-10)*(1-remaining**2);
  const {x,y} = game.player;
  const points = groundRing(camera,x,y,radius,radius,48);
  // Short arcs can straddle a tree or climb a terrace independently. Grouping
  // their samples avoids uploading a texture for every edge of a pulse.
  for (let i=0;i<points.length;i+=8) {
    const arc = Array.from({length:9},(_,j) => points[(i+j)%points.length]);
    const middle = arc[4];
    if (arc.some(p => p.depth <= 1)) continue;
    addJob(jobs,middle,ctx => {
      ctx.lineCap = 'round';ctx.globalAlpha=remaining**.65;
      line(ctx,arc);ctx.strokeStyle='rgba(250,194,102,.17)';ctx.lineWidth=6*middle.scale;ctx.stroke();
      ctx.strokeStyle='#fce2a1';ctx.lineWidth=Math.max(1,1.3*middle.scale);ctx.stroke();
    },bounds(arc,4*middle.scale),true);
  }
}

function addHearth(jobs,game,camera,t) {
  const {x,y} = HEARTH;
  const base = camera.project(x,y);
  const ember = camera.project(x,y,groundHeight(x,y)+8);
  addJob(jobs,base,ctx => {
    ctx.translate(ember.x,ember.y); ctx.scale(ember.scale,ember.scale);
    const flicker = Math.sin(t*6.3);
    glow(ctx,0,-3,31,'rgba(255,204,103,.62)','rgba(244,152,66,.22)');
    ctx.beginPath(); ctx.moveTo(-6,0);
    ctx.quadraticCurveTo(-8,-5,-3,-10); ctx.quadraticCurveTo(-2,-7,0,-15+flicker);
    ctx.quadraticCurveTo(6,-10,4.1,-6);ctx.quadraticCurveTo(8,-7,6,0);
    ctx.quadraticCurveTo(0,4,-6,0);ctx.fillStyle='#e5904c';ctx.fill();
    ctx.beginPath();ctx.moveTo(-3,0);ctx.quadraticCurveTo(-3,-3,.6,-8+flicker);
    ctx.quadraticCurveTo(5,-.2,1,1);ctx.closePath();ctx.fillStyle='#ffe6a0';ctx.fill();
  },bounds([ember],36*ember.scale));
  if (!game.cubs.some(cub => cub.status === 'following')) return;
  const doorstep = camera.project(HOME.x,HOME.y);
  const points = groundRing(camera,HOME.x,HOME.y,26,26,40);
  addJob(jobs,doorstep,ctx => {
    ctx.lineWidth = Math.max(.9,doorstep.scale*1.1); ctx.strokeStyle = 'rgba(247,211,138,.74)';
    for (let i=0;i<points.length;i+=10) {line(ctx,points.slice(i,i+6));ctx.stroke();}
  },bounds(points,2*doorstep.scale),true);
}

function raised(camera, x, y, height) {
  const surfaceHeight = camera.groundHeight ?? groundHeight;
  return camera.project(x, y, surfaceHeight(x,y) + height);
}

// The active field note has a brass rim. A closed note has a quiet silhouette,
// and the ink ring fills only while Maya remains in sketching distance.
function addFieldMarker(jobs, camera, site, icon, t, height = 38) {
  const { x, y, status } = site;
  const active = status === 'ready' || status === 'studying';
  const position = raised(camera,x,y,height + (active ? Math.sin(t*2)*.9 : 0));
  if (position.depth < 2 || position.scale < .36) return;
  const scale = Math.min(1.7,position.scale) * (active ? 1 : .72);
  const water = icon === 'water';
  const paper = water ? '#cdf2db' : '#fae1aa';
  const ink = water ? '#264e50' : '#614738';
  addJob(jobs,position,ctx => {
    ctx.translate(position.x,position.y);
    ctx.scale(scale,scale);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-4,7); ctx.lineTo(0,14); ctx.lineTo(4,7);
    ctx.fillStyle = status === 'waiting' ? '#7d8678' : ink; ctx.fill();
    ctx.beginPath(); ctx.arc(0,0,9.6,0,circle);
    ctx.fillStyle = active ? paper : status === 'done' ? '#455f50' : '#aab4a0'; ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = status === 'done' ? '#f4e6bc' : ink;
    ctx.lineWidth = 1.5; ctx.beginPath();
    if (status === 'done') {
      ctx.moveTo(-4.5,0); ctx.lineTo(-1,3); ctx.lineTo(4.7,-3.7);
    } else if (icon === 'shelter') {
      ctx.moveTo(-5.2,0); ctx.lineTo(0,-4.7); ctx.lineTo(5.2,0);
      ctx.moveTo(-3.7,-.4); ctx.lineTo(-3.7,4); ctx.lineTo(3.7,4); ctx.lineTo(3.7,-.4);
    } else if (water) {
      ctx.moveTo(0,-5.8); ctx.bezierCurveTo(-.8,-3.2,-4.1,-.2,-4.1,1.5);
      ctx.bezierCurveTo(-4.1,6.2,4.1,6.2,4.1,1.5); ctx.quadraticCurveTo(4.1,-.1,0,-5.8);
    } else {
      ctx.moveTo(0,-3); ctx.quadraticCurveTo(-2,-4.6,-5.2,-4); ctx.lineTo(-5.2,3.2);
      ctx.quadraticCurveTo(-2,2.7,0,4.3); ctx.quadraticCurveTo(2,2.7,5.2,3.2);
      ctx.lineTo(5.2,-4); ctx.quadraticCurveTo(2,-4.6,0,-3); ctx.lineTo(0,4.3);
    }
    ctx.stroke();
    if (status === 'studying') {
      ctx.lineWidth = 2.8; ctx.beginPath(); ctx.arc(0,0,12.5,0,circle);
      ctx.strokeStyle = '#5d5440'; ctx.stroke(); ctx.beginPath();
      ctx.arc(0,0,12.5,-Math.PI/2,-Math.PI/2+circle*site.progress);
      ctx.strokeStyle = '#ffde83'; ctx.stroke();
    }
  },bounds([position],16*scale+1));
}

function addFieldNotes(jobs,game,camera,t) {
  for (const site of game.sites) {
    if (Math.hypot(site.x-game.player.x,site.y-game.player.y)>400) continue;
    addFieldMarker(jobs,camera,{...site,x:site.x-21,y:site.y+5},game.chapter === 2 ? 'book' : 'water',t);
  }
  if (game.chapter === 2 && game.progress === game.sites.length) {
    addFieldMarker(jobs,camera,{...game.level.exit,status:'ready'},'shelter',t,46);
  }
}

function addMorningMist(jobs,game,camera,t) {
  // Low morning mist drifts over the terraces behind the three sketch sites.
  for (const [i,site] of game.sites.entries()) {
    const x = site.x+68+Math.sin(t*.17+i)*8, y = site.y-87;
    if (Math.hypot(x-game.player.x,y-game.player.y)>360) continue;
    const p = raised(camera,x,y,13);
    addJob(jobs,p,ctx => {
      ctx.translate(p.x,p.y); ctx.scale(77*p.scale,8*p.scale);
      glow(ctx,0,0,1,'rgba(246,237,204,.18)','rgba(230,234,208,.09)');
    },bounds([p],79*p.scale,9*p.scale));
  }
}

// Subdivide the exact watercourses used by gameplay. Sharing the normals at
// bends keeps the wet ribbon continuous, even when the front stops on a corner.
function measureBed(path) {
  const samples = [];
  let distance = 0;
  for (let i=1; i<path.length; i++) {
    const a = path[i-1], b = path[i];
    const length = Math.hypot(b.x-a.x,b.y-a.y);
    const pieces = Math.ceil(length/20);
    for (let j=0; j<pieces; j++) {
      const f = j/pieces;
      samples.push({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,d:distance+length*f});
    }
    distance += length;
  }
  samples.push({...path.at(-1),d:distance});
  for (let i=0; i<samples.length; i++) {
    const a=samples[Math.max(0,i-1)], b=samples[Math.min(samples.length-1,i+1)];
    const length = Math.hypot(b.x-a.x,b.y-a.y) || 1;
    samples[i].nx=(a.y-b.y)/length;
    samples[i].ny=(b.x-a.x)/length;
  }
  return samples;
}

function addWetBed(jobs,camera,bed,front,t) {
  const reach = front ? front.progress*bed.at(-1).d : Infinity;
  const edge = (p,offset) => raised(camera,p.x+p.nx*offset,p.y+p.ny*offset,2.65);
  for (let i=0; i<bed.length-1 && bed[i].d<reach; i+=4) {
    const strip=[bed[i]];
    for (let j=i+1; j<bed.length && j<=i+4; j++) {
      const p = bed[j];
      if (p.d>reach) {
        if (reach>bed[j-1].d) strip.push({...p,x:front.x,y:front.y,d:reach});
        break;
      }
      strip.push(p);
    }
    if (strip.length<2) continue;
    const middle = strip[Math.floor(strip.length/2)];
    const anchor = edge(middle,0);
    if (anchor.depth<=1) continue;
    const width = p => 6.6+.7*Math.sin(p.d*.066);
    const left = strip.map(p=>edge(p,width(p))), right = strip.map(p=>edge(p,-width(p)));
    const shape = [...left,...right.reverse()];
    if (shape.some(p=>p.depth<=1)) continue;
    const band = strip.map(p=>edge(p,1.9+Math.sin(p.d*.042+t*.8)));
    // A short glint travels downstream within each stretch of the rill.
    const j = Math.min(strip.length-2,1);
    const a = strip[j], b = strip[j+1];
    const phase = (t*.42+i*.237)%1;
    const glint = f => raised(camera,a.x+(b.x-a.x)*f+a.nx*2,a.y+(b.y-a.y)*f+a.ny*2,2.7);
    const streak = [glint(phase*.62),glint(phase*.62+.28)];
    addJob(jobs,anchor,ctx => {
      line(ctx,shape,true); ctx.fillStyle='rgba(54,142,139,.84)'; ctx.fill();
      line(ctx,band); ctx.lineWidth=2.5*anchor.scale; ctx.strokeStyle='rgba(144,211,181,.45)'; ctx.stroke();
      line(ctx,streak); ctx.lineCap='round'; ctx.lineWidth=Math.max(.65,1.05*anchor.scale);
      ctx.strokeStyle='#ddf0cf'; ctx.stroke();
    },bounds(shape,2),true);
  }
}

function addSpring(jobs,game,camera,t,reduced) {
  const level = game.level;
  let courses = waterCourses.get(level);
  if (!courses) {
    const basin=level.basinSurface;
    const mouth=level.waterPaths.at(-1).at(-1);
    courses=level.waterPaths.map(measureBed);
    courses.push(measureBed([mouth,{x:basin.x+102,y:basin.y-20}]));
    waterCourses.set(level,courses);
  }
  for (let i=0; i<game.waterDelivered; i++) addWetBed(jobs,camera,courses[i],null,t);
  if (game.flow) {
    const front = game.flow;
    addWetBed(jobs,camera,courses[front.segment],front,t);
    const p=camera.project(front.x,front.y);
    const foam=raised(camera,front.x,front.y,3);
    addJob(jobs,p,ctx => {
      glow(ctx,foam.x,foam.y,11*foam.scale,'#d5ffdb','rgba(159,231,212,.36)');
      ctx.fillStyle='#ecfadd'; ctx.beginPath(); ctx.arc(foam.x,foam.y,2.1*foam.scale,0,circle); ctx.fill();
    },bounds([foam],12*foam.scale),true);
    if (Math.hypot(game.player.x-front.x,game.player.y-front.y)>WATER_FOLLOW_RADIUS) {
      addFieldMarker(jobs,camera,{...front,status:'ready'},'water',t,22);
    }
  }
  if (!game.finale) return;
  addWetBed(jobs,camera,courses.at(-1),null,t);
  addBasinSurface(jobs,camera,level.basinSurface,game.finale.elapsed,reduced);
}

function addBasinSurface(jobs,camera,basin,elapsed,reduced) {
  const fill=reduced ? 1 : Math.min(1,.13+elapsed*.93);
  const x=basin.x+99*(1-fill), y=basin.y-15*(1-fill);
  const at=(dx,dy)=>raised(camera,x+dx,y+dy,2.65);
  const point=at(0,0);
  const rim=Array.from({length:40},(_,i)=>{
    const angle=circle*i/40;
    return at((basin.radiusX-3)*fill*Math.cos(angle),(basin.radiusY-3)*fill*Math.sin(angle));
  });
  if (rim.some(p=>p.depth<=1)) return;
  addJob(jobs,point,ctx => {
    line(ctx,rim,true); ctx.fillStyle='rgba(64,146,144,.83)'; ctx.fill(); ctx.clip();
    ctx.strokeStyle='#a8d9c7'; ctx.lineWidth=Math.max(.8,1.4*point.scale);
    for (let i=0; i<3; i++) {
      const age=reduced ? .83-i*.25 : (elapsed+.16-i*.32)/2.5;
      if (age<=0 || age>=1) continue;
      const radius=8+99*(1-(1-age)**1.55);
      ctx.globalAlpha=Math.min(1,age*6)*(1-age);
      for (let arc=0; arc<3; arc++) {
        const points=Array.from({length:13},(_,k)=>{
          const angle=arc*circle/3+k*.158;
          return at(25+radius*Math.cos(angle),radius*.36*Math.sin(angle));
        });
        line(ctx,points); ctx.stroke();
      }
    }
    ctx.globalAlpha=1;
    const sway=reduced ? 0 : Math.sin(elapsed*3)*2;
    const leaf=[[32,4],[42,-2+sway],[56,-1],[48,5+sway],[40,7]];
    line(ctx,leaf.map(([dx,dy])=>at(dx,dy)),true); ctx.fillStyle='#b0ae6a'; ctx.fill();
    line(ctx,[at(33,4),at(53,-.4)]); ctx.strokeStyle='#646e4d'; ctx.lineWidth=point.scale; ctx.stroke();
  },bounds(rim,2),true);
}

export function terraceCues(game,camera,reducedMotion,guide,lamp) {
  const jobs = [];
  const t = reducedMotion ? 0 : game.time;
  if (game.chapter === 1) {
    addHearth(jobs,game,camera,t);
  } else {
    addFieldNotes(jobs,game,camera,t);
    if (game.chapter === 2) addMorningMist(jobs,game,camera,t);
    else addSpring(jobs,game,camera,t,reducedMotion);
  }
  addRoute(jobs,game,camera,guide,t);
  addPulse(jobs,game,camera,reducedMotion);
  if (game.chapter === 1) {
    addWisps(jobs,game,camera,t);
    addCubBadges(jobs,game,camera,t);
  }
  addMote(jobs,camera,lamp,game.pulse/PULSE_DURATION);
  if (game.chapter === 1 && !reducedMotion) addFireflies(jobs,game.player,camera,t);
  return jobs;
}
