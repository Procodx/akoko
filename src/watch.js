import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawLCD } from './lcd.js';
const { cos, sin, PI, abs, sign, pow, min, max } = Math;

/* ---------- geometry helpers ---------- */
// A "loft": stacks of superellipse rings. Each ring = [halfWidth, halfHeight, centreY, squareness, z]
function loft(rings, N = 144, crease = 0.6) {
  const pos = [], uv = [], idx = [];
  for (const [hw, hh, cy, n, z] of rings) for (let i = 0; i <= N; i++) {
    const a = i / N * PI * 2, e = 2 / n, x = hw * sign(cos(a)) * pow(abs(cos(a)), e), y = cy + hh * sign(sin(a)) * pow(abs(sin(a)), e);
    pos.push(x, y, z); uv.push(x / 5 + .5, y / 5 + .5);
  }
  const M = N + 1;
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < N; i++) { const a = r*M+i, b = a+1, c = a+M, d = c+1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return toCreasedNormals(g, crease);
}
// rounded disc/slab from a single outline
const slab = (hw, hh, cy, n, z0, z1, b = .04) => loft([[.001,.001,cy,n,z0],[hw-b,hh-b,cy,n,z0],[hw-b*.3,hh-b*.3,cy,n,z0+b*.3],[hw,hh,cy,n,z0+b],[hw,hh,cy,n,z1-b],[hw-b*.3,hh-b*.3,cy,n,z1-b*.3],[hw-b,hh-b,cy,n,z1],[.001,.001,cy,n,z1]]);
function rr(w, h, r) { const s = new THREE.Shape(), x = -w/2, y = -h/2; s.moveTo(x+r,y); s.lineTo(x+w-r,y); s.absarc(x+w-r,y+r,r,-PI/2,0); s.lineTo(x+w,y+h-r); s.absarc(x+w-r,y+h-r,r,0,PI/2); s.lineTo(x+r,y+h); s.absarc(x+r,y+h-r,r,PI/2,PI); s.lineTo(x,y+r); s.absarc(x+r,y+r,r,PI,PI*1.5); return s; }
function box(w, h, d, r = .04, b = .015) { const g = new THREE.ExtrudeGeometry(rr(w-2*b, h-2*b, max(.001, r-b)), { depth: d-2*b, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 10 }); g.translate(0,0,b); return toCreasedNormals(g, .6); }
const at = (g, x, y, z) => { g.translate(x, y, z); return g; };
const strip = (g) => { g = g.index ? g.toNonIndexed() : g; for (const k in g.attributes) if (!['position','normal','uv'].includes(k)) g.deleteAttribute(k); return g; };
const merge = (a) => mergeGeometries(a.map(strip));
function canvasTex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ---------- strap: modelled flat, then curled ---------- */
class Strap {
  constructor(len, bend) { this.len = len; this.bend = bend; this.items = []; this.k = -1; }
  add(geo, mat, parent) { const p = geo.attributes.position, n = geo.attributes.normal; this.items.push({ geo, p: p.array.slice(), n: n.array.slice() }); const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; parent.add(m); return m; }
  curl(k) {
    if (abs(k - this.k) < .0005) return; this.k = k;
    const M = 240, T = new Float32Array((M+1)*3); let y = 0, z = 0, a = 0; const ds = this.len / M;
    for (let i = 0; i <= M; i++) { T[i*3] = y; T[i*3+1] = z; T[i*3+2] = a; a += this.bend(i*ds) * k * ds; y += cos(a)*ds; z -= sin(a)*ds; }
    for (const { geo, p, n } of this.items) { const P = geo.attributes.position, N = geo.attributes.normal;
      for (let i = 0; i < p.length; i += 3) {
        let s = p[i+1], h = p[i+2], f = min(M-.001, max(0, s/ds)), j = f|0, u = f-j, ex = s < 0 ? s : 0;
        const Y = T[j*3]+(T[j*3+3]-T[j*3])*u + ex, Z = T[j*3+1]+(T[j*3+4]-T[j*3+1])*u, A = T[j*3+2]+(T[j*3+5]-T[j*3+2])*u, ca = cos(A), sa = sin(A);
        P.array[i] = p[i]; P.array[i+1] = Y + h*sa; P.array[i+2] = Z + h*ca;
        N.array[i] = n[i]; N.array[i+1] = n[i+1]*ca + n[i+2]*sa; N.array[i+2] = -n[i+1]*sa + n[i+2]*ca;
      } P.needsUpdate = N.needsUpdate = true; }
  }
}
function band(len, w, h, tip, x0 = 0, NS = 170, top = 44, lift = 0) {
  // cross-section: even points across the top and bottom, round shoulders between them
  const sec = [], A = 7; const pos = [], uv = [], idx = [];
  for (let j = 0; j <= top; j++) sec.push([1 - 2*j/top, 1, 0]); for (let j = 1; j < A; j++) sec.push([-1, 1, j/A*PI]);
  for (let j = 0; j <= 10; j++) sec.push([-1 + 2*j/10, -1, 0]); for (let j = 1; j < A; j++) sec.push([1, -1, j/A*PI]); sec.push([1, 1, 0]);
  const M = sec.length;
  for (let i = 0; i <= NS; i++) { const s = i/NS*len; let W = w(s); const d = (len - s) / tip; if (tip && d < 1) W *= Math.sqrt(max(0, 1 - (1-d)*(1-d)));
    for (const [u, v, r] of sec) { const H0 = h(s, 9), R = min(H0*.9, W*.5), fx = u*(W-R), H = h(s, x0+fx) ; let x = fx, z = v*H;
      if (r) { x += u*R*Math.pow(sin(r), .8); z = v*H0*cos(r); }
      pos.push(x0+x, s, z + lift); uv.push(x/2, s/2); } }
  for (let i = 0; i < NS; i++) for (let j = 0; j < M-1; j++) { const a = i*M+j, b = a+1, c = a+M, d = c+1; idx.push(a,c,b,b,c,d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function buildWatch() {
  /* ---------- materials ---------- */
  const grain = canvasTex(256, 256, (c, w, h) => { const d = c.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { const v = 110 + rnd()*90; d.data[i]=d.data[i+1]=d.data[i+2]=v; d.data[i+3]=255; } c.putImageData(d,0,0); }, false);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(5,5);
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const M = {
    case: phys({ color: '#33123b', roughness: .42, clearcoat: .35, clearcoatRoughness: .4, bumpMap: grain, bumpScale: .35 }),
    strap: phys({ color: '#fdb813', roughness: .5, sheen: .3, sheenRoughness: .6, bumpMap: grain, bumpScale: .25 }),
    stripe: phys({ color: '#17101a', roughness: .55 }),
    button: phys({ color: '#ff5a3c', roughness: .3, clearcoat: .6, clearcoatRoughness: .2 }),
    crown: phys({ color: '#fdb813', roughness: .35, clearcoat: .4 }),
    steel: phys({ color: '#dcdde2', metalness: 1, roughness: .2 }),
    satin: phys({ color: '#c9cad1', metalness: 1, roughness: .36 }),
    dark: phys({ color: '#1b141f', roughness: .6 }),
    gold: phys({ color: '#f1c15a', metalness: 1, roughness: .25 }),
    chip: phys({ color: '#1a171d', roughness: .45, clearcoat: .3 }),
    ceramic: phys({ color: '#cbb393', roughness: .6 }),
    holder: phys({ color: '#ff7f68', roughness: .5 }),
    rubber: phys({ color: '#ff5a3c', roughness: .55 }),
    glass: phys({ color: '#ffffff', roughness: .03, metalness: 0, transparent: true, opacity: .13, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.5, depthWrite: false }),
  };
  // clear in the middle, bright at the edges and wherever a lamp reflects
  M.glass.fog = false; M.glass.color.set('#b9c4e6'); M.glass.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `float fr = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2); float hot = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); diffuseColor.a = clamp((.06 + fr*.7 + smoothstep(.75, 2.2, hot)*.55) * opacity / .13, 0., 1.);
#include <opaque_fragment>`); };
  const parts = {}, P = (name) => (parts[name] = new THREE.Group());
  const mesh = (g, m, p, shadow = true) => { const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; p.add(o); return o; };

  /* ---------- board ---------- */
  const board = P('board');
  const drawTraces = (c, w, mono) => {
    c.fillStyle = mono ? '#000' : '#0d5b52'; c.fillRect(0,0,w,w); c.lineCap = c.lineJoin = 'round'; const u = w/5; seed = 41;
    const cu = mono ? '#fff' : '#2f8d78', au = mono ? '#fff' : '#efc56a';
    for (let i = 0; i < 74; i++) { let x = (.8+rnd()*3.4)*u, y = (.8+rnd()*3.4)*u; c.strokeStyle = cu; c.lineWidth = w*.0035; c.beginPath(); c.moveTo(x,y);
      for (let k = 0; k < 3; k++) { const l = (.12+rnd()*.5)*u, q = (rnd()*8|0)*PI/4; x += cos(q)*l; y += sin(q)*l; c.lineTo(x,y); } c.stroke();
      c.fillStyle = au; c.beginPath(); c.arc(x,y,w*.0065,0,7); c.fill(); c.fillStyle = mono ? '#000' : '#083f39'; c.beginPath(); c.arc(x,y,w*.0028,0,7); c.fill(); }
    c.fillStyle = au; for (let i = 0; i < 26; i++) { c.fillRect((1.2+i*.1)*u, .98*u, .06*u, .17*u); c.fillRect((1.2+i*.1)*u, 3.62*u, .06*u, .17*u); }
    if (!mono) { c.fillStyle = '#e9f3ea'; c.font = `700 ${w*.022}px sans-serif`; c.fillText('AKOKO GS-1 REV C', 1.05*u, 1.36*u); c.fillText('MADE FOR LAGOS', 2.9*u, 3.5*u); }
  };
  const pcbMat = phys({ map: canvasTex(2048,2048,(c,w)=>drawTraces(c,w,false)), metalnessMap: canvasTex(1024,1024,(c,w)=>drawTraces(c,w,true),false), metalness: 1, roughness: .38, clearcoat: .5, clearcoatRoughness: .25 });
  mesh(slab(1.72,1.62,0,4.2,-.05,.05,.02), pcbMat, board);
  const legs = [], chips = [];
  const chip = (x,y,w,h,n,vert) => { chips.push(at(box(w,h,.13,.03), x,y,.06)); for (let i=0;i<n;i++) for (const s of [-1,1]) { const q=(i-(n-1)/2)*(vert?h:w)*.86/n; legs.push(vert ? at(box(.09,.035,.035,.01,.006), x+s*(w/2+.03), y+q, .055) : at(box(.035,.09,.035,.01,.006), x+q, y+s*(h/2+.03), .055)); } };
  chip(-.1,.12,.92,.92,13,true); chip(-.1,.12,.92,.92,13,false); chip(1.02,.55,.42,.56,6,true); chip(-1.1,-.55,.5,.36,6,false);
  mesh(merge(chips), M.chip, board); mesh(merge(legs), M.steel, board);
  mesh(at(new THREE.CylinderGeometry(.05,.05,.004,24).rotateX(PI/2), -.44,.46,.195), M.satin, board, false);
  const can = new THREE.CapsuleGeometry(.12,.42,8,20); mesh(at(can, 1.05,-.35,.13), M.steel, board);
  const smd = [], caps = []; seed = 99; for (let i=0;i<34;i++) { const x=-1.35+rnd()*2.7, y=(rnd()<.5?-1:1)*(.78+rnd()*.42); smd.push(at(box(.09,.075,.06,.01,.008),x,y,.05)); caps.push(at(box(.13,.07,.05,.01,.008),x,y,.05)); }
  mesh(merge(smd), M.ceramic, board); mesh(merge(caps), M.steel, board);
  mesh(at(new THREE.TorusGeometry(.2,.075,14,40), -1.12,.38,.12), M.gold, board);

  /* ---------- battery ---------- */
  const bat = P('battery');
  const lathe = (pts, n=96) => toCreasedNormals(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(...p)), n).rotateX(PI/2), .5);
  const etched = (txt) => canvasTex(2048,2048,(c,w)=>{ c.fillStyle='#fff'; c.fillRect(0,0,w,w); c.fillStyle='#3a3440'; c.textAlign='center'; c.textBaseline='middle'; txt(c,w); }, false);
  const batTex = etched((c,w)=>{ c.font=`400 ${w*.15}px Danfo`; c.fillText('akoko',w/2,w*.4); c.font=`700 ${w*.075}px "Familjen Grotesk Variable"`; c.fillText('CR2025  3V',w/2,w*.56); c.font=`700 ${w*.12}px sans-serif`; c.fillText('+',w/2,w*.7); });
  mesh(lathe([[.001,-.13],[.86,-.13],[.93,-.11],[.95,-.06],[.95,.09],[.92,.12],[.85,.125]]), M.steel, bat);
  mesh(lathe([[.001,.16],[.76,.16],[.8,.14],[.81,.11]]), M.satin, bat); mesh(at(new THREE.TorusGeometry(.835,.028,10,80),0,0,.12), M.rubber, bat);
  const bf = mesh(new THREE.CircleGeometry(.84,64), phys({ color:'#dcdde2', metalness:1, roughness:.22, bumpMap:batTex, bumpScale:1 }), bat, false); bf.material.map = batTex; bf.rotation.y = PI; bf.position.z = -.1305; bf.scale.y = 1;

  /* ---------- display module ---------- */
  const lcd = P('display');
  mesh(loft([[1.72,1.02,0,5,-.06],[1.72,1.02,0,5,.1],[1.7,1,0,5,.12],[1.62,.86,0,6,.12],[1.62,.86,0,6,-.06],[1.72,1.02,0,5,-.06]]), M.holder, lcd);
  const lc = document.createElement('canvas'); lc.width = 1200; lc.height = 580; const lctx = lc.getContext('2d');
  const lt = new THREE.CanvasTexture(lc); lt.colorSpace = THREE.SRGBColorSpace; lt.anisotropy = 8;
  const lcdMat = new THREE.MeshBasicMaterial({ map: lt, toneMapped: false });
  mesh(slab(1.6,.84,0,7,-.02,.075,.02), M.chip, lcd);
  const face = mesh(new THREE.PlaneGeometry(2.9, 1.402), lcdMat, lcd, false); face.position.z = .082;
  const glassTop = mesh(slab(1.58,.82,0,7,.09,.125,.015), M.glass, lcd, false);
  const zeb = []; for (let i=0;i<44;i++) for (const s of [-1,1]) zeb.push(at(box(.04,.075,.13,.008,.005), -1.45+i*.0674, s*.93, -.17));
  mesh(merge(zeb), M.gold, lcd);

  /* ---------- case ---------- */
  const cs = P('case');
  const O = [2.16,2.52,0,3.5], o = (d,z,cy=0) => [O[0]-d,O[1]-d,cy,O[3],z];
  const I = (d,z) => [1.86+d,1.72+d,.42,3.9,z];
  mesh(loft([ [1.8,1.8,0,3.8,-.62], o(.34,-.62), o(.22,-.58), o(.1,-.46), o(.05,-.3), o(.05,-.14), o(.14,-.1), o(.14,.0), o(.05,.04), o(0,.1), o(0,.26), o(.04,.38), o(.12,.47), o(.22,.53), [2.0,2.3,.04,3.6,.56], I(.06,.55), I(.02,.53), I(0,.49), I(0,.2), [1.8,1.66,.36,4,.16], [1.8,1.8,0,3.8,-.02], [1.8,1.8,0,3.8,-.62] ], 200, .5), M.case, cs);
  // chin deck with two button wells, crown tunnel, side grips
  const wells = []; for (const s of [-1,1]) { const g = box(1.16,.5,.05,.25,.02); wells.push(at(g, s*.72,-1.84,.525)); } mesh(merge(wells), M.dark, cs);
  const grips = []; for (const s of [-1,1]) for (let i=0;i<5;i++) grips.push(at(box(.1,.07,.34,.035,.02), s*2.14, -.75-i*.17, -.02)); mesh(merge(grips), M.stripe, cs);
  mesh(at(new THREE.CylinderGeometry(.42,.46,.2,48).rotateZ(-PI/2), 2.12,.55,.02), M.case, cs);

  /* ---------- dial ---------- */
  const dial = P('dial');
  const dialShape = new THREE.Shape(); for (let i=0;i<=120;i++){const a=i/120*PI*2,e=2/3.9;const x=1.84*sign(cos(a))*pow(abs(cos(a)),e),y=1.7*sign(sin(a))*pow(abs(sin(a)),e);i?dialShape.lineTo(x,y):dialShape.moveTo(x,y);} dialShape.holes.push(rr(2.96,1.46,.16));
  const drawDial = (c,w,ink,acc,bg) => { const u=w/4; c.fillStyle=bg; c.fillRect(0,0,w,w); c.textAlign='center'; c.textBaseline='middle'; c.fillStyle=acc; c.font=`400 ${u*.42}px Danfo`; c.fillText('go-slow',w/2,u*.86); c.fillStyle=ink; c.font=`600 ${u*.125}px "Familjen Grotesk Variable"`; c.fillText('Lagos time, whatever that means',w/2,u*3.07); c.font=`400 ${u*.17}px Danfo`; c.fillText('akoko',w/2,u*3.33);
    c.strokeStyle=acc; c.lineWidth=u*.03; c.beginPath(); c.roundRect(w/2-1.55*u, w/2-.8*u, 3.1*u, 1.6*u, .22*u); c.stroke(); };
  const dc = document.createElement('canvas'); dc.width = dc.height = 1536; const dt = new THREE.CanvasTexture(dc); dt.colorSpace = THREE.SRGBColorSpace; dt.anisotropy = 8;
  const dg = new THREE.ExtrudeGeometry(dialShape, { depth:.04, bevelEnabled:false, curveSegments:8 }); { const p=dg.attributes.position,u=dg.attributes.uv; for(let i=0;i<p.count;i++) u.setXY(i,p.getX(i)/4+.5,p.getY(i)/4+.5); }
  const dialMat = phys({ map: dt, roughness: .5, clearcoat: .6, clearcoatRoughness: .15 }); mesh(dg, dialMat, dial);
  const paintDial = (bg, ink, acc) => { drawDial(dc.getContext('2d'), 1536, ink, acc, bg); dt.needsUpdate = true; };

  /* ---------- bezel, crystal ---------- */
  const bez = P('bezel');
  const B = (d,z)=>[1.85-d,1.71-d,0,3.9,z]; mesh(loft([B(0,-.12),B(0,.05),B(-.05,.07),B(-.05,.12),B(0,.155),B(.08,.16),B(.17,.09),B(.17,-.12),B(0,-.12)],200,.4), M.steel, bez);
  const cry = P('crystal');
  mesh(loft([[.001,.001,0,3.9,-.03],[1.66,1.52,0,3.9,-.03],[1.68,1.54,0,3.9,0],[1.68,1.54,0,3.9,.05],[1.62,1.48,0,3.9,.09],[1.1,1,0,3.4,.115],[.001,.001,0,2,.125]],160,.9), M.glass, cry, false);

  /* ---------- buttons + springs, crown ---------- */
  class Helix extends THREE.Curve { getPoint(t){ const a=t*PI*2*5; return new THREE.Vector3(cos(a)*.13, sin(a)*.13, -.02-t*.32); } }
  for (const [n,s] of [['buttonL',-1],['buttonR',1]]) { const g = P(n); mesh(at(box(1.04,.38,.2,.19,.05),0,0,-.02), M.button, g); mesh(new THREE.TubeGeometry(new Helix(),120,.018,8), M.steel, g); }
  const cr = P('crown'); { const prof=[]; const n=160; const pos=[]; const rings=[[.0,.001],[.0,.3],[.03,.37],[.06,.39],[.3,.39],[.34,.36],[.36,.3],[.36,.001]]; const idx=[];
    rings.forEach(([x,r],ri)=>{ for(let i=0;i<=n;i++){ const a=i/n*PI*2; const k = (ri>1&&ri<6)? 1+.045*Math.tanh(3*sin(a*26)):1; pos.push(x,cos(a)*r*k,sin(a)*r*k);} });
    for(let r=0;r<rings.length-1;r++)for(let i=0;i<n;i++){const a=r*(n+1)+i,b=a+1,c=a+n+1,d=c+1;idx.push(a,b,c,b,d,c);} const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));g.setIndex(idx); mesh(toCreasedNormals(g,.5),M.crown,cr);
    mesh(new THREE.CylinderGeometry(.1,.1,.7,24).rotateZ(PI/2).translate(-.3,0,0), M.steel, cr); mesh(at(new THREE.TorusGeometry(.105,.03,10,30).rotateY(PI/2),-.3,0,0), M.rubber, cr); mesh(new THREE.CylinderGeometry(.17,.17,.02,40).rotateZ(PI/2).translate(.365,0,0), M.button, cr); }

  /* ---------- gasket, back, screws ---------- */
  const gk = P('gasket'); { const p=[]; for(let i=0;i<140;i++){const a=i/140*PI*2,e=2/3.8;p.push(new THREE.Vector3(1.66*sign(cos(a))*pow(abs(cos(a)),e),1.66*sign(sin(a))*pow(abs(sin(a)),e),0));} mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p,true),280,.05,12,true), M.rubber, gk); }
  const back = P('back');
  const backTex = etched((c,w)=>{ const u=w/5; c.save(); c.translate(w,0); c.scale(-1,1); c.font=`400 ${u*.62}px Danfo`; c.fillText('no dey',w/2,w*.44); c.fillText('late',w/2,w*.56); c.font=`600 ${u*.13}px "Familjen Grotesk Variable"`; c.fillText('akoko go-slow',w/2,w*.31); c.fillText('10 bar   stainless steel',w/2,w*.67); c.lineWidth=u*.03; c.strokeStyle='#3a3440'; for(const r of [1.2,1.27]){c.beginPath();c.roundRect(w/2-r*u,w/2-r*u,2*r*u,2*r*u,.55*u);c.stroke();} c.restore(); });
  const backMat = phys({ color:'#d6d7dd', metalness:1, roughness:.3, map:backTex, bumpMap:backTex, bumpScale:1.2 });
  mesh(slab(1.84,1.84,0,3.8,-.09,.05,.035), backMat, back);
  const screw = () => { const g=new THREE.Group(); mesh(lathe([[.001,-.05],[.12,-.05],[.15,-.03],[.15,.03],[.07,.03],[.065,.05]],40), M.steel, g); const th=[]; for(let i=0;i<=6;i++){th.push([.075,.05+i*.045],[.052,.072+i*.045]);} th.push([.001,.38]); mesh(lathe(th,24),M.satin,g); mesh(at(box(.2,.035,.012,.01,.004),0,0,-.058),M.dark,g,false); mesh(at(box(.035,.2,.012,.01,.004),0,0,-.058),M.dark,g,false); return g; };
  for (let i=0;i<4;i++) parts['screw'+i] = screw();

  /* ---------- strap ---------- */
  const bendP = (s) => s < .35 ? .2 : s < 1.7 ? .72 : .40;
  const wS = (s) => 1.32 - .3*min(1, max(0, s/3)), ribs = (s, x=0) => .15 + (s>.5&&s<2.3 ? .05*min(1,max(0,(abs(x)-.5)/.12))*max(0,Math.tanh(3*sin((s-.5)/1.8*PI*2*5))) : 0) + .07*max(0,1-s/.7);
  const mk = (name, len, tip, holes) => { const g = P(name), inner = new THREE.Group(); g.add(inner); const S = new Strap(len, bendP);
    S.add(band(len, wS, ribs, tip), M.strap, inner);
    for (const x of [-.27,.27]) S.add(band(len-(tip?.75:0), ()=>.1, (s)=>.012+ribs(s)-.0, 0, x, 170, 12, .004), M.stripe, inner);
    if (holes) for (let i=0;i<7;i++) { S.add(at(box(.34,.17,.03,.08,.008),0,3.5+i*.44,.15), M.satin, inner); S.add(at(box(.25,.1,.03,.05,.004),0,3.5+i*.44,.156), M.chip, inner); }
    else { const s = new THREE.Shape(rr(2.62,1.0,.3).getPoints(20)); s.holes.push(rr(2.2,.62,.16)); const bk = new THREE.ExtrudeGeometry(s,{depth:.13,bevelSize:.035,bevelThickness:.035,bevelSegments:4,curveSegments:12}); S.add(at(toCreasedNormals(bk,.5),0,len+.1,-.02), M.steel, inner); S.add(at(box(.14,.95,.09,.05,.02),0,len+.15,.12), M.steel, inner); S.add(at(box(2.3,.3,.5,.12,.04),0,len-1,-.25), M.strap, inner); }
    g.userData.strap = S; return inner; };
  mk('strapT', 5.0, 0, false); mk('strapB', 7.2, .95, true).scale.y = -1;

  /* where every part sits once assembled */
  const dock = { board:[0,.0,-.16], battery:[0,0,-.36], display:[0,.42,.06], case:[0,0,0], dial:[0,.42,.2], bezel:[0,.42,.46], crystal:[0,.42,.46], buttonL:[-.72,-1.84,.6], buttonR:[.72,-1.84,.6], crown:[2.2,.55,.02], gasket:[0,0,-.56], back:[0,0,-.66], strapT:[0,2.2,-.12], strapB:[0,-2.2,-.12] };
  [[-1,1],[1,1],[-1,-1],[1,-1]].forEach(([x,y],i)=>dock['screw'+i]=[x*1.42,y*1.42,-.74]);
  const setCurl = (k) => { parts.strapT.userData.strap.curl(k); parts.strapB.userData.strap.curl(k); }; setCurl(1);
  const lcdDraw = (st, col) => { drawLCD(lctx, 1200, 580, st, col); lt.needsUpdate = true; };
  return { parts, dock, M, setCurl, lcdDraw, paintDial, lcdMat };
}
