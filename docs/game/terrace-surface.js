// The 3D set, moving characters and illustrated effects share one depth buffer. The drawing is
// transparent outside the set, leaving the illustrated sky on the main canvas.
const near = 2, far = 6000;
// A vertical post casts its silhouette this far east and south per unit of height.
const sunProjection = `
uniform vec4 uShadowBounds;
uniform vec2 uShadowZ;
const vec2 castDirection = vec2(.41,.24);
vec3 sunCoords(vec3 p) {
  return vec3((p.xy + p.z * castDirection - uShadowBounds.xy) * uShadowBounds.zw,
              1.0 - (p.z-uShadowZ.x) * uShadowZ.y);
}`;
const shadowVertex = `#version 300 es
layout(location=0) in vec3 aPosition;
${sunProjection}
void main() { gl_Position = vec4(sunCoords(aPosition)*2.0-1.0,1.0); }`;
const shadowFragment = `#version 300 es
precision mediump float;
void main() {}`;
const cameraUniforms = `
uniform vec2 uViewport, uCenter, uPitch;
uniform float uFocal;
uniform vec3 uEye;
const float nearPlane = ${near}.0, farPlane = ${far}.0;
float windowDepth(float d) { return farPlane / (farPlane - nearPlane) * (1.0 - nearPlane / d); }
`;

const surfaceVertex = `#version 300 es
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aColor;
layout(location=2) in float aLayer;
layout(location=3) in vec3 aNormal;
layout(location=4) in float aSway;
uniform float uWind;
uniform vec3 uFeet;
${cameraUniforms}
out vec3 vPosition, vColor, vNormal;
out float vDepth;
flat out float vLayer;
void main() {
  vec3 pos = aPosition;
  if (aSway>0. && uWind>=0.) {
    // Fix the roots to the terrain, and bend stems away from each footfall.
    vec2 delta = pos.xy-uFeet.xy;
    float gust = sin(uWind*1.91+dot(pos.xy,vec2(.028,.017)));
    float brush = 1.-smoothstep(5.,25.,length(delta));
    pos.xy += aSway*(vec2(1.47,.43)*gust+delta*.39*brush);
    pos.z -= aSway*(abs(gust)*.37+brush*2.1);
  }
  vec3 eye = pos - uEye;
  float d = -dot(uPitch.yx, eye.yz);
  float down = dot(vec2(uPitch.x,-uPitch.y), eye.yz);
  vec2 center = vec2(2.0*uCenter.x/uViewport.x-1.0, 1.0-2.0*uCenter.y/uViewport.y);
  vec2 clip = center*d + vec2(eye.x,-down)*2.0*uFocal/uViewport;
  // Road markings are sampled more finely than the terrain triangles. Bias
  // their comparison locally; their own depths never overwrite the ground.
  float bias = aLayer > 0.0 ? 2.5 + .9*aLayer : 0.0;
  float z = (farPlane+nearPlane)/(farPlane-nearPlane)*d
    - (2.0*farPlane*nearPlane)/(farPlane-nearPlane);
  if (aLayer > 0.0 && d > nearPlane+bias) z = (windowDepth(d-bias)*2.0-1.0)*d;
  gl_Position = vec4(clip,z,d);
  vPosition = pos; vColor = aColor; vNormal = aNormal; vDepth = d; vLayer = aLayer;
}`;

const surfaceFragment = `#version 300 es
precision highp float;
uniform vec3 uEye;
uniform vec4 uLamp;
uniform vec3 uFeet;
uniform float uFocusDepth;
uniform float uDaylight;
uniform highp sampler2DShadow uSun;
uniform highp sampler2DShadow uMovingSun;
uniform bool uMoving;
uniform sampler2D uPigment;
${sunProjection}
in vec3 vPosition, vColor, vNormal;
in float vDepth;
flat in float vLayer;
out vec4 result;

float sunlight(vec3 p,float incidence) {
  // Each comparison tap is bilinear. Slightly offset taps soften the edge of
  // cedar branches while preserving the shadow of a railing or prayer pole.
  vec3 q = sunCoords(p);
  q.z -= mix(1.35,.46,incidence)*uShadowZ.y;
  vec2 stepUV = 1.65 / vec2(textureSize(uSun,0));
  float staticLight = .28*texture(uSun,q)
    + .18*texture(uSun,q+vec3(vec2(-.84,-.46)*stepUV,0))
    + .18*texture(uSun,q+vec3(vec2(.54,-.78)*stepUV,0))
    + .18*texture(uSun,q+vec3(vec2(.78,.50)*stepUV,0))
    + .18*texture(uSun,q+vec3(vec2(-.48,.83)*stepUV,0));
  return uMoving ? min(staticLight,texture(uMovingSun,q)) : staticLight;
}

vec3 pigment(vec3 p,vec3 n) {
  // Project onto each face's dominant plane so fibres climb walls and follow
  // roof slopes. Mipmaps soften the marks with distance rather than sparkling.
  vec2 paper = abs(n.z)>.65 ? p.xy : (abs(n.x)>abs(n.y) ? p.yz : p.xz);
  vec3 ink = texture(uPigment,paper/170.0).rgb-.5;
  float wash = texture(uPigment,paper/310.0+vec2(.32,.57)).r-.5;
  vec3 base = vColor * (1.0 + .26*ink.r + .19*wash);
  float meadow = vLayer == 0.0 ? 1.0 : smoothstep(.015,.075,vColor.g-vColor.r)*smoothstep(.62,.95,n.z);
  float grit = vLayer>0.0 ? smoothstep(.01,.08,vColor.r-vColor.b) : 0.0;
  base += meadow*ink.g*vec3(.19,.17,.08) + grit*ink.b*vec3(.16,.135,.085);
  return base;
}

void main() {
  bool character = vLayer < -1.5;
  vec3 face = cross(dFdx(vPosition),dFdy(vPosition));
  vec3 n = normalize(character && dot(vNormal,vNormal)>.001 ? vNormal : face);
  n = faceforward(n, vPosition-uEye, n);
  vec3 key = normalize(vec3(-castDirection,1.0));
  float incidence = max(dot(n,key),0.0);
  float direct = incidence * sunlight(vPosition,incidence);
  vec3 skyFill = vec3(.64,.73,.82) + max(0.0,n.z)*vec3(.065,.07,.065);
  skyFill += uDaylight * vec3(.10,.07,.025);
  vec3 material = vColor;
  if (character) {
    // Soft bounce from the open valley separates a turned cheek, braid or ear
    // from its silhouette even while the character is under a roof or tree.
    float bounce = .32 + .68*max(dot(n,normalize(vec3(-.4,.75,.55))),0.0);
    skyFill += bounce * vec3(.195,.15,.108);
  } else material = pigment(vPosition,n);
  vec3 color = material * (skyFill + direct*vec3(.49,.36,.205));
  // Rim bounce and soft contact under the feet tie the characters to the
  // same uneven ground as the shadow maps, including on narrow stone steps.
  if (character) {
    float rim = 1.0 - max(0.0,dot(n,normalize(uEye-vPosition)));
    color += vec3(.23,.16,.084) * rim*rim * smoothstep(-.2,.7,n.z+.25);
  } else if (vLayer>=0.0) {
    float contact = length((vPosition.xy-uFeet.xy)/vec2(13.,9.));
    color *= .56+.44*smoothstep(.0,1.1,contact);
  } else if (vDepth < uFocusDepth - 14.) {
    // Open a sightline through foreground foliage when the path turns
    // behind a branch. The standing figure should stay visible from above.
    vec3 aim = normalize(uFeet+vec3(0.,0.,30.)-uEye);
    float gap = length(cross(vPosition-uEye,aim))*uFocusDepth/max(vDepth,1.);
    if (gap < 37.) discard;
  }
  vec3 light = uLamp.xyz-vPosition;
  float distanceToLamp = length(light);
  float radius = mix(97.0,221.0,uLamp.w);
  float falloff = uLamp.w < 0.0 ? 0.0 : 1.0-smoothstep(0.0,radius,distanceToLamp);
  float grazing = .23 + .77*max(dot(n,light/max(.01,distanceToLamp)),0.0);
  color *= mix(vec3(.84,.89,.97),vec3(1.0),falloff);
  vec3 torchResponse = character ? vec3(.30,.17,.065) * (.45+material*.55) : vec3(.58,.31,.085);
  color += torchResponse * falloff*falloff*grazing*(1.0+uLamp.w*.68);
  if (!character) {
    float value=dot(color,vec3(.28,.59,.13));
    color=mix(vec3(value),color,1.15);
    // Broken pools of light between the canopies.
    float sun = texture(uPigment,vPosition.xy/510.0).r;
    color *= mix(vec3(.82,.90,.98),vec3(1.09,1.045,.99),smoothstep(.27,.68,sun));
  }
  float haze = smoothstep(75.0,875.0,vDepth-uFocusDepth);
  color = mix(color,vec3(.36,.46,.49)+uDaylight*vec3(.18,.12,.04),.68*haze);
  // Only the outskirts of the mesh dissolve into the illustrated mountains.
  // The play space is opaque; the colour target carries premultiplied alpha.
  float coverage = smoothstep(-195.0,55.0,vPosition.y)
    * smoothstep(-305.0,-45.0,vPosition.x) * (1.0-smoothstep(1550.0,1800.0,vPosition.x));
  result = vec4(color*coverage,coverage);
}`;

const actorVertex = `#version 300 es
layout(location=0) in vec2 aPixel;
layout(location=1) in vec2 aUV;
layout(location=2) in vec3 aAnchor;
uniform vec2 uViewport;
out vec2 vUV;
out float vY;
flat out vec3 vAnchor;
void main() {
  gl_Position = vec4(2.0*aPixel.x/uViewport.x-1.0,1.0-2.0*aPixel.y/uViewport.y,0.0,1.0);
  vUV = aUV; vY = aPixel.y; vAnchor = aAnchor;
}`;

const actorFragment = `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform highp sampler2D uGround;
${cameraUniforms}
in vec2 vUV;
in float vY;
flat in vec3 vAnchor;
out vec4 result;
void main() {
  result = texture(uAtlas,vUV);
  if (result.a < .003) discard;
  if (vAnchor.z > .5) {
    // A footprint or ring lies on the very triangle visible at this pixel.
    float ground = texelFetch(uGround,ivec2(gl_FragCoord.xy),0).r;
    if (ground >= 1.0) discard;
    gl_FragDepth = max(0.0,ground-.0000003);
  } else {
    // The character is a vertical card standing at the world's y of its feet.
    float footDown = (vAnchor.y-uCenter.y)/uFocal;
    float down = (vY-uCenter.y)/uFocal;
    float depth = vAnchor.x * (uPitch.y-footDown*uPitch.x)/(uPitch.y-down*uPitch.x);
    gl_FragDepth = windowDepth(max(nearPlane,depth-2.0));
  }
}`;

function program(gl, vertex, fragment) {
  const shaders = [vertex, fragment].map((source, index) => {
    const shader = gl.createShader(index ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    return shader;
  });
  const handle = gl.createProgram();
  for (const shader of shaders) gl.attachShader(handle, shader);
  gl.linkProgram(handle);
  for (const shader of shaders) gl.deleteShader(shader);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(handle));
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS); i++) {
    const name = gl.getActiveUniform(handle,i).name;
    uniforms[name] = gl.getUniformLocation(handle,name);
  }
  return { handle, uniforms };
}

function vertexArray(gl, sizes, locations) {
  const vao = gl.createVertexArray(), buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  const stride = sizes.reduce((sum, n) => sum+n,0)*4;
  let offset = 0;
  sizes.forEach((n,i) => {
    const attribute = locations?.[i] ?? i;
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute,n,gl.FLOAT,false,stride,offset);
    offset += n*4;
  });
  return { vao, buffer };
}

function texture(gl, filter) {
  const value = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,value);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return value;
}

function geometry(gl, world) {
  const mesh = vertexArray(gl,[3,3,1,1],[0,1,2,4]);
  const data = [];
  const low = [Infinity,Infinity,Infinity], high = [-Infinity,-Infinity,-Infinity];
  function append(faces, props = false) {
    for (const { points, color, layer = 0, sway } of faces) {
      const rgb = parseInt(color.slice(1),16);
      for (const [x,y,z] of points) {
        const shadow = [x+.41*z,y+.24*z,z];
        for (let k = 0; k < 3; k++) {
          low[k] = Math.min(low[k],shadow[k]-8);
          high[k] = Math.max(high[k],shadow[k]+8);
        }
      }
      for (let j = 2; j < points.length; j++) {
        for (const i of [0,j-1,j]) {
          data.push(...points[i],(rgb>>16)/255,((rgb>>8)&255)/255,(rgb&255)/255,props ? -1 : layer,sway?.[i] ?? 0);
        }
      }
    }
    return data.length/8;
  }
  const floor = append(world.ground.filter(f => !f.layer));
  const markings = append(world.ground.filter(f => f.layer).sort((a,b) => a.layer-b.layer));
  const total = append(world.props,true);
  // The sun can see character heads even in a level made only of low ground.
  high[2] += 100;
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
  return { ...mesh, floor, markings, total, low, high };
}

function setSunBounds(gl,u,mesh) {
  const { low,high } = mesh;
  gl.uniform4f(u.uShadowBounds,low[0],low[1],1/(high[0]-low[0]),1/(high[1]-low[1]));
  gl.uniform2f(u.uShadowZ,low[2],1/(high[2]-low[2]));
}

function sunTarget(gl,set,size) {
  const aspect = (set.high[0]-set.low[0])/(set.high[1]-set.low[1]);
  const width = Math.max(1,Math.round(size*Math.min(1,aspect)));
  const height = Math.max(1,Math.round(size*Math.min(1,1/aspect)));
  const map = texture(gl,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,width,height,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,map,0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete sun framebuffer.');
  return { map,target,width,height };
}

function startSun(gl,pass,set,shadow) {
  gl.bindFramebuffer(gl.FRAMEBUFFER,shadow.target);
  gl.viewport(0,0,shadow.width,shadow.height);
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.useProgram(pass.handle);
  setSunBounds(gl,pass.uniforms,set);
}

// The static set casts once. Only the smaller character map is cleared and
// redrawn as Maya turns and the cubs walk, so roofs and trees cost no extra pass.
function bakeSun(gl,set,pass,size) {
  const shadow = sunTarget(gl,set,size);
  startSun(gl,pass,set,shadow);
  gl.bindVertexArray(set.vao);
  gl.drawArrays(gl.TRIANGLES,0,set.floor);
  gl.drawArrays(gl.TRIANGLES,set.markings,set.total-set.markings);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.deleteFramebuffer(shadow.target);
  return shadow.map;
}

// A pose arrives as tightly packed world positions, sRGB colours and optional
// smooth normals. Upload just the used prefix of each typed array; keep the
// buffers for the next frame and batch every visible character in one draw.
function characterStream(gl) {
  let slots = [], nextSlot = 0, flatNormals = new Float32Array(0);
  function slot() {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buffers = [0,1,3].map(location => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.vertexAttribPointer(location,3,gl.FLOAT,false,0,0);
      gl.enableVertexAttribArray(location);
      return buffer;
    });
    return { vao,buffers,capacity:0,count:0 };
  }
  return characters => {
    let count = 0;
    for (const mesh of characters) count += mesh.count;
    if (!count) return null;
    // Rotate the writable storage so the GPU can finish the preceding frames.
    const target = slots[nextSlot] ??= slot();
    nextSlot = (nextSlot+1)%3;
    const grow = count > target.capacity;
    if (grow) target.capacity = nextPower(count);
    const fields = ['positions','colors','normals'];
    for (let i=0;i<fields.length;i++) {
      gl.bindBuffer(gl.ARRAY_BUFFER,target.buffers[i]);
      if (grow) gl.bufferData(gl.ARRAY_BUFFER,target.capacity*3*4,gl.STREAM_DRAW);
      let offset = 0;
      for (const mesh of characters) {
        const values = mesh.count*3;
        // In WebGL2, a source length of zero means "the entire remaining
        // array", even for a reusable mesh with zero vertices this frame.
        if (!values) continue;
        let source = mesh[fields[i]];
        if (!source && i===2) {
          if (flatNormals.length < values) flatNormals = new Float32Array(values);
          source = flatNormals;
        }
        gl.bufferSubData(gl.ARRAY_BUFFER,offset,source,0,values);
        offset += values*4;
      }
    }
    target.count = count;
    return target;
  };
}

// A tile of irregular dry-brush marks. Red holds the broad wash, green small
// blades for grassy surfaces, and blue specks for dirt/stone. Nothing scrolls
// with the screen, and faraway marks blend into the original facet colours.
function pigmentTexture(gl) {
  const size = 256, pixels = new Uint8Array(size*size*4);
  const hash = n => {
    let v = Math.imul(n ^ (n >>> 16),0x45d9f3b);
    v = Math.imul(v ^ (v >>> 16),0x45d9f3b);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  };
  function wash(x,y,nx,ny) {
    const fx=x*nx/size, fy=y*ny/size, ix=Math.floor(fx), iy=Math.floor(fy);
    const a=fx-ix, b=fy-iy, u=a*a*(3-2*a), v=b*b*(3-2*b);
    const value=(i,j)=>hash((i%nx)+(j%ny)*nx+nx*307);
    const top=value(ix,iy)*(1-u)+value(ix+1,iy)*u;
    const bottom=value(ix,iy+1)*(1-u)+value(ix+1,iy+1)*u;
    return top*(1-v)+bottom*v;
  }
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const i=(x+y*size)*4;
    pixels[i]=Math.round(255*(.45*wash(x,y,6,5)+.33*wash(x,y,18,38)+.22*hash(x+y*size)));
    pixels[i+1]=128; pixels[i+2]=128; pixels[i+3]=255;
  }
  for (let i=0;i<1160;i++) {
    const grass=i<590, channel=grass?1:2, seed=400000+i*7;
    const x=hash(seed)*size, y=hash(seed+1)*size;
    const length=grass?2.4+hash(seed+2)*4.8:.85+hash(seed+2)*1.9;
    const radius=grass?.6+hash(seed+3)*.8:.65+hash(seed+3)*.95;
    const lean=(grass?-.55:0)+(hash(seed+4)-.5)*.7;
    const delta=hash(seed+5)>.46?85:-69;
    for(let dx=-8;dx<=8;dx++)for(let dy=-8;dy<=8;dy++) {
      const along=grass?dy:dx, across=(grass?dx:dy)-lean*along;
      const coverage=1-(along/length)**2-(across/radius)**2;
      if(coverage<=0)continue;
      const xx=(Math.floor(x)+dx+size)%size, yy=(Math.floor(y)+dy+size)%size;
      pixels[(xx+yy*size)*4+channel]=128+coverage*delta;
    }
  }
  const tile=texture(gl,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  return tile;
}

function nextPower(value) { return 2**Math.ceil(Math.log2(Math.max(1,value))); }

// Use one canvas upload per sheet for all visible puppets, breath, shadows and
// light trails. Tiles include a transparent border to protect adjoining art.
function actorSheets(jobs, width, height, ratio, maxSize) {
  const tiles = [];
  let area = 0, widest = 0;
  for (const job of jobs) {
    const b = job.bounds;
    const x = Math.max(0,Math.floor(b.x)), y = Math.max(0,Math.floor(b.y));
    const right = Math.min(width,Math.ceil(b.x+b.width));
    const bottom = Math.min(height,Math.ceil(b.y+b.height));
    if (right <= x || bottom <= y || job.depth <= 1) continue;
    const w = Math.ceil((right-x)*ratio)+4, h = Math.ceil((bottom-y)*ratio)+4;
    tiles.push({ job, x, y, right, bottom, w, h });
    area += w*h; widest = Math.max(widest,w);
  }
  if (!tiles.length) return [];
  tiles.sort((a,b) => b.job.depth-a.job.depth);
  const pageWidth = Math.min(maxSize,nextPower(Math.max(64,widest,Math.sqrt(area))));
  const pages = [];
  let page, px, py, rowHeight;
  function newPage() {
    page = { tiles:[], width:pageWidth, height:0 };
    pages.push(page); px = 0; py = 0; rowHeight = 0;
  }
  newPage();
  for (const tile of tiles) {
    if (px+tile.w > pageWidth) { px = 0; py += rowHeight; rowHeight = 0; }
    if (py+tile.h > maxSize) newPage();
    tile.tx = px+2; tile.ty = py+2;
    page.tiles.push(tile);
    px += tile.w; rowHeight = Math.max(rowHeight,tile.h);
    page.height = py+rowHeight;
  }
  return pages;
}

function drawActors(gl, actor, jobs, frame, maxSize) {
  const { atlas, ink, bitmap, mesh } = actor;
  const ratio = Math.min(1.5,frame.dpr,(maxSize-6)/Math.max(frame.width,frame.height));
  const pages = actorSheets(jobs,frame.width,frame.height,ratio,maxSize);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D,bitmap);
  gl.bindVertexArray(mesh.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
  for (const page of pages) {
    const height = nextPower(page.height);
    if (atlas.width !== page.width || atlas.height !== height) {
      atlas.width = page.width; atlas.height = height;
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,atlas.width,atlas.height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    } else ink.clearRect(0,0,atlas.width,atlas.height);
    const vertices = [];
    for (const { job,x,y,right,bottom,tx,ty } of page.tiles) {
      const w = right-x, h = bottom-y;
      ink.save();
      ink.beginPath();
      ink.rect(tx,ty,w*ratio,h*ratio);
      ink.clip();
      ink.setTransform(ratio,0,0,ratio,tx-x*ratio,ty-y*ratio);
      job.draw(ink);
      ink.restore();
      const u = tx/atlas.width, v = ty/atlas.height;
      const u1 = (tx+w*ratio)/atlas.width, v1 = (ty+h*ratio)/atlas.height;
      const anchor = [job.depth,job.foot.y,job.ground ? 1 : 0];
      vertices.push(x,y,u,v,...anchor, right,y,u1,v,...anchor, x,bottom,u,v1,...anchor,
        x,bottom,u,v1,...anchor, right,y,u1,v,...anchor, right,bottom,u1,v1,...anchor);
    }
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES,0,vertices.length/7);
  }
}

function initialize(gl, world, document) {
  const surface = program(gl,surfaceVertex,surfaceFragment);
  const actors = program(gl,actorVertex,actorFragment);
  let set = geometry(gl,world);
  const maxSize = Math.min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const sun = program(gl,shadowVertex,shadowFragment);
  let shadowMap = bakeSun(gl,set,sun,maxSize);
  const brush = pigmentTexture(gl);
  const uploadCharacters = characterStream(gl);
  let movingShadow;
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = 1;
  const actor = { atlas, ink:atlas.getContext('2d'), bitmap:texture(gl,gl.LINEAR), mesh:vertexArray(gl,[2,2,3]) };
  if (!actor.ink) throw Error('Canvas 2D unavailable for character art.');
  const color = texture(gl,gl.NEAREST), ground = texture(gl,gl.NEAREST);
  const depth = gl.createRenderbuffer();
  const scene = gl.createFramebuffer(), groundCopy = gl.createFramebuffer();
  const renderLimit = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
  let allocatedWidth = 0, allocatedHeight = 0;

  function setWorld(world) {
    gl.deleteVertexArray(set.vao);
    gl.deleteBuffer(set.buffer);
    gl.deleteTexture(shadowMap);
    if (movingShadow) {
      gl.deleteFramebuffer(movingShadow.target);
      gl.deleteTexture(movingShadow.map);
      movingShadow = null;
    }
    set = geometry(gl,world);
    shadowMap = bakeSun(gl,set,sun,maxSize);
  }

  function resize(width,height) {
    if (width === allocatedWidth && height === allocatedHeight) return;
    gl.canvas.width = width; gl.canvas.height = height;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,color);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,width,height);
    gl.bindFramebuffer(gl.FRAMEBUFFER,scene);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete scene framebuffer.');
    gl.bindTexture(gl.TEXTURE_2D,ground);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,width,height,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,groundCopy);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,ground,0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete ground framebuffer.');
    allocatedWidth = width; allocatedHeight = height;
  }

  function draw(ctx,camera,jobs,frame) {
    const {width,height,lamp,player} = frame;
    const ratio = Math.min(frame.dpr,renderLimit/Math.max(width,height));
    const w = Math.max(1,Math.round(width*ratio)), h = Math.max(1,Math.round(height*ratio));
    resize(w,h);
    const view = camera.view();
    function use(pass) {
      gl.useProgram(pass.handle);
      const u = pass.uniforms;
      gl.uniform2f(u.uViewport,width,height);
      gl.uniform2f(u.uCenter,view.centerX,view.centerY);
      gl.uniform2f(u.uPitch,view.sinPitch,view.cosPitch);
      gl.uniform1f(u.uFocal,view.focalLength);
      return u;
    }
    const pose = frame.characters && uploadCharacters(frame.characters);
    if (pose) {
      movingShadow ??= sunTarget(gl,set,Math.min(1024,maxSize));
      startSun(gl,sun,set,movingShadow);
      gl.bindVertexArray(pose.vao);
      gl.drawArrays(gl.TRIANGLES,0,pose.count);
    }
    gl.viewport(0,0,w,h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,scene);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.disable(gl.BLEND); gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const u = use(surface);
    setSunBounds(gl,u,set);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,shadowMap);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D,brush);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D,pose ? movingShadow.map : shadowMap);
    gl.uniform1i(u.uSun,2); gl.uniform1i(u.uPigment,3);
    gl.uniform1i(u.uMovingSun,4); gl.uniform1i(u.uMoving,pose ? 1 : 0);
    gl.uniform3f(u.uEye,view.eyeX,view.eyeY,view.eyeHeight);
    if (lamp) gl.uniform4f(u.uLamp,lamp.x,lamp.y,lamp.z,lamp.pulse);
    else gl.uniform4f(u.uLamp,0,0,0,-1);
    gl.uniform1f(u.uWind,frame.wind);
    gl.uniform3f(u.uFeet,player.x,player.y,camera.groundHeight(player.x,player.y));
    gl.uniform1f(u.uFocusDepth,camera.project(player.x,player.y).depth);
    gl.uniform1f(u.uDaylight,frame.daylight);
    gl.bindVertexArray(set.vao);
    gl.drawArrays(gl.TRIANGLES,0,set.floor);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES,set.floor,set.markings-set.floor);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,groundCopy);
    gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.DEPTH_BUFFER_BIT,gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER,scene);
    gl.depthMask(true);
    gl.drawArrays(gl.TRIANGLES,set.markings,set.total-set.markings);
    if (pose) {
      gl.bindVertexArray(pose.vao);
      // Attribute 2 is disabled for the characters: use their common material.
      gl.vertexAttrib1f(2,-2);
      gl.drawArrays(gl.TRIANGLES,0,pose.count);
    }
    gl.depthMask(false);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const sprite = use(actors);
    gl.uniform1i(sprite.uAtlas,0); gl.uniform1i(sprite.uGround,1);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,ground);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    drawActors(gl,actor,jobs,frame,maxSize);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,scene);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
    gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    ctx.drawImage(gl.canvas,0,0,width,height);
    return true;
  }
  return { draw, setWorld };
}

export function createTerraceSurface(world,canvas2D) {
  const document = canvas2D.ownerDocument;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha:true, antialias:false, premultipliedAlpha:true });
  if (!gl) return null;
  let render;
  function restore() {
    try { render = initialize(gl,world,document); }
    catch (error) { console.warn('Terrace graphics unavailable.',error.message); render = null; }
  }
  restore();
  if (!render) return null;
  canvas.addEventListener('webglcontextlost',event => { event.preventDefault(); render = null; });
  canvas.addEventListener('webglcontextrestored',restore);
  return {
    get available() { return Boolean(render) && !gl.isContextLost(); },
    setWorld(nextWorld) {
      world = nextWorld;
      if (!render || gl.isContextLost()) return;
      try { render.setWorld(world); }
      catch (error) { console.warn('Terrace graphics unavailable.',error.message); render = null; }
    },
    draw(ctx,camera,jobs,frame) {
      if (!render || gl.isContextLost()) return false;
      try { return render.draw(ctx,camera,jobs,frame); }
      catch (error) { console.warn('Terrace graphics unavailable.',error.message); render = null; return false; }
    },
  };
}
