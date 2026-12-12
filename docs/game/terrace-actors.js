import { HOME, reach, MIST_RADIUS, PULSE_DURATION, WATER_FOLLOW_RADIUS } from './trail.js';
import { heroes } from './heroes.js';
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
  for (let i=0;i<(game.hero==='maya'?7:3);i++) {
    const ahead = 33+i*15;
    if (ahead > distance-4) break;
    const px = x+ahead*ux, py = y+ahead*uy;
    const leaf = (forward,across) => camera.project(px+ux*forward-uy*across,py+uy*forward+ux*across);
    const point = leaf(0,0);
    const shape = [leaf(-4.1,-4.6),leaf(4.3,0),leaf(-4.1,4.6),leaf(-1.9,0)];
    addJob(jobs,point,ctx => {
      line(ctx,shape,true);
      ctx.globalAlpha = .89+.09*Math.sin(t*2.9-i*.68);
      ctx.fillStyle = '#ffe681';ctx.fill();
      ctx.strokeStyle = '#743a16';ctx.lineWidth = Math.max(.65,point.scale*.9);ctx.stroke();
    },bounds(shape,2*point.scale),true);
  }
}

function addPulse(jobs,game,camera,reduced) {
  if (game.pulse <= 0) return;
  const remaining = Math.min(1,game.pulse/PULSE_DURATION);
  const radius = reduced ? reach(game) : 10+(reach(game)-10)*(1-remaining**2);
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
      ctx.strokeStyle=heroes[game.hero].tint;ctx.lineWidth=Math.max(1,1.3*middle.scale);ctx.stroke();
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
    } else if (icon === 'drum') {
      ctx.ellipse(0,-2.6,5,2.2,0,0,circle);
      ctx.moveTo(-5,-2);ctx.lineTo(-4,4);ctx.lineTo(4,4);ctx.lineTo(5,-2);
      ctx.moveTo(-3,-.5);ctx.lineTo(0,4);ctx.lineTo(3,-.5);
    } else if (icon === 'basket') {
      ctx.moveTo(-5,-2);ctx.lineTo(5,-2);ctx.lineTo(3,4);ctx.lineTo(-3,4);ctx.closePath();
      ctx.moveTo(-4,1);ctx.lineTo(4,1);ctx.moveTo(-3,-2);ctx.lineTo(0,-5);ctx.lineTo(3,-2);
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
    if (game.level.freeOrder) {
      addFieldMarker(jobs,camera,{...site,y:site.y-52},game.chapter===4?'basket':'drum',t,64);
      continue;
    }
    addFieldMarker(jobs,camera,{...site,x:site.x-21,y:site.y+5},game.chapter === 2 ? 'book' : 'water',t);
  }
  if ((game.chapter === 2 || game.level.freeOrder) && game.progress === game.sites.length) {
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

function addSmoke(jobs,camera,player,chimneys,t) {
  for (const [x,y,z] of chimneys) {
    if (Math.hypot(x-player.x,y-player.y)>400)continue;
    for(let i=0;i<6;i++) {
      const age=(t*.22+i/6)%1;
      const p=camera.project(x+age*(26+Math.sin(t*1.75+age*5)*7),y+age*6,z+age*65);
      if(p.depth<2 || p.scale>4)continue;
      const r=(6+age*21)*p.scale;
      addJob(jobs,p,ctx=>{
        ctx.globalAlpha=(1-age)*.57;
        glow(ctx,p.x,p.y,r,'#ffe9d688','#fff9eb3b');
      },bounds([p],r+1));
    }
  }
}

export function terraceCues(game,camera,reducedMotion,guide,lamp,chimneys=[]) {
  const jobs = [];
  const t = reducedMotion ? 0 : game.time;
  if (game.level.explore) {
    addSpirals(jobs,game,camera,t,reducedMotion);
  } else if (game.chapter === 1) {
    addHearth(jobs,game,camera,t);
  } else {
    addFieldNotes(jobs,game,camera,t);
    if (game.chapter === 2) addMorningMist(jobs,game,camera,t);
    else if (game.chapter===3) addSpring(jobs,game,camera,t,reducedMotion);
    else addValleyLights(jobs,game,camera,t);
  }
  if(!reducedMotion) {
    addSmoke(jobs,camera,game.player,chimneys,t);
    addBreeze(jobs,game,camera,t);
  }
  if(game.gift)addGift(jobs,game,camera,t,reducedMotion,guide);
  if(!game.level.explore || game.pinned)addRoute(jobs,game,camera,guide,t);
  addPulse(jobs,game,camera,reducedMotion);
  if (game.chapter === 1) {
    addWisps(jobs,game,camera,t);
    addCubBadges(jobs,game,camera,t);
  }
  addMote(jobs,camera,lamp,game.pulse/PULSE_DURATION);
  if (game.chapter === 1 && !reducedMotion) addFireflies(jobs,game.player,camera,t);
  return jobs;
}

function addValleyLights(jobs,game,camera,t) {
  if(game.chapter!==5)return;
  const gathering={...game.level.exit,beats:5,hits:game.progress===3?5:0};
  for(const p of [...game.sites,gathering]) {
    if(Math.hypot(p.x-game.player.x,p.y-game.player.y)>400)continue;
    for(let i=0;i<p.beats;i++) {
      const lit=i<p.hits;
      const pos=raised(camera,p.x+22*(i-(p.beats-1)/2),p.y-74,33+7*(i%2));
      const r=(lit?26+Math.sin(t*4):9)*pos.scale;
      addJob(jobs,pos,ctx=>{
        glow(ctx,pos.x,pos.y,r,lit?'#fff4af':'#ffd18055',lit?'#ffac435e':'#e8973728');
      },bounds([pos],r+1));
    }
  }
}

// A tiled field of particles stays rooted in the valley as the camera follows.
// Warm floating lights at dusk give way to drifting seeds in the daylight.
function addBreeze(jobs,game,camera,t) {
  const {x,y,vx,vy}=game.player;
  const dark=game.chapter===1||game.chapter===5||(game.level.explore && y<515);
  const gx=Math.floor(x/103),gy=Math.floor(y/103);
  for(let j=gy-3;j<=gy+2;j++) for(let i=gx-3;i<=gx+3;i++) {
    const phase=i*57.1+j*91.3;
    const alpha=Math.sin(t*1.27+phase);
    if(alpha<=0)continue;
    const p=raised(camera,i*103+32*Math.sin(phase+t*.49),j*103+28*Math.cos(phase+t*.64),33+28*Math.sin(t*.59+phase));
    if(p.depth<2 || p.scale>4)continue;
    const r=1.19*p.scale;
    addJob(jobs,p,ctx=>{
      ctx.translate(p.x,p.y);ctx.globalAlpha=alpha*.84;
      if(dark)glow(ctx,0,0,r*6,'#ffed8a','#ffcb513d');
      ctx.fillStyle=dark?'#fff7a8':'#fff2b8';
      ctx.beginPath();ctx.ellipse(0,0,r,dark?r:r*.47,phase+t,0,circle);ctx.fill();
    },bounds([p],r*6+2));
  }
  // Butterflies loop over flowers on the warm side of the terraces.
  if(!dark) {
    for(const [i,spot] of [game.level.start,...game.level.landmarks].entries()) {
      if(Math.hypot(spot.x-x,spot.y-y)>310)continue;
      for(let j=0;j<2;j++) {
        const phase=i*7+j*2.4;
        const p=raised(camera,spot.x+Math.sin(t*.72+phase)*69,spot.y+Math.cos(t+phase)*32,21+Math.sin(phase+3*t)*6);
        if(p.depth<2 || p.scale>4)continue;
        addJob(jobs,p,ctx=>{
          ctx.translate(p.x,p.y);ctx.rotate(.57*Math.sin(t*2.8+phase));ctx.scale(p.scale,p.scale);
          const lift=Math.abs(Math.cos(t*16+phase))*.98+.12;
          ctx.fillStyle=j===0?'#f9a336':'#fff7b2';
          ctx.strokeStyle='#6b4235';ctx.lineWidth=.47;
          for(const s of [-1,1]) {
            ctx.beginPath();ctx.ellipse(s*lift*1.85,0,1.79*lift,2.52,.48*s,0,circle);
            ctx.fill();ctx.stroke();
          }
        },bounds([p],6*p.scale+1));
      }
    }
  }
  if(!game.player.walking)return;
  const speed=Math.hypot(vx,vy);
  if(speed<40)return;
  for(let i=0;i<5;i++) {
    const age=(t*2.6+i/5)%1;
    const s=(i%2?1:-1)*(3+age*7);
    const p=raised(camera,x-vx*age*.19+s*vy/speed,y-vy*age*.19-s*vx/speed,2+age*6);
    const r=(1.7+age*3)*p.scale;
    addJob(jobs,p,ctx=>{
      ctx.globalAlpha=.48*(1-age);
      ctx.fillStyle=game.boost>0?heroes[game.hero].tint:'#efd19f';
      ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*.58,0,0,circle);ctx.fill();
    },bounds([p],r+2));
  }
}

function goldDot(ctx,x,y,r,c) {
  ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,circle);ctx.fill();
}

function addSpirals(jobs,game,camera,t,reduced) {
  if(game.progress===game.sites.length)addMeadow(jobs,game,camera,t,reduced);
  for(const site of game.sites) {
    const gap=Math.hypot(site.x-game.player.x,site.y-game.player.y);
    if(gap>528)continue;
    const pos=raised(camera,site.x,site.y-30,site.friend==='bhumi'?81:61);
    const solved=site.status==='done', near=gap<92;
    const size=solved?(site.remembered?19:15):near?41:Math.min(28,17*pos.scale+4);
    const tint=site.remembered?heroes[site.partner].tint:solved?'#c0fda8':'#ffdc86';
    const elapsed=game.time-(site.turnedAt??-1);
    const lag=reduced?0:Math.max(0,1-elapsed/.24)**3;
    const rotation=(site.turns+lag)*Math.PI*.5;
    addJob(jobs,pos,ctx=>{
      ctx.translate(pos.x,pos.y);
      ctx.scale(size/32,size/32);
      glow(ctx,0,0,46,'#f7e9abac','#ffc24e66');
      goldDot(ctx,0,0,31,'#163b35');
      goldDot(ctx,0,0,29.4,tint);
      goldDot(ctx,0,0,27.6,'#193935');
      ctx.strokeStyle=solved?'#91cea6':'#a5824b';
      ctx.lineWidth=1.2;
      for(let j=0;j<16;j++) {
        const a=j*circle/16;
        ctx.beginPath();ctx.moveTo(Math.cos(a)*25,Math.sin(a)*25);
        ctx.lineTo(Math.cos(a)*27,Math.sin(a)*27);ctx.stroke();
      }
      const arc=(start,end,angle,color)=>{
        ctx.beginPath();
        for(let k=0;k<=48;k++) {
          const d=start+(end-start)*k/48,r=2+d*20,a=angle+(d-.53)*circle*1.68;
          ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);
        }
        ctx.strokeStyle=color;ctx.lineWidth=2.8;ctx.lineCap='round';ctx.stroke();
      };
      arc(0,.53,0,solved?tint:'#fff9d1');
      arc(.53,1,rotation,solved?tint:'#67d8cc');
      if(site.remembered) {
        for(let i=0;i<5;i++) {
          const a=i*circle/5+t*.42;
          goldDot(ctx,35*Math.cos(a),35*Math.sin(a),3.3,tint);
        }
      }
      if(!solved) {
        goldDot(ctx,12.6,0,3.4,'#ffcf58');
        goldDot(ctx,12.6*Math.cos(rotation),12.6*Math.sin(rotation),3.4,'#ffcf58');
      }
    },bounds([pos],size*1.5+2));
    if(solved && game.progress===game.sites.length) {
      const p=raised(camera,site.x,site.y-30,88+6*Math.cos(t));
      addJob(jobs,p,ctx=>glow(ctx,p.x,p.y,42,'#fff9bfb7','#87e4b342'),bounds([p],43));
    }
  }
  for(const npc of game.walkers) {
    if(game.song>0 || npc.hero===game.hero || Math.hypot(npc.x-game.player.x,npc.y-game.player.y)>158)continue;
    const p=raised(camera,npc.x,npc.y,npc.hero==='pintu'?58:82);
    if(p.depth<=2)continue;
    const name=heroes[npc.hero].name;
    addJob(jobs,p,ctx=>{
      ctx.translate(p.x,p.y);
      ctx.fillStyle='#13352fee';ctx.beginPath();ctx.roundRect(-36,-11,72,22,11);ctx.fill();
      ctx.fillStyle='#ffeab0';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 13px Georgia';
      ctx.fillText(name,0,.5);
    },bounds([p],38,13));
  }
}

function addGift(jobs,game,camera,t,reduced,guide) {
  const {gift,player}=game;
  const tint=heroes[gift.hero].tint;
  const opacity=Math.min(1,2*(gift.duration-gift.age));
  if(gift.hero==='mukunda') {
    for(let j=0;j<3;j++) {
      const phase=reduced ? .38:(gift.age*.84+j/3)%1;
      if(reduced && j>0)break;
      const r=16+phase*134;
      const ring=groundRing(camera,gift.x,gift.y,r,r,40);
      for(let i=0;i<40;i+=5) {
        const arc=Array.from({length:6},(_,k)=>ring[(k+i)%40]);
        if(arc.some(p=>p.depth<=1))continue;
        addJob(jobs,arc[2],ctx=>{
          ctx.globalAlpha=opacity*(1-phase)**1.4;
          line(ctx,arc);ctx.strokeStyle='#ffc168';ctx.lineWidth=3;ctx.stroke();
        },bounds(arc,4),true);
      }
    }
  }
  if(gift.hero==='pintu')for(const [i,track] of gift.tracks.entries()) {
    const p=raised(camera,track.x+4*(i%2?1:-1),track.y,1);
    if(p.depth<2)continue;
    addJob(jobs,p,ctx=>{
      ctx.globalAlpha=opacity*Math.max(0,1-(gift.age-track.time)*.39);
      ctx.translate(p.x,p.y);ctx.scale(p.scale,p.scale*.72);
      goldDot(ctx,-1.87,0,1.68,tint);goldDot(ctx,1.87,0,1.68,tint);
    },bounds([p],5*p.scale+1),true);
  }
  if(gift.hero==='maya' && guide) {
    const dx=guide.x-player.x,dy=guide.y-player.y;
    for(let i=0;i<12;i++) {
      const f=(i+1)/13;
      const p=raised(camera,player.x+dx*f,player.y+dy*f,5+Math.sin(f*Math.PI)*13);
      if(p.depth<2)continue;
      addJob(jobs,p,ctx=>{
        ctx.globalAlpha=opacity*(.7+.25*Math.sin(i*.65-5*t));
        glow(ctx,p.x,p.y,10,'#fffbbc','#ffba5477');
        goldDot(ctx,p.x,p.y,2.4,'#fff9c7');
      },bounds([p],11));
    }
  }
  if(gift.hero==='aama'||gift.hero==='bhumi'){
    for(let i=0;i<8;i++) {
      const a=i*circle/8+t*.28;
      const p=raised(camera,player.x+43*Math.cos(a),player.y+38*Math.sin(a),25+15*Math.sin(t*2+i*3));
      if(p.depth<2)continue;
      addJob(jobs,p,ctx=>{
        ctx.globalAlpha=opacity;
        glow(ctx,p.x,p.y,18,tint+'a6',tint+'40');
        goldDot(ctx,p.x,p.y,2.35,tint);
      },bounds([p],20));
    }
  }
}

function addMeadow(jobs,game,camera,t,reduced) {
  const meadow=game.level.meadow;
  if(Math.hypot(game.player.x-meadow.x,game.player.y-meadow.y)>425)return;
  const singing=game.song>0;
  const spiral=[];
  for(let i=0;i<=80;i++) {
    const a=i*Math.PI/20, radius=4+i*.92;
    spiral.push(camera.project(meadow.x+Math.cos(a)*radius,meadow.y+Math.sin(a)*radius));
  }
  if(spiral.some(p=>p.depth<2))return;
  const center=camera.project(meadow.x,meadow.y);
  addJob(jobs,center,ctx=>{
    ctx.lineCap='round';ctx.lineJoin='round';line(ctx,spiral);
    ctx.strokeStyle='#754b30a6';ctx.lineWidth=7*center.scale;ctx.stroke();
    ctx.strokeStyle=singing?'#ffeb85':'#f5ca77';ctx.lineWidth=3.8*center.scale;ctx.stroke();
  },bounds(spiral,9*center.scale),true);
  for(const [i,hero] of Object.values(heroes).entries()) {
    const a=i*circle/5+(singing?t*.78:0);
    const beat=singing && !reduced ? Math.sin(t*6.54+i*.7)**2:0;
    const h=singing?59+beat*19+i*5:15+Math.sin(t+i)*4;
    const pos=raised(camera,meadow.x+56*Math.cos(a),meadow.y+56*Math.sin(a),h);
    const radius=pos.scale*(singing?19:11);
    addJob(jobs,pos,ctx=>{
      glow(ctx,pos.x,pos.y,radius,hero.tint,hero.tint+'77');
      goldDot(ctx,pos.x,pos.y,2.7*pos.scale,'#fff8da');
    },bounds([pos],radius+1));
  }
}
