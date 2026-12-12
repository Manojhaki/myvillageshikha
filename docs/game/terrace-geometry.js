import { groundHeight } from './terrace-camera.js';

export const tau = Math.PI * 2;
export const mix = (a, b, t) => a + (b - a) * t;
export const point = (x, y, lift = 0) => [x, y, groundHeight(x, y) + lift];
export const noise = n => {
  const value = Math.sin(n * 127.1 + 31.73) * 43758.5453;
  return value - Math.floor(value);
};
export const color = (hex, delta) => {
  const value = parseInt(hex.slice(1), 16);
  const channel = shift => Math.max(0, Math.min(255, Math.round(((value >> shift) & 255) + delta)));
  return '#' + ((1 << 24) + (channel(16) << 16) + (channel(8) << 8) + channel(0)).toString(16).slice(1);
};
export const pick = (palette, seed) => palette[Math.floor(noise(seed) * palette.length)];

export function face(faces, points, color, layer = 0, sway = null) {
  faces.push({ points, color, layer, sway });
}

export function disk(ground, x, y, rx, ry, shade, layer, seed = 0, rough = .07) {
  const rim = [];
  const count = rx > 45 ? 22 : 12;
  for (let i = 0; i < count; i++) {
    const angle = i * tau / count, scale = 1 + (noise(i + seed) - .5) * rough;
    rim.push(point(x + Math.cos(angle) * rx * scale, y + Math.sin(angle) * ry * scale, layer * .38));
  }
  const center = point(x, y, layer * .38);
  for (let i = 0; i < rim.length; i++) {
    face(ground, [center, rim[i], rim[(i + 1) % rim.length]], shade, layer);
  }
}

// Continuous mitered ribbons keep the dirt, verge and stream banks joined at bends.
export function ribbonNodes(path, step) {
  const centers = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const count = Math.ceil(Math.hypot(b.x-a.x, b.y-a.y) / step);
    for (let j = 0; j < count; j++) centers.push([mix(a.x,b.x,j/count), mix(a.y,b.y,j/count)]);
  }
  centers.push([path.at(-1).x, path.at(-1).y]);
  const normals = centers.slice(1).map(([x,y],i) => {
    const dx = x - centers[i][0], dy = y - centers[i][1], length = Math.hypot(dx,dy);
    return [-dy/length, dx/length];
  });
  return centers.map(([x,y],i) => {
    const a = normals[Math.max(0,i-1)], b = normals[Math.min(normals.length-1,i)];
    const divisor = Math.max(.86, 1 + a[0]*b[0] + a[1]*b[1]);
    const nx = (a[0]+b[0])/divisor, ny = (a[1]+b[1])/divisor;
    return { x,y, nx,ny, at: (offset,lift) => point(x + nx*offset, y + ny*offset, lift) };
  });
}

export function band(ground, nodes, offsets, shade, layer, grain = 0) {
  const edges = nodes.map((node,i) => offsets(i).map(w => node.at(w, layer * .38)));
  for (let i = 1; i < edges.length; i++) {
    face(ground,[edges[i-1][0],edges[i][0],edges[i][1],edges[i-1][1]],
      color(shade, (noise(i * 2.31) - .5)*grain),layer);
  }
}

export function ring(x, y, z, rx, ry, count, seed, angle = 0, rough = 0) {
  return Array.from({length:count},(_,i)=>{
    const a = angle+i*tau/count, r=1+rough*(noise(seed+i)-.5);
    return [x+Math.cos(a)*rx*r,y+Math.sin(a)*ry*r,z];
  });
}

// A left-facing plane catches the last of the sky. The clay, foliage and slate
// keep their own hues even on their shadow sides.
export function sides(props, lower, upper, shade, contrast = 12) {
  for (let i=0;i<lower.length;i++) {
    const j=(i+1)%lower.length;
    const dx=lower[j][0]-lower[i][0], dy=lower[j][1]-lower[i][1];
    const light=(-dy*.85+dx*.4)/Math.max(.01,Math.hypot(dx,dy));
    face(props,[lower[i],lower[j],upper[j],upper[i]],color(shade,light*contrast));
  }
}

export function plinth(props,x,y,z,rx,ry,height,shade,taper=1,count=4,angle=Math.PI/4) {
  const bottom=ring(x,y,z,rx,ry,count,0,angle);
  const top=ring(x,y,z+height,rx*taper,ry*taper,count,0,angle);
  sides(props,bottom,top,shade);
  face(props,top,color(shade,14));
}

export function timber(props, a, b, radius, shade) {
  // Two crossed quadrilaterals give thin rails and poles visible volume from every angle.
  const dx=b[0]-a[0], dy=b[1]-a[1], dz=b[2]-a[2], flat=Math.hypot(dx,dy);
  const normal=flat>.01?[-dy/flat,dx/flat,0]:[1,0,0];
  const length=Math.hypot(dx,dy,dz);
  const other=[-dz*normal[1]/length,dz*normal[0]/length,(dx*normal[1]-dy*normal[0])/length];
  for (const [i,axis] of [normal,other].entries()) {
    const offset=(p,r)=>p.map((v,k)=>v+r*axis[k]);
    face(props,[offset(a,radius),offset(b,radius),offset(b,-radius),offset(a,-radius)],
      i?color(shade,-7):shade);
  }
}

export function boulder(props,x,y,size,seed,shade) {
  const z=groundHeight(x,y), angle=noise(seed)*tau;
  const base=ring(x,y,z-2,size,size*.73,5,seed,angle,.22);
  const top=ring(x-size*.14,y-size*.12,z+size*.60,size*.70,size*.46,5,seed,angle,.24);
  sides(props,base,top,shade,12);
  face(props,top,color(shade,15));
}

export function mark(ground,x,y,rx,ry,angle,shade,layer,seed) {
  const ca=Math.cos(angle),sa=Math.sin(angle),rim=[];
  for(let i=0;i<7;i++) {
    const theta=tau*i/7, r=1+(noise(seed+i)-.5)*.25;
    const u=Math.cos(theta)*rx*r,v=Math.sin(theta)*ry*r;
    rim.push(point(x+u*ca-v*sa,y+u*sa+v*ca,layer*.42));
  }
  face(ground,rim,shade,layer);
}
