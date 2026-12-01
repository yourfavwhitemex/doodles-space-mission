// Pastel Planet Flyers — WebGL 3D renderer
// Real 3D terrain (no painted map), water below the land, instanced 3D assets, real-time sun shadows,
// contact shadows from object footprints, 3D clouds and orbs, 3D ships and cartoon rocket FX.
(function () {
  'use strict';
  const S = window.PPF_SIM;
  const WORLD = 16000, CURVE_R = 18000; // a small round planet: the ground falls away toward the horizon
  const SUN = (() => { const v = [-0.45, 0.8, -0.4]; const l = Math.hypot(...v); return v.map((x) => x / l); })();
  const SHADOW_K = 0.55;
  const SHADOW_DIR = [-SUN[0] / Math.hypot(SUN[0], SUN[2]), -SUN[2] / Math.hypot(SUN[0], SUN[2])];
  const HAZE = [0.86, 0.88, 0.99];
  let gl, isGL2 = false, W = 1, H = 1, inst = null, mobile = false;
  const P = {};
  let tiles = [], water = null, quadBuf = null, idxQuad = null;
  let texBiome = null, texDepth = null, texAO = null, texAtlas = null;
  const shipTex = {};
  let atlasRects = {};

  // ---------------------------------------------------------------- shaders
  let DERIV = '';
  let TERR_CULL = 0x0404; // FRONT; flipped below if the tiles wind the other way
  const COMMON = `
uniform vec3 uCam,uR,uU,uF;uniform vec2 uScale,uNF;uniform float uCurve;
vec4 toClip(vec3 p){vec3 d=p-uCam;d.y-=dot(d.xz,d.xz)*uCurve;float cx=dot(d,uR),cy=dot(d,uU),cz=dot(d,uF);
 float A=(uNF.y+uNF.x)/(uNF.y-uNF.x),B=-2.*uNF.y*uNF.x/(uNF.y-uNF.x);return vec4(cx*uScale.x,cy*uScale.y,A*cz+B,cz);}`;
  // light space: centre, axes, half-extent and depth range
  const LIGHT_VS = `uniform vec3 uLC,uLR,uLU,uLF;uniform vec2 uLE;
vec3 lightUV(vec3 p){vec3 d=p-uLC;return vec3(dot(d,uLR)/uLE.x,dot(d,uLU)/uLE.x,dot(d,uLF)/uLE.y)*0.5+0.5;}`;
  const SHADOW_FS = `uniform sampler2D uSM;uniform float uSMon,uSMtex;
float unpack(vec4 c){return dot(c,vec4(1.,1./255.,1./65025.,1./16581375.));}
float shadowAt(vec3 s,float bias){
 if(uSMon<0.5||s.x<0.01||s.y<0.01||s.x>0.99||s.y>0.99)return 1.;
 float t=uSMtex*1.25,sum=0.;
 sum+=step(s.z-bias,unpack(texture2D(uSM,s.xy)));
 sum+=step(s.z-bias,unpack(texture2D(uSM,s.xy+vec2(t,0.))));
 sum+=step(s.z-bias,unpack(texture2D(uSM,s.xy-vec2(t,0.))));
 sum+=step(s.z-bias,unpack(texture2D(uSM,s.xy+vec2(0.,t))));
 sum+=step(s.z-bias,unpack(texture2D(uSM,s.xy-vec2(0.,t))));
 float sh=sum/5.;
 float edge=smoothstep(0.01,0.08,min(min(s.x,s.y),min(1.-s.x,1.-s.y)));
 return mix(1.,sh,edge);}`;

  const TERR_VS = `precision highp float;attribute vec3 aPos;attribute vec3 aNrm;varying vec3 vW;varying vec3 vN;varying float vD;varying vec3 vS;${COMMON}${LIGHT_VS}
uniform float uOut;
void main(){vW=aPos;vN=aNrm;vD=length(aPos-uCam);vS=lightUV(aPos);vec3 p=aPos;if(uOut>0.)p+=aNrm*uOut*(1.2+vD*0.0022);gl_Position=toClip(p);}`;
  // cartoon terrain: flat colour fills, crisp region edges with ink lines, two-tone cel light
  const terrFS = () => `${DERIV}precision highp float;varying vec3 vW;varying vec3 vN;varying float vD;varying vec3 vS;
uniform sampler2D uBio,uAO;uniform float uHazeK,uOut;uniform vec3 uSun,uHaze,uCam;${SHADOW_FS}
float n2(vec2 p){return sin(p.x*0.0021+sin(p.y*0.0017)*1.9)*sin(p.y*0.0024+sin(p.x*0.0013)*1.6);}
const vec3 INK=vec3(0.24,0.20,0.32);
float crisp(float v,float t){
#ifdef HASD
 float w=max(fwidth(v),1e-4);return smoothstep(t-w,t+w,v);
#else
 return smoothstep(t-0.02,t+0.02,v);
#endif
}
float inkLine(float v,float t,float px){
#ifdef HASD
 float w=max(fwidth(v),1e-5);return 1.-smoothstep(px*0.5,px*0.5+1.,abs(v-t)/w);
#else
 return 0.;
#endif
}
void main(){
 float hz=(1.-exp(-vD*uHazeK))*0.93;
 if(uOut>0.){gl_FragColor=vec4(mix(INK,uHaze,hz),1.);return;}
 vec2 uv=clamp(vW.xz/${WORLD.toFixed(1)},0.,1.);
 vec4 bio=texture2D(uBio,uv);
 vec3 n=normalize(vN);float h=vW.y,slope=1.-n.y;
 float nz=n2(vW.xz),nz2=n2(vW.xz*3.7+vec2(311.,97.));
 float px=1.6;
 // meadow: flat mint with a few lighter painted patches
 float patchM=crisp(nz2,0.55);
 vec3 col=mix(vec3(0.72,0.93,0.66),vec3(0.80,0.96,0.71),patchM);
 float blos=crisp(bio.a,0.45);col=mix(col,vec3(0.99,0.87,0.93),blos);
 float line=inkLine(bio.a,0.45,px)*0.55;
 // sand
 float sandV=max(bio.r,1.-smoothstep(5.,26.,h));float sand=crisp(sandV,0.5);
 col=mix(col,vec3(1.0,0.91,0.79),sand);line=max(line,inkLine(sandV,0.5,px)*0.7);
 // canyon stripes
 float st=fract(h/46.+nz*0.15);
 vec3 can=mix(vec3(1.0,0.80,0.68),vec3(1.0,0.72,0.74),step(0.5,st));
 can=mix(can,vec3(1.0,0.89,0.76),step(0.82,st));
 float canW=crisp(slope,0.22);float canR=crisp(bio.g,0.5);
 col=mix(col,mix(vec3(1.0,0.86,0.72),can,canW),canR);line=max(line,inkLine(bio.g,0.5,px)*0.8);
 // mountains: flat lavender with a darker face on the steep side
 float rockV=max(bio.b*smoothstep(90.,300.,h),smoothstep(0.42,0.6,slope)*(1.-bio.g));float rock=crisp(rockV,0.5);
 vec3 rk=mix(vec3(0.80,0.77,0.97),vec3(0.69,0.65,0.93),crisp(slope,0.38));
 col=mix(col,rk,rock);line=max(line,inkLine(rockV,0.5,px)*0.6);
 // snow caps with an ink edge, like the reference
 float snowV=smoothstep(740.,880.,h+nz*70.)*(1.-smoothstep(0.42,0.62,slope));float snow=crisp(snowV,0.5);
 col=mix(col,vec3(1.0,1.0,1.0),snow);line=max(line,inkLine(snowV,0.5,px*1.3));
 // under water
 col=mix(col,vec3(0.62,0.80,0.98),crisp(-h,8.));
 // two-tone cel light: lit or shadow, no gradients
 float ndl=dot(n,uSun);
 float sh=shadowAt(vS,0.0006+0.002*(1.-clamp(ndl,0.,1.)));
 float ao=texture2D(uAO,uv).r;
 float litK=smoothstep(0.06,0.14,ndl)*smoothstep(0.35,0.65,sh)*(1.-step(0.33,ao));
 col*=mix(0.78,1.03,litK);
 // contour ink where the ground turns away from you (hill outlines)
 vec3 v=normalize(uCam-vW);float rim=dot(n,v);
 line=max(line,inkLine(rim,0.12,px*1.2)*smoothstep(0.08,0.16,slope)*0.85);
 col=mix(col,INK,line*(1.-smoothstep(3000.,12000.,vD)));
 col=mix(col,uHaze,hz);
 gl_FragColor=vec4(col,1.);}`;

  const WATER_VS = `precision highp float;attribute vec3 aPos;varying vec3 vW;varying float vD;varying vec3 vS;${COMMON}${LIGHT_VS}
void main(){vW=aPos;vD=length(aPos-uCam);vS=lightUV(aPos);gl_Position=toClip(aPos);}`;
  const WATER_FS = `precision highp float;varying vec3 vW;varying float vD;varying vec3 vS;
uniform sampler2D uDepth;uniform float uTime,uHazeK;uniform vec3 uSun,uHaze,uCam;${SHADOW_FS}
void main(){
 vec2 uv=vW.xz/${WORLD.toFixed(1)};
 float inside=step(0.,uv.x)*step(0.,uv.y)*step(uv.x,1.)*step(uv.y,1.);
 float dep=mix(1.,texture2D(uDepth,clamp(uv,0.,1.)).r,inside);
 vec3 shallow=vec3(0.62,0.93,0.98),deep=vec3(0.50,0.70,0.99);
 vec3 col=mix(shallow,deep,smoothstep(0.,0.7,dep));
 float w=sin(vW.x*0.02+uTime*1.3+sin(vW.z*0.013+uTime*0.6)*2.)*sin(vW.z*0.017-uTime*0.9+sin(vW.x*0.011)*2.);
 col+=vec3(1.)*step(0.9,w)*0.3*(1.-smoothstep(1500.,7000.,vD));
 float foam=(1.-smoothstep(0.02,0.07,dep))*inside*(0.6+0.4*sin(uTime*2.+vW.x*0.01));
 col=mix(col,vec3(1.),step(0.35,foam)*0.85);
 float ink=(1.-smoothstep(0.004,0.012,dep))*inside;col=mix(col,vec3(0.24,0.20,0.32),ink*0.85);
 vec3 v=normalize(uCam-vW);vec3 hv=normalize(v+uSun);col+=vec3(1.)*pow(max(hv.y,0.),220.)*0.35;
 float sh=shadowAt(vS,0.001);col*=0.72+0.28*sh;
 float a=mix(0.62,0.9,smoothstep(0.,0.5,dep));a=max(a,step(0.35,foam)*0.85);a=max(a,ink);
 float hz=(1.-exp(-vD*uHazeK))*0.93;col=mix(col,uHaze,hz);a=mix(a,1.,hz);
 gl_FragColor=vec4(col*a,a);}`;

  const SKY_VS = `attribute vec2 p;void main(){gl_Position=vec4(p,0.9999,1.);}`;
  const SKY_FS = `precision highp float;uniform vec3 uR,uU,uF;uniform vec2 uRes;uniform float uFocal,uDip,uHigh;uniform vec3 uHaze;
void main(){vec2 p=(gl_FragCoord.xy-0.5*uRes)/uFocal;vec3 d=normalize(uF+uR*p.x+uU*p.y);
 float el=d.y+uDip;
 vec3 top=mix(vec3(0.60,0.85,0.99),vec3(0.46,0.68,0.97),uHigh);
 vec3 c=mix(vec3(0.92,0.92,1.0),top,pow(clamp(el*2.,0.,1.),0.8));
 c=mix(c,uHaze,1.-smoothstep(-0.02,0.01,el));
 gl_FragColor=vec4(c,1.);}`;

  // meshes: optional instancing (x,y,z,yaw | sxz,sy), lit with the sun and cast shadows, optional ink outline
  const MESH_VS = (instanced) => `precision highp float;attribute vec3 aPos;attribute vec3 aNrm;attribute vec3 aCol;
${instanced ? 'attribute vec4 aI0;attribute vec2 aI1;' : 'uniform vec3 uM0,uM1,uM2,uMT;'}
varying vec3 vN;varying vec3 vC;varying float vD;varying vec3 vS;uniform float uOut;${COMMON}${LIGHT_VS}
void main(){
 ${instanced ? `float c=cos(aI0.w),s=sin(aI0.w);vec3 p=vec3((aPos.x*c-aPos.z*s)*aI1.x,aPos.y*aI1.y,(aPos.x*s+aPos.z*c)*aI1.x)+aI0.xyz;
 vec3 n=normalize(vec3((aNrm.x*c-aNrm.z*s)/aI1.x,aNrm.y/aI1.y,(aNrm.x*s+aNrm.z*c)/aI1.x));`
    : `vec3 p=uMT+uM0*aPos.x+uM1*aPos.y+uM2*aPos.z;vec3 n=normalize(uM0*aNrm.x+uM1*aNrm.y+uM2*aNrm.z);`}
 float d=length(p-uCam);vS=lightUV(p+n*3.);if(uOut>0.)p+=n*(uOut*(0.7+d*0.0017));vN=n;vC=aCol;vD=d;gl_Position=toClip(p);}`;
  const MESH_FS = `precision highp float;varying vec3 vN;varying vec3 vC;varying float vD;varying vec3 vS;
uniform vec3 uSun,uHaze,uTint;uniform float uOut,uHazeK,uAlpha;${SHADOW_FS}
void main(){vec3 c;if(uOut>0.)c=vec3(0.24,0.20,0.32);else{vec3 n=normalize(vN);float l=dot(n,uSun);
 float sh=shadowAt(vS,0.0015);
 c=vC*uTint*mix(0.80,1.04,smoothstep(0.05,0.13,l)*smoothstep(0.35,0.65,sh));}
 float hz=(1.-exp(-vD*uHazeK))*0.92;c=mix(c,uHaze,hz);gl_FragColor=vec4(c*uAlpha,uAlpha);}`;

  // shadow casters: depth packed into RGBA
  const SH_VS = (instanced) => `precision highp float;attribute vec3 aPos;${instanced ? 'attribute vec4 aI0;attribute vec2 aI1;' : 'uniform vec3 uM0,uM1,uM2,uMT;'}
varying float vZ;${LIGHT_VS}
void main(){${instanced ? 'float c=cos(aI0.w),s=sin(aI0.w);vec3 p=vec3((aPos.x*c-aPos.z*s)*aI1.x,aPos.y*aI1.y,(aPos.x*s+aPos.z*c)*aI1.x)+aI0.xyz;' : 'vec3 p=uMT+uM0*aPos.x+uM1*aPos.y+uM2*aPos.z;'}
 vec3 l=lightUV(p);vZ=l.z;gl_Position=vec4(l.xy*2.-1.,l.z*2.-1.,1.);}`;
  const SH_FS = `precision highp float;varying float vZ;
vec4 pack(float d){vec4 e=fract(d*vec4(1.,255.,65025.,16581375.));e-=e.yzww*vec4(1./255.,1./255.,1./255.,0.);return e;}
void main(){gl_FragColor=pack(clamp(vZ,0.,0.9999));}`;

  const Q_VS = `precision highp float;attribute vec3 aPos;attribute vec2 aUV;attribute vec4 aCol;varying vec2 vUV;varying vec4 vCol;varying float vD;${COMMON}
void main(){vUV=aUV;vCol=aCol;vD=length(aPos-uCam);gl_Position=toClip(aPos);}`;
  const Q_FS = `precision highp float;varying vec2 vUV;varying vec4 vCol;varying float vD;uniform sampler2D uTex;uniform float uCut,uHazeK,uFlat;uniform vec3 uHaze;
void main(){vec4 t=texture2D(uTex,vUV);if(uFlat>0.5)t=vec4(t.a);vec4 c=t*vCol;if(c.a<uCut)discard;
 float hz=(1.-exp(-vD*uHazeK))*0.9;c.rgb=mix(c.rgb,uHaze*c.a,hz);gl_FragColor=c;}`;

  function compile(vs, fs, attrs) {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o), s); return o; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name); }
    return { p, u, attrs };
  }

  // ---------------------------------------------------------------- init
  let SM = 2048, smFB = null, smTex = null, smOn = false;
  function init(canvas) {
    const opts = { antialias: true, alpha: false, premultipliedAlpha: false, depth: true };
    gl = canvas.getContext('webgl2', opts); isGL2 = !!gl;
    if (!gl) gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    if (!gl) return false;
    mobile = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    if (isGL2) inst = { div: (i, d) => gl.vertexAttribDivisor(i, d), draw: (m, n, t, o, c) => gl.drawElementsInstanced(m, n, t, o, c) };
    else { const e = gl.getExtension('ANGLE_instanced_arrays'); if (e) inst = { div: (i, d) => e.vertexAttribDivisorANGLE(i, d), draw: (m, n, t, o, c) => e.drawElementsInstancedANGLE(m, n, t, o, c) }; }
    if (isGL2) {
      // WebGL2: build the terrain as GLSL ES 3.00 so the ink lines can use fwidth
      DERIV = '';
      const vs3 = '#version 300 es\n' + TERR_VS.replace(/attribute /g, 'in ').replace(/varying /g, 'out ');
      const fs3 = '#version 300 es\n#define HASD 1\n' + terrFS().replace(/varying /g, 'in ').replace(/texture2D\(/g, 'texture(').replace('precision highp float;', 'precision highp float;out vec4 fragOut;').replace(/gl_FragColor/g, 'fragOut');
      P.terr = compile(vs3, fs3, ['aPos', 'aNrm']);
    } else {
      if (gl.getExtension('OES_standard_derivatives')) DERIV = '#extension GL_OES_standard_derivatives : enable\n#define HASD 1\n';
      P.terr = compile(TERR_VS, terrFS(), ['aPos', 'aNrm']);
    }
    P.water = compile(WATER_VS, WATER_FS, ['aPos']);
    P.sky = compile(SKY_VS, SKY_FS, ['p']);
    P.q = compile(Q_VS, Q_FS, ['aPos', 'aUV', 'aCol']);
    P.m = compile(MESH_VS(false), MESH_FS, ['aPos', 'aNrm', 'aCol']);
    P.sh = compile(SH_VS(false), SH_FS, ['aPos']);
    if (inst) { P.mi = compile(MESH_VS(true), MESH_FS, ['aPos', 'aNrm', 'aCol', 'aI0', 'aI1']); P.shi = compile(SH_VS(true), SH_FS, ['aPos', 'aNrm', 'aCol', 'aI0', 'aI1']); }
    P.skyBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, P.skyBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    texBiome = solidTex([0, 0, 0, 0]); texDepth = solidTex([255, 255, 255, 255]); texAO = solidTex([0, 0, 0, 0]);
    // shadow map
    SM = mobile ? 1024 : 2048;
    smTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, smTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SM, SM, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SM, SM);
    smFB = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, smFB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, smTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    smOn = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    quadBuf = gl.createBuffer();
    const nq = 8192, idx = new Uint16Array(nq * 6);
    for (let i = 0; i < nq; i++) { const b = i * 4; idx.set([b, b + 1, b + 2, b, b + 2, b + 3], i * 6); }
    idxQuad = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxQuad); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    orbMesh = meshFromBuilder(sphereBuilder(1, [1, 0.93, 0.62], 14, 10));
    { // Gloomling: a grumpy storm-puff with big eyes and cross brows (faces -Z, radius ~1)
      const b = { p: [], n: [], c: [], i: [] }, body = [0.56, 0.50, 0.78], dark = [0.24, 0.20, 0.32];
      sphereBuilder(1, body, 16, 12, 0, 0, 0, 1, 0.86, 0.95, b);
      sphereBuilder(1, body, 12, 9, -0.72, 0.38, 0.15, 0.5, 0.48, 0.5, b); sphereBuilder(1, body, 12, 9, 0.72, 0.38, 0.15, 0.5, 0.48, 0.5, b);
      sphereBuilder(1, body, 12, 9, 0, 0.72, 0.2, 0.55, 0.45, 0.55, b);
      for (const sx of [-1, 1]) {
        sphereBuilder(1, [1, 1, 1], 12, 9, sx * 0.34, 0.12, -0.8, 0.26, 0.3, 0.16, b);
        sphereBuilder(1, dark, 10, 7, sx * 0.31, 0.08, -0.93, 0.12, 0.14, 0.06, b);
        sphereBuilder(1, dark, 8, 5, sx * 0.33, 0.45, -0.82, 0.24, 0.05, 0.06, b); // brows
        sphereBuilder(1, [1, 0.62, 0.78], 8, 6, sx * 0.55, -0.22, -0.72, 0.13, 0.08, 0.06, b); // cheeks
      }
      sphereBuilder(1, dark, 10, 6, 0, -0.3, -0.86, 0.16, 0.05, 0.06, b); // frown
      enemyMesh = meshFromBuilder(b);
    }
    return true;
  }
  function solidTex(rgba) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); return t; }
  const isPOT = (n) => (n & (n - 1)) === 0;
  function uploadCanvas(tex, c, mip, premul, fmt) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!premul);
    const f = fmt || (premul ? gl.RGBA : gl.RGB);
    gl.texImage2D(gl.TEXTURE_2D, 0, f, f, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const canMip = mip && (isGL2 || (isPOT(c.width) && isPOT(c.height)));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, canMip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (canMip) gl.generateMipmap(gl.TEXTURE_2D);
  }
  // the painted map is no longer drawn: these are kept as no-ops for the loader
  function setMapSection() {}
  function setMask() {}
  function setBiome(img) { texBiome = gl.createTexture(); uploadCanvas(texBiome, img, true, false, gl.RGBA); }

  // ---------------------------------------------------------------- terrain (tiles) + water
  function mkMesh(v, idx) {
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    return { vb, ib, n: idx.length };
  }
  function buildTerrain() {
    const cells = mobile ? 384 : 576, T = cells / 8, step = WORLD / cells, g = S.groundAt;
    // a margin of sea floor around the map so the coast never ends at a cliff
    const M = 6, lo = -M, hi = cells + M;
    tiles = [];
    const tile = (i0, j0, i1, j1) => {
      const nx = i1 - i0 + 1, nz = j1 - j0 + 1, v = new Float32Array(nx * nz * 6);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const x = (i0 + i) * step, z = (j0 + j) * step;
        const inside = x >= 0 && z >= 0 && x <= WORLD && z <= WORLD;
        const h = inside ? g(x, z) : -150, hx = inside ? g(x + step, z) - g(x - step, z) : 0, hz = inside ? g(x, z + step) - g(x, z - step) : 0;
        let a = -hx, b = 2 * step, c = -hz; const l = Math.hypot(a, b, c);
        const o = (j * nx + i) * 6; v[o] = x; v[o + 1] = h; v[o + 2] = z; v[o + 3] = a / l; v[o + 4] = b / l; v[o + 5] = c / l;
      }
      const idx = new Uint16Array((nx - 1) * (nz - 1) * 6); let k = 0;
      for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx[k++] = a; idx[k++] = a + nx; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = a + nx; idx[k++] = a + nx + 1; }
      const m = mkMesh(v, idx); m.x = (i0 + i1) / 2 * step; m.z = (j0 + j1) / 2 * step; m.r = Math.hypot(i1 - i0, j1 - j0) * step / 2;
      let mx = -1e9; for (let q = 1; q < v.length; q += 6) mx = Math.max(mx, v[q]); m.top = mx;
      tiles.push(m);
    };
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) tile(j === 0 && i >= 0 ? i * T : i * T, j * T, (i + 1) * T, (j + 1) * T);
    // sea-floor skirt
    tile(lo, lo, hi, 0); tile(lo, cells, hi, hi); tile(lo, 0, 0, cells); tile(cells, 0, hi, cells);
    // water plane at y = 0 (tessellated so it follows the planet curve)
    const WL = -36000, WH = 52000, WN = 80, ws = (WH - WL) / WN, wv = new Float32Array((WN + 1) * (WN + 1) * 3), wi = new Uint16Array(WN * WN * 6);
    for (let j = 0; j <= WN; j++) for (let i = 0; i <= WN; i++) { const o = (j * (WN + 1) + i) * 3; wv[o] = WL + i * ws; wv[o + 1] = 0; wv[o + 2] = WL + j * ws; }
    let k = 0; for (let j = 0; j < WN; j++) for (let i = 0; i < WN; i++) { const a = j * (WN + 1) + i; wi[k++] = a; wi[k++] = a + WN + 1; wi[k++] = a + 1; wi[k++] = a + 1; wi[k++] = a + WN + 1; wi[k++] = a + WN + 2; }
    water = mkMesh(wv, wi);
    // water depth texture (0 = shoreline, 1 = deep)
    const hf = S.heightField(), N = hf.n, d = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) d[i] = Math.max(0, Math.min(255, Math.round(-hf.data[i] / 110 * 255)));
    texDepth = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texDepth);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, N, N, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, d);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (const [kk, vv] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, kk, vv);
  }

  // ---------------------------------------------------------------- static meshes (structures, clouds, rings, orbs)
  let sceneChunks = [], ringM = null, cloudChunks = [], orbMesh = null, enemyMesh = null;
  function meshFromBuilder(b) {
    const n = b.p.length / 3, v = new Float32Array(n * 9);
    for (let i = 0, k = 0; i < n; i++) { v[k++] = b.p[i * 3]; v[k++] = b.p[i * 3 + 1]; v[k++] = b.p[i * 3 + 2]; v[k++] = b.n[i * 3]; v[k++] = b.n[i * 3 + 1]; v[k++] = b.n[i * 3 + 2]; v[k++] = b.c[i * 3]; v[k++] = b.c[i * 3 + 1]; v[k++] = b.c[i * 3 + 2]; }
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(b.i), gl.STATIC_DRAW);
    return { vb, ib, n: b.i.length };
  }
  function sphereBuilder(r, col, seg, rings, cx, cy, cz, sx, sy, sz, b) {
    b = b || { p: [], n: [], c: [], i: [] }; cx = cx || 0; cy = cy || 0; cz = cz || 0; sx = sx || r; sy = sy || r; sz = sz || r;
    const base = b.p.length / 3;
    for (let j = 0; j <= rings; j++) { const th = j / rings * Math.PI; for (let i = 0; i <= seg; i++) { const ph = i / seg * Math.PI * 2;
      const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      b.p.push(cx + n[0] * sx, cy + n[1] * sy, cz + n[2] * sz); b.n.push(n[0], n[1], n[2]); b.c.push(col[0], col[1], col[2]); } }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, d = a + seg + 1; b.i.push(a, a + 1, d, a + 1, d + 1, d); }
    return b;
  }
  // instanced asset sets: [{ mesh:{vb,ib,n}, cat, cells:[{x,z,buf,count}], outline, cast, dist }]
  let instSets = [];
  function setScene(scene) {
    const chunks = Array.isArray(scene) ? scene : scene.chunks;
    for (const c of sceneChunks) { gl.deleteBuffer(c.vb); gl.deleteBuffer(c.ib); }
    sceneChunks = chunks.map((c) => Object.assign(meshFromBuilder(c.b), { kind: c.kind, x: c.x, z: c.z }));
    if (!ringM) ringM = meshFromBuilder(window.PPF_MODELS.ringMesh());
    for (const s of instSets) for (const c of s.cells) gl.deleteBuffer(c.buf);
    instSets = [];
    if (scene.inst) for (const set of scene.inst) addInstSet(set);
    if (scene.footprints) setAO(scene.footprints);
  }
  const meshCache = new Map();
  function gpuMesh(m) {
    if (meshCache.has(m)) return meshCache.get(m);
    const v = new Float32Array(m.np * 9);
    for (let i = 0; i < m.np; i++) for (let k = 0; k < 3; k++) { v[i * 9 + k] = m.p[i * 3 + k]; v[i * 9 + 3 + k] = m.n[i * 3 + k]; v[i * 9 + 6 + k] = m.c[i * 3 + k]; }
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.idx), gl.STATIC_DRAW);
    const g = { vb, ib, n: m.idx.length }; meshCache.set(m, g); return g;
  }
  function addInstSet(set) {
    const mesh = gpuMesh(set.mesh), CELL = 2000, cells = new Map(), L = set.items;
    for (let i = 0; i < L.length; i += 6) { const key = Math.floor(L[i] / CELL) + ',' + Math.floor(L[i + 2] / CELL); if (!cells.has(key)) cells.set(key, []); const a = cells.get(key); for (let k = 0; k < 6; k++) a.push(L[i + k]); }
    const out = [];
    for (const [key, a] of cells) { const [cx, cz] = key.split(',').map(Number); const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW);
      out.push({ x: (cx + 0.5) * CELL, z: (cz + 0.5) * CELL, buf, count: a.length / 6, data: a }); }
    instSets.push({ mesh, src: set.mesh, cat: set.cat, cells: out, outline: set.outline !== false, cast: set.cast !== false, dist: set.dist || 6000 });
  }
  // destructible scenery: hide every placed model a blast touches (scale 0 in its instance buffer) and hand back what was hit
  const NOBLAST = { flower: 1, grass: 1 };
  function blastAt(x, y, z, r, anyY) {
    const res = [], CELL = 2000;
    for (const s of instSets) { const m = s.src; if (!m || NOBLAST[s.cat]) continue;
      const hw = Math.max(-m.min[0], m.max[0], -m.min[2], m.max[2]), h = m.max[1] - m.min[1];
      for (const c of s.cells) { if (Math.abs(c.x - x) > CELL * 0.5 + 400 || Math.abs(c.z - z) > CELL * 0.5 + 400) continue; const a = c.data;
        for (let i = 0; i < a.length; i += 6) { const k = a[i + 4]; if (k <= 0) continue;
          const R = Math.max(hw * k * 0.75, 10) + r, dx = a[i] - x, dz = a[i + 2] - z; if (dx * dx + dz * dz > R * R) continue;
          const base = a[i + 1] + m.min[1] * k; if (!anyY && (y < base - r || y > base + h * k + r)) continue;
          res.push({ cat: s.cat, name: m.name, x: a[i], y: base + h * k * 0.5, z: a[i + 2], size: Math.max(hw * k, h * k * 0.5), cell: c, i, k, k2: a[i + 5] });
          a[i + 4] = 0; a[i + 5] = 0; gl.bindBuffer(gl.ARRAY_BUFFER, c.buf); gl.bufferSubData(gl.ARRAY_BUFFER, (i + 4) * 4, new Float32Array([0, 0])); } } }
    return res;
  }
  function unblast(it) { const a = it.cell.data; a[it.i + 4] = it.k; a[it.i + 5] = it.k2; gl.bindBuffer(gl.ARRAY_BUFFER, it.cell.buf); gl.bufferSubData(gl.ARRAY_BUFFER, (it.i + 4) * 4, new Float32Array([it.k, it.k2])); }
  // contact shadows: soft dark footprints under every placed object, baked into a ground texture
  function setAO(fp) {
    const N = 2048, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, N, N);
    const k = N / WORLD;
    for (const [px, pz, r, a] of fp) {
      const R = Math.max(1.5, r * k), g = x.createRadialGradient(px * k, pz * k, 0, px * k, pz * k, R);
      g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.55, `rgba(255,255,255,${a * 0.6})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(px * k, pz * k, R, 0, 7); x.fill();
    }
    texAO = gl.createTexture(); uploadCanvas(texAO, c, true, false, gl.LUMINANCE);
  }

  // ---------------------------------------------------------------- clouds (3D puff clusters)
  function setClouds(list) {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const byCell = new Map();
    for (const c of list) {
      const [x, z, s, alt] = c; const n = 5 + Math.floor(rnd() * 4), key = Math.floor(x / 4000) + ',' + Math.floor(z / 4000);
      if (!byCell.has(key)) byCell.set(key, { b: { p: [], n: [], c: [], i: [] }, x: 0, z: 0, k: 0 });
      const cell = byCell.get(key); cell.x += x; cell.z += z; cell.k++;
      for (let i = 0; i < n; i++) {
        const a = rnd() * 6.283, d = rnd() * 230 * s, r = (110 + rnd() * 110) * s * (1 - d / (420 * s) * 0.4);
        const shade = 0.95 + rnd() * 0.05;
        sphereBuilder(r, [shade, shade, 1], 12, 8, x + Math.cos(a) * d * 1.3, alt + (rnd() - 0.3) * 50 * s, z + Math.sin(a) * d * 0.8, r, r * 0.72, r, cell.b);
      }
    }
    cloudChunks = [...byCell.values()].filter((c) => c.b.i.length).map((c) => Object.assign(meshFromBuilder(c.b), { x: c.x / c.k, z: c.z / c.k }));
  }

  // ---------------------------------------------------------------- quad batches (FX)
  const QF = 9;
  let qData = new Float32Array(8192 * 4 * QF), qN = 0;
  function qBegin() { qN = 0; }
  function qPush(p0, p1, p2, p3, uv, col) {
    if (qN >= 8192 || !uv) return; const o = qN * 4 * QF; const d = qData; const [u0, v0, u1, v1] = uv; const [r, g, b, a] = col;
    const put = (k, p, u, v) => { const q = o + k * QF; d[q] = p[0]; d[q + 1] = p[1]; d[q + 2] = p[2]; d[q + 3] = u; d[q + 4] = v; d[q + 5] = r * a; d[q + 6] = g * a; d[q + 7] = b * a; d[q + 8] = a; };
    put(0, p0, u0, v1); put(1, p1, u1, v1); put(2, p2, u1, v0); put(3, p3, u0, v0); qN++;
  }
  function qFlush(tex, cut, blend, depthWrite, flat) {
    if (!qN || !tex) { qN = 0; return; }
    const pr = P.q; gl.useProgram(pr.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); gl.bufferData(gl.ARRAY_BUFFER, qData.subarray(0, qN * 4 * QF), gl.DYNAMIC_DRAW);
    attribs(3);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, QF * 4, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, QF * 4, 12); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, QF * 4, 20);
    setCam(pr); gl.uniform1f(pr.u.uCut, cut); gl.uniform1f(pr.u.uFlat, flat ? 1 : 0); gl.uniform1f(pr.u.uHazeK, camS.hazeK); gl.uniform3fv(pr.u.uHaze, HAZE);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(pr.u.uTex, 0);
    gl.enable(gl.BLEND); if (blend === 'add') gl.blendFunc(gl.ONE, gl.ONE); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(!!depthWrite);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxQuad); gl.drawElements(gl.TRIANGLES, qN * 6, gl.UNSIGNED_SHORT, 0);
    gl.depthMask(true); gl.disable(gl.BLEND); qN = 0;
  }
  let enabledAttribs = 0;
  function attribs(n) { for (let i = 0; i < 6; i++) { if (i < n) gl.enableVertexAttribArray(i); else gl.disableVertexAttribArray(i); if (inst) inst.div(i, 0); } enabledAttribs = n; }
  let camS = null;
  function setCam(pr) {
    const c = camS; gl.uniform3f(pr.u.uCam, c.x, c.y, c.z); gl.uniform3fv(pr.u.uR, c.r); gl.uniform3fv(pr.u.uU, c.u); gl.uniform3fv(pr.u.uF, c.f);
    gl.uniform2f(pr.u.uScale, c.focal / (W / 2), c.focal / (H / 2)); gl.uniform2f(pr.u.uNF, c.near, c.far); gl.uniform1f(pr.u.uCurve, 1 / (2 * CURVE_R));
  }
  // ---------------------------------------------------------------- light (shadow map) setup
  const LT = { c: [0, 0, 0], r: [1, 0, 0], u: [0, 0, 1], f: [0, -1, 0], e: 2400, d: 3200 };
  function setupLight(focus, extent) {
    const f = [-SUN[0], -SUN[1], -SUN[2]]; let r = [f[2], 0, -f[0]]; const rl = Math.hypot(r[0], r[2]); r = [r[0] / rl, 0, r[2] / rl];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    // snap the centre to whole shadow texels so shadows don't shimmer as you fly
    const texel = 2 * extent / SM, a = Math.round((focus[0] * r[0] + focus[1] * r[1] + focus[2] * r[2]) / texel) * texel, b = Math.round((focus[0] * u[0] + focus[1] * u[1] + focus[2] * u[2]) / texel) * texel, cz = focus[0] * f[0] + focus[1] * f[1] + focus[2] * f[2];
    LT.c = [r[0] * a + u[0] * b + f[0] * cz, r[1] * a + u[1] * b + f[1] * cz, r[2] * a + u[2] * b + f[2] * cz]; LT.r = r; LT.u = u; LT.f = f; LT.e = extent;
  }
  function setLight(pr) {
    gl.uniform3fv(pr.u.uLC, LT.c); gl.uniform3fv(pr.u.uLR, LT.r); gl.uniform3fv(pr.u.uLU, LT.u); gl.uniform3fv(pr.u.uLF, LT.f); gl.uniform2f(pr.u.uLE, LT.e, LT.d);
    if (pr.u.uSM) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, smTex); gl.uniform1i(pr.u.uSM, 3); gl.uniform1f(pr.u.uSMon, smOn && shadowsReady ? 1 : 0); gl.uniform1f(pr.u.uSMtex, 1 / SM); gl.activeTexture(gl.TEXTURE0); }
  }
  let shadowsReady = false;
  const near2 = (x, z, cx, cz, R) => (x - cx) * (x - cx) + (z - cz) * (z - cz) < R * R;

  function bindMesh(m, stride) {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    if (stride >= 24 && enabledAttribs > 1) gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    if (stride >= 36 && enabledAttribs > 2) gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
  }
  function setM(pr, M) { gl.uniform3fv(pr.u.uM0, M[0]); gl.uniform3fv(pr.u.uM1, M[1]); gl.uniform3fv(pr.u.uM2, M[2]); gl.uniform3fv(pr.u.uMT, M[3]); }
  const ID = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]];
  function bindInst(c) {
    gl.bindBuffer(gl.ARRAY_BUFFER, c.buf);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, 24, 16);
    inst.div(3, 1); inst.div(4, 1);
  }

  // ---------------------------------------------------------------- shadow pass
  function shadowPass(o, focus) {
    if (!smOn) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, smFB); gl.viewport(0, 0, SM, SM);
    gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
    const cx = focus[0], cz = focus[2], R = LT.e * 1.5 + 2000;
    let pr = P.sh; gl.useProgram(pr.p); setLight(pr); attribs(1);
    setM(pr, ID);
    for (const t of tiles) if (t.top > 120 && near2(t.x, t.z, cx, cz, R + t.r)) { bindMesh(t, 24); gl.drawElements(gl.TRIANGLES, t.n, gl.UNSIGNED_SHORT, 0); }
    for (const c of sceneChunks) if (near2(c.x, c.z, cx, cz, R)) { bindMesh(c, 36); gl.drawElements(gl.TRIANGLES, c.n, gl.UNSIGNED_SHORT, 0); }
    for (const c of cloudChunks) if (near2(c.x, c.z, cx - SHADOW_DIR[0] * 900, cz - SHADOW_DIR[1] * 900, R + 2500)) { bindMesh(c, 36); gl.drawElements(gl.TRIANGLES, c.n, gl.UNSIGNED_SHORT, 0); }
    if (o.rings && ringM) for (const r of o.rings) { setM(pr, ringMatrix(r)); bindMesh(ringM, 36); gl.drawElements(gl.TRIANGLES, ringM.n, gl.UNSIGNED_SHORT, 0); }
    if (o.ship && shipM && ship3d[o.ship.id]) { setM(pr, shipM); for (const c of ship3d[o.ship.id].solid) { bindMesh(c, 36); gl.drawElements(gl.TRIANGLES, c.n, gl.UNSIGNED_SHORT, 0); } }
    if (inst && instSets.length) {
      pr = P.shi; gl.useProgram(pr.p); setLight(pr); attribs(5);
      for (const s of instSets) { if (!s.cast) continue;
        for (const c of s.cells) { if (!near2(c.x, c.z, cx, cz, LT.e * 1.45 + 1500)) continue; bindMesh(s.mesh, 36); bindInst(c); inst.draw(gl.TRIANGLES, s.mesh.n, gl.UNSIGNED_SHORT, 0, c.count); } }
      attribs(0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    shadowsReady = true;
  }

  // ---------------------------------------------------------------- main mesh drawing
  function drawMesh(m, M, tint, alpha, outline) {
    const pr = P.m; setM(pr, M); bindMesh(m, 36);
    gl.uniform3fv(pr.u.uTint, tint || [1, 1, 1]); gl.uniform1f(pr.u.uAlpha, alpha == null ? 1 : alpha);
    gl.uniform1f(pr.u.uOut, 0); gl.cullFace(gl.BACK); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
    if (outline === 0) return;
    gl.uniform1f(pr.u.uOut, outline || 1); gl.cullFace(gl.FRONT); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
  }
  function meshProgram(pr) {
    gl.useProgram(pr.p); setCam(pr); setLight(pr);
    gl.uniform3fv(pr.u.uSun, SUN); gl.uniform3fv(pr.u.uHaze, HAZE); gl.uniform1f(pr.u.uHazeK, camS.hazeK);
  }
  const visible = (x, z, lim) => { const dx = x - camS.x, dz = z - camS.z, d = Math.hypot(dx, dz); if (d > lim) return false; return !(dx * camS.f[0] + dz * camS.f[2] - camS.y * camS.f[1] < -2200 && d > 2200); };
  function ringMatrix(r) { const sx = -r.nz, sz = r.nx; return [[sx, 0, sz], [0, 1, 0], [-r.nx, 0, -r.nz], [r.x, r.alt, r.z]]; }
  function drawModels(o) {
    meshProgram(P.m); attribs(3);
    gl.enable(gl.CULL_FACE); gl.frontFace(gl.CCW);
    for (const c of sceneChunks) {
      const lim = c.kind === 'tree' ? o.treeDist + 1450 : c.kind === 'flower' ? Math.min(5200, o.treeDist + 400) : c.kind === 'rock' ? 6500 : 22000;
      if (visible(c.x, c.z, lim)) drawMesh(c, ID);
    }
    for (const c of cloudChunks) if (visible(c.x, c.z, 30000)) drawMesh(c, ID, [1.22, 1.22, 1.26], 1, 1.4);
    if (o.rings && ringM) for (const r of o.rings) drawMesh(ringM, ringMatrix(r), r.tint, 1);
    if (o.orbs) for (const b of o.orbs) drawMesh(orbMesh, [[b.r, 0, 0], [0, b.r, 0], [0, 0, b.r], [b.x, b.y, b.z]], [1.05, 1.0, 1.08], 1, 0.8);
    if (o.enemies && enemyMesh) for (const e of o.enemies) { const c = Math.cos(e.yaw), s2 = Math.sin(e.yaw), r = e.r, k = e.squash || 1;
      drawMesh(enemyMesh, [[c * r * k, 0, s2 * r * k], [0, r / k, 0], [-s2 * r * k, 0, c * r * k], [e.x, e.y, e.z]], e.flash ? [1.7, 1.6, 1.7] : (e.tint || [1, 1, 1]), 1, 1.2); }
    if (o.shots) for (const b of o.shots) { const d = b.d, r = b.r, L = b.len || r; const sx = [d[2], 0, -d[0]], sl = Math.hypot(sx[0], sx[2]) || 1;
      const X = [sx[0] / sl * r, 0, sx[2] / sl * r], Y = [0, r, 0], Z = [d[0] * L, d[1] * L, d[2] * L];
      drawMesh(orbMesh, [X, Y, Z, [b.x, b.y, b.z]], b.tint, 1, b.out == null ? 0.5 : b.out); }
    // instanced assets
    if (inst && instSets.length) {
      const pr = P.mi; meshProgram(pr); attribs(5);
      gl.uniform3fv(pr.u.uTint, [1, 1, 1]); gl.uniform1f(pr.u.uAlpha, 1);
      const far = o.treeDist / 6000;
      for (const s of instSets) {
        const lim = s.dist * (s.cat === 'flower' || s.cat === 'grass' ? 1 : far);
        for (const c of s.cells) {
          if (!visible(c.x, c.z, lim + 1400)) continue;
          bindMesh(s.mesh, 36); bindInst(c);
          gl.uniform1f(pr.u.uOut, 0); gl.cullFace(gl.BACK); inst.draw(gl.TRIANGLES, s.mesh.n, gl.UNSIGNED_SHORT, 0, c.count);
          if (s.outline) { gl.uniform1f(pr.u.uOut, 1); gl.cullFace(gl.FRONT); inst.draw(gl.TRIANGLES, s.mesh.n, gl.UNSIGNED_SHORT, 0, c.count); }
        }
      }
      attribs(3); meshProgram(P.m);
    }
    gl.disable(gl.CULL_FACE);
  }

  // ---------------------------------------------------------------- atlas (FX) & ship images
  function setAtlas(art) {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 512; const x = c.getContext('2d');
    let px = 0;
    const put = (name, img, w, h) => { x.drawImage(img, px + 2, 2, w - 4, h - 4); atlasRects[name] = [(px + 2) / 2048, 2 / 512, (px + w - 2) / 2048, (h - 2) / 512]; px += w; };
    put('orb', art.orb, 128, 128); put('glow', art.glow, 128, 128);
    texAtlas = gl.createTexture(); uploadCanvas(texAtlas, c, true, true);
  }
  function setShipImage(id, img) {
    const S2 = 512, c = document.createElement('canvas'); c.width = c.height = S2; const x = c.getContext('2d');
    const k = S2 / Math.max(img.width, img.height), w = img.width * k, h = img.height * k;
    x.drawImage(img, (S2 - w) / 2, (S2 - h) / 2, w, h);
    const t = gl.createTexture(); uploadCanvas(t, c, true, true);
    shipTex[id] = { t, uv: [(S2 - w) / 2 / S2, (S2 - h) / 2 / S2, (S2 + w) / 2 / S2, (S2 + h) / 2 / S2], aspect: img.width / img.height };
  }

  // ---------------------------------------------------------------- 3D ships
  const ship3d = {}; let shipM = null;
  function b64(s, T) { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new T(u.buffer); }
  function setShip3D(id, d) {
    if (!gl || ship3d[id]) return;
    const lo = d.lo, hi = d.hi, mk = (e) => {
      const q = b64(e.p, Uint16Array), n = b64(e.nr, Int8Array), c = b64(e.c, Uint8Array), idx = b64(e.i, Uint16Array);
      const v = new Float32Array(e.n * 9);
      for (let i = 0; i < e.n; i++) { for (let k = 0; k < 3; k++) { v[i * 9 + k] = lo[k] + q[i * 3 + k] / 65535 * (hi[k] - lo[k]); v[i * 9 + 3 + k] = n[i * 3 + k] / 127; v[i * 9 + 6 + k] = c[i * 3 + k] / 255; } }
      const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      return { vb, ib, n: idx.length };
    };
    ship3d[id] = { solid: d.solid.map(mk), glass: (d.glass || []).map(mk), lo, hi, cy: (lo[1] + hi[1]) / 2, size: Math.max(hi[0] - lo[0], hi[2] - lo[2]) };
  }
  function shipMatrix(s) {
    const m = ship3d[s.id]; if (!m) return null;
    const b = s.basis, k = Math.max(s.w, s.l) * 0.95 / m.size;
    return [[b.r[0] * k, b.r[1] * k, b.r[2] * k], [b.u[0] * k, b.u[1] * k, b.u[2] * k], [-b.f[0] * k, -b.f[1] * k, -b.f[2] * k],
      [s.x - b.u[0] * m.cy * k, s.y - b.u[1] * m.cy * k, s.z - b.u[2] * m.cy * k]];
  }
  function drawShip3D(s) {
    const m = ship3d[s.id]; if (!m || !shipM) return false;
    const bl = s.blink, k = Math.max(s.w, s.l) * 0.95 / m.size;
    meshProgram(P.m); attribs(3);
    gl.enable(gl.CULL_FACE); gl.frontFace(gl.CCW);
    for (const c of m.solid) drawMesh(c, shipM, [bl, bl, bl], 1, k * 0.012);
    if (m.glass.length) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      for (const c of m.glass) drawMesh(c, shipM, [1.25, 1.25, 1.35], 0.3, 0);
      gl.depthMask(true); gl.disable(gl.BLEND); }
    gl.disable(gl.CULL_FACE);
    return true;
  }
  // fallback while a ship model downloads: stacked slices of the ship picture
  function local(s, lx, ly, lf, out) { const b = s.basis; out[0] = s.x + b.r[0] * lx + b.u[0] * ly + b.f[0] * lf; out[1] = s.y + b.r[1] * lx + b.u[1] * ly + b.f[1] * lf; out[2] = s.z + b.r[2] * lx + b.u[2] * ly + b.f[2] * lf; return out; }
  const sA = [0, 0, 0], sB = [0, 0, 0], sC = [0, 0, 0], sD = [0, 0, 0];
  function shipSlices(s) {
    const t = shipTex[s.id]; if (!t) return; const hw = s.w / 2, hl = s.l / 2, n = 14, T = s.thick;
    for (let k = 0; k < n; k++) {
      const f = k / (n - 1), y = -T / 2 + T * f, taper = 0.9 + 0.1 * Math.sin(Math.PI * Math.min(1, f * 1.15));
      const top = k === n - 1; const tint = top ? 1 : k === 0 ? 0.62 : 0.7 + 0.12 * f;
      local(s, -hw * taper, y, -hl * taper, sA); local(s, hw * taper, y, -hl * taper, sB); local(s, hw * taper, y, hl * taper, sC); local(s, -hw * taper, y, hl * taper, sD);
      qPush(sA, sB, sC, sD, t.uv, [tint * s.blink, tint * s.blink, tint * s.blink, 1]);
    }
  }

  // ---------------------------------------------------------------- FX sprites
  let texFx = null; const FXR = window.PPF_FX_RECTS || {};
  function setFx(img) { texFx = gl.createTexture(); uploadCanvas(texFx, img, false, true, gl.RGBA); }
  const WHITE = [1, 1, 1, 1];
  const fA = [0, 0, 0], fB = [0, 0, 0], fC = [0, 0, 0], fD = [0, 0, 0];
  const nrm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
  const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function sphere(x, y, z, r, rect, col) {
    const c = camS, R = c.r, U = c.u;
    for (let k = 0; k < 3; k++) { const p = k === 0 ? x : k === 1 ? y : z; fA[k] = p - R[k] * r - U[k] * r; fB[k] = p + R[k] * r - U[k] * r; fC[k] = p + R[k] * r + U[k] * r; fD[k] = p - R[k] * r + U[k] * r; }
    qPush(fA, fB, fC, fD, rect, col);
  }
  function axial(f) {
    const V = nrm3([f.p[0] - camS.x, f.p[1] - camS.y, f.p[2] - camS.z]); let A = f.axis.slice();
    const d = A[0] * V[0] + A[1] * V[1] + A[2] * V[2];
    A = [A[0] - V[0] * d * 0.85, A[1] - V[1] * d * 0.85, A[2] - V[2] * d * 0.85];
    if (Math.hypot(A[0], A[1], A[2]) < 0.2) A = [-camS.u[0], -camS.u[1], -camS.u[2]];
    nrm3(A); const Sd = nrm3(crs(A, V)), hw = f.w / 2, L = f.len;
    for (let k = 0; k < 3; k++) { fD[k] = f.p[k] - Sd[k] * hw; fC[k] = f.p[k] + Sd[k] * hw; fB[k] = fC[k] + A[k] * L; fA[k] = fD[k] + A[k] * L; }
    qPush(fA, fB, fC, fD, FXR[f.rect], f.col || WHITE);
  }
  function ribbon(r) {
    const Pt = r.pts, n = Pt.length; if (n < 2) return; const R = FXR[r.rect]; if (!R) return;
    const hw = r.w / 2; let prevL = null, prevR = null, prevV = R[1];
    for (let i = 0; i < n; i++) {
      const a = Pt[Math.max(0, i - 1)], b = Pt[Math.min(n - 1, i + 1)];
      const dir = nrm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), V = nrm3([Pt[i][0] - camS.x, Pt[i][1] - camS.y, Pt[i][2] - camS.z]);
      const Sd = nrm3(crs(dir, V)), w = hw * (r.taper ? 1 - 0.35 * i / (n - 1) : 1);
      const Lp = [Pt[i][0] - Sd[0] * w, Pt[i][1] - Sd[1] * w, Pt[i][2] - Sd[2] * w], Rp = [Pt[i][0] + Sd[0] * w, Pt[i][1] + Sd[1] * w, Pt[i][2] + Sd[2] * w];
      const v = R[1] + (R[3] - R[1]) * (i / (n - 1));
      if (prevL) qPush(Lp, Rp, prevR, prevL, [R[0], prevV, R[2], v], r.col || WHITE);
      prevL = Lp; prevR = Rp; prevV = v;
    }
  }

  // ---------------------------------------------------------------- frame
  function frame(o) {
    camS = o.cam; W = o.W; H = o.H;
    shipM = o.ship && o.ship.visible !== undefined ? shipMatrix(o.ship) : null;
    // shadow map follows what you are looking at
    const over = camS.f[1] < -0.95;
    const focus = o.ship ? [o.ship.x, Math.max(0, S.groundAt(o.ship.x, o.ship.z)), o.ship.z] : [camS.x + camS.f[0] * 900, 0, camS.z + camS.f[2] * 900];
    if (!o.ship && over) { focus[0] = camS.x; focus[2] = camS.z; }
    if (o.ship && !over) { focus[0] += camS.f[0] * 700; focus[2] += camS.f[2] * 700; }
    setupLight(focus, over ? Math.min(2600, 900 + camS.y * 0.9) : (mobile ? 1800 : 2300));
    shadowPass(o, focus);
    gl.viewport(0, 0, W, H);
    gl.clearColor(HAZE[0], HAZE[1], HAZE[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    attribs(0);
    // sky
    gl.disable(gl.DEPTH_TEST);
    { const pr = P.sky; gl.useProgram(pr.p); gl.bindBuffer(gl.ARRAY_BUFFER, P.skyBuf); attribs(1); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform3fv(pr.u.uR, camS.r); gl.uniform3fv(pr.u.uU, camS.u); gl.uniform3fv(pr.u.uF, camS.f); gl.uniform2f(pr.u.uRes, W, H); gl.uniform1f(pr.u.uFocal, camS.focal);
      gl.uniform1f(pr.u.uDip, 2 * Math.sqrt(Math.max(0, camS.y) / (2 * CURVE_R))); gl.uniform1f(pr.u.uHigh, Math.min(1, Math.max(0, camS.y - 800) / 4000)); gl.uniform3fv(pr.u.uHaze, HAZE);
      gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    // terrain
    { const pr = P.terr; gl.useProgram(pr.p); setCam(pr); setLight(pr); attribs(2);
      gl.uniform1f(pr.u.uHazeK, camS.hazeK); gl.uniform3fv(pr.u.uSun, SUN); gl.uniform3fv(pr.u.uHaze, HAZE);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texBiome); gl.uniform1i(pr.u.uBio, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texAO); gl.uniform1i(pr.u.uAO, 2);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1f(pr.u.uOut, 0);
      const vis = [];
      for (const t of tiles) { const dx = t.x - camS.x, dz = t.z - camS.z, d = Math.hypot(dx, dz) - t.r;
        if (d > 2000 && dx * camS.f[0] + dz * camS.f[2] - camS.y * camS.f[1] < -t.r - 2000) continue;
        vis.push([t, d]); bindMesh(t, 24); gl.drawElements(gl.TRIANGLES, t.n, gl.UNSIGNED_SHORT, 0); }
      // ink outline around hills and mountains: the far side of the ground pushed out and drawn dark behind the front
      gl.enable(gl.CULL_FACE); gl.frontFace(gl.CCW); gl.cullFace(TERR_CULL); gl.uniform1f(pr.u.uOut, 1);
      for (const [t, d] of vis) if (d < (mobile ? 7000 : 11000)) { bindMesh(t, 24); gl.drawElements(gl.TRIANGLES, t.n, gl.UNSIGNED_SHORT, 0); }
      gl.disable(gl.CULL_FACE); gl.uniform1f(pr.u.uOut, 0); }
    drawModels(o);
    if (o.ship && o.ship.visible && !drawShip3D(o.ship)) { qBegin(); shipSlices(o.ship); qFlush(shipTex[o.ship.id] && shipTex[o.ship.id].t, 0.5, 'alpha', true); }
    // water sits on top, below the land
    { const pr = P.water; gl.useProgram(pr.p); setCam(pr); setLight(pr); attribs(1);
      gl.uniform1f(pr.u.uTime, o.time); gl.uniform1f(pr.u.uHazeK, camS.hazeK); gl.uniform3fv(pr.u.uSun, SUN); gl.uniform3fv(pr.u.uHaze, HAZE); gl.uniform3f(pr.u.uCam, camS.x, camS.y, camS.z);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texDepth); gl.uniform1i(pr.u.uDepth, 1); gl.activeTexture(gl.TEXTURE0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      bindMesh(water, 12); gl.drawElements(gl.TRIANGLES, water.n, gl.UNSIGNED_SHORT, 0);
      gl.depthMask(true); gl.disable(gl.BLEND); }
    // rocket FX
    if (texFx && o.fx) {
      qBegin();
      for (const r of o.fx.ribbons || []) ribbon(r);
      for (const f of o.fx.flames || []) axial(f);
      for (const b of o.fx.bursts || []) sphere(b.x, b.y, b.z, b.r, FXR[b.rect], b.col || WHITE);
      qFlush(texFx, 0.02, 'alpha', false);
    }
    attribs(0);
    gl.disable(gl.DEPTH_TEST);
  }
  window.PPF_GFX = { blastAt, unblast, setScene, setShip3D, setFx, setBiome, ship3dInfo: (id) => ship3d[id] && { size: ship3d[id].size, cy: ship3d[id].cy }, hasShip3D: (id) => !!ship3d[id],
    init, setMapSection, setMask, buildTerrain, setAtlas, setShipImage, setClouds, frame, SUN, SHADOW_DIR, SHADOW_K, CURVE_R,
    get isGL2() { return isGL2; }, get mapSize() { return 2048; }, get instancing() { return !!inst; } };
})();
