// Characters are authored upright in local space, with their feet at zero and
// their faces looking along +y. Both renderers consume the same posed triangles.
const rgbCache = new Map();
const circleCache = new Map();
const sphereCache = new Map();
const unit = (x,y,z) => {
  const length = Math.hypot(x,y,z) || 1;
  return [x / length, y / length, z / length];
};

function cross(a,b) {
  return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
}
const difference = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
function colorRGB(color) {
  if (!rgbCache.has(color)) {
    const hex = parseInt(color.slice(1),16);
    rgbCache.set(color, [(hex>>16)/255, ((hex>>8)&255)/255, (hex&255)/255]);
  }
  return rgbCache.get(color);
}
function circle(n) {
  if (!circleCache.has(n)) {
    circleCache.set(n, Array.from({length:n}, (_,i) => [Math.cos(i*2*Math.PI/n),Math.sin(i*2*Math.PI/n)]));
  }
  return circleCache.get(n);
}
function sphere(segments, bands) {
  const key = segments+','+bands;
  if (sphereCache.has(key)) return sphereCache.get(key);
  const points=[], indices=[];
  for (let j=0;j<=bands;j++) {
    const angle=Math.PI*(j/bands-.5), spread=Math.cos(angle);
    for (const [x,y] of circle(segments)) points.push([x*spread,y*spread,Math.sin(angle)]);
  }
  for (let j=0;j<bands;j++) for (let i=0;i<segments;i++) {
    const a=j*segments+i, b=j*segments+(i+1)%segments;
    if (j>0) indices.push(a,b,a+segments);
    if (j<bands-1) indices.push(b,b+segments,a+segments);
  }
  const template={points,indices};
  sphereCache.set(key,template);
  return template;
}

// Rotation order is pitch about X, roll about Y, then yaw about Z.
function rotation({tilt=0,roll=0,yaw=0}) {
  const a=Math.cos(tilt), b=Math.sin(tilt), c=Math.cos(roll), d=Math.sin(roll);
  const e=Math.cos(yaw), f=Math.sin(yaw);
  return [e*c,e*d*b-f*a,e*d*a+f*b, f*c,f*d*b+e*a,f*d*a-e*b, -d,c*b,c*a];
}
function applyRotation(m,p) {
  const [x,y,z]=p;
  return [m[0]*x+m[1]*y+m[2]*z,m[3]*x+m[4]*y+m[5]*z,m[6]*x+m[7]*y+m[8]*z];
}

export function createCharacterMesh() {
  const mesh = {
    positions:new Float32Array(9216), normals:new Float32Array(9216), colors:new Float32Array(9216),
    count:0, anchor:{x:0,y:0,z:0}, emitter:null, detail:1,
  };
  let cos=1, sin=0;
  mesh.reset = (x,y,z,heading=0,detail=1) => {
    mesh.count=0; mesh.emitter=null; mesh.detail=detail;
    Object.assign(mesh.anchor,{x,y,z});
    cos=Math.cos(heading); sin=Math.sin(heading);
  };
  function ensure(vertices) {
    const floats=(mesh.count+vertices)*3;
    if (floats<=mesh.positions.length) return;
    const capacity=Math.max(mesh.positions.length*2, floats);
    for (const name of ['positions','colors','normals']) {
      const next=new Float32Array(capacity);
      next.set(mesh[name]);
      mesh[name]=next;
    }
  }
  function vertex(point,n,rgb) {
    const i=mesh.count++*3, [x,y,z]=point, {anchor,positions,normals,colors}=mesh;
    positions[i]=anchor.x+cos*x+sin*y; positions[i+1]=anchor.y-sin*x+cos*y; positions[i+2]=anchor.z+z;
    normals[i]=cos*n[0]+sin*n[1]; normals[i+1]=-sin*n[0]+cos*n[1]; normals[i+2]=n[2];
    colors[i]=rgb[0]; colors[i+1]=rgb[1]; colors[i+2]=rgb[2];
  }
  mesh.lamp = ([x,y,z]) => {
    mesh.emitter={x:mesh.anchor.x+cos*x+sin*y,y:mesh.anchor.y-sin*x+cos*y,z:mesh.anchor.z+z};
  };
  mesh.face = (points,color) => {
    const rgb=colorRGB(color);
    ensure(3*(points.length-2));
    for (let i=1; i<points.length-1; i++) {
      const a=points[0], b=points[i], c=points[i+1];
      const normal=unit(...cross(difference(b,a),difference(c,a)));
      vertex(a,normal,rgb); vertex(b,normal,rgb); vertex(c,normal,rgb);
    }
  };
  mesh.ellipsoid = (center,radii,color,options={}) => {
    const segments=Math.max(5,Math.round((options.segments??10)*mesh.detail));
    const bands=Math.max(3,Math.round((options.rings??6)*mesh.detail));
    const template=sphere(segments,bands), rgb=colorRGB(color);
    const m=options.tilt||options.roll||options.yaw ? rotation(options) : null;
    const local=[], normals=[];
    for (const p of template.points) {
      let offset=p.map((v,i)=>v*radii[i]);
      let n=unit(...p.map((v,i)=>v/Math.max(.001,radii[i])));
      if (m) { offset=applyRotation(m,offset); n=applyRotation(m,n); }
      local.push(offset.map((v,i)=>v+center[i])); normals.push(n);
    }
    ensure(template.indices.length);
    for (const i of template.indices) vertex(local[i],normals[i],rgb);
  };
  mesh.rings = (rings,color,{caps=true,smooth=true}={}) => {
    const rgb=colorRGB(color), n=rings[0].length, last=rings.length-1;
    const normals=smooth && rings.map((ring,j)=>ring.map((_,i)=>{
      const tangent=difference(ring[(i+1)%n],ring[(i+n-1)%n]);
      const along=difference(rings[Math.min(last,j+1)][i],rings[Math.max(0,j-1)][i]);
      return unit(...cross(tangent,along));
    }));
    ensure(last*n*6+2*(n-2)*3);
    for (let j=0;j<last;j++) for (let i=0;i<n;i++) {
      const k=(i+1)%n, a=rings[j][i], b=rings[j][k], c=rings[j+1][k], d=rings[j+1][i];
      if (!smooth) { mesh.face([a,b,c,d],color); continue; }
      const na=normals[j][i], nb=normals[j][k], nc=normals[j+1][k], nd=normals[j+1][i];
      vertex(a,na,rgb); vertex(b,nb,rgb); vertex(c,nc,rgb);
      vertex(a,na,rgb); vertex(c,nc,rgb); vertex(d,nd,rgb);
    }
    if (caps) { mesh.face([...rings[0]].reverse(),color); mesh.face(rings[last],color); }
  };
  mesh.taper = (a,b,ra,rb,color,options={}) => {
    const v=difference(b,a), length=Math.hypot(...v);
    if (length<.0001) return;
    const axis=v.map(value=>value/length);
    const side=unit(...cross(Math.abs(axis[2])>.9 ? [0,1,0] : [0,0,1],axis));
    const up=cross(axis,side);
    const steps=Math.max(4,Math.round((options.segments??8)*mesh.detail));
    const perimeter=circle(steps);
    const rings=[a,b].map((center,j)=>{
      const radius=j?rb:ra, rx=Array.isArray(radius)?radius[0]:radius, ry=Array.isArray(radius)?radius[1]:radius;
      return perimeter.map(([x,y])=>center.map((p,i)=>p+rx*x*side[i]+ry*y*up[i]));
    });
    mesh.rings(rings,color,options);
  };
  return mesh;
}
