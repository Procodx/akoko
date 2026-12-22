import * as THREE from 'three';
import Lenis from 'lenis';
import { buildWatch } from './watch.js';
import { drawLCD } from './lcd.js';
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const { PI, min, max, sin, cos, abs, exp, tan } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), lerp = (a, b, t) => a + (b - a) * t, inv = (a, b, x) => clamp((x - a) / (b - a)), smooth = (t) => t * t * (3 - 2 * t);
const outCubic = (t) => 1 - (1 - t) ** 3, inOut = (t) => t < .5 ? 4*t*t*t : 1 - (-2*t+2) ** 3 / 2;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, still = location.hash === '#still';

/* ---------- the assembly story: one entry per step ---------- */
const STEPS = [
  { h: 'One small brain.', p: 'A sliver of quartz on this board shivers 32,768 times a second. Count the shivers and you have time.', parts: ['board'], rig: [-.6, -.55, .1] },
  { h: 'No charger.', p: 'One coin cell, about seven years. When the light goes, your watch will not notice.', parts: ['battery'], rig: [-.35, -2.25, .05] },
  { h: 'A face for noon.', p: 'Phone screens fight the sun. This one uses it: the brighter the day, the sharper the numbers.', parts: ['display'], rig: [-.6, -.6, .1] },
  { h: 'Then, armour.', p: 'One moulded shell with thick corners, because corners are what meet the door frame.', parts: ['case'], rig: [-.75, .5, -.1] },
  { h: 'Say its name.', p: 'The lettering is borrowed from the side of the bus. Nobody in Lagos has ever failed to read a danfo.', parts: ['dial'], rig: [-.5, -.45, .06] },
  { h: 'Glass, sunk low.', p: 'The crystal sits just under its steel ring, so the ring takes the scratch.', parts: ['crystal', 'bezel'], rig: [-.7, .55, -.06] },
  { h: 'Two buttons, one wheel.', p: 'Left starts. Right stops. The wheel sets the hour, and it has teeth so wet fingers can turn it.', parts: ['buttonL', 'buttonR', 'crown'], rig: [-.45, -.7, .1] },
  { h: 'Now seal it.', p: 'Rubber ring, steel plate, four screws. The back says what you will be telling people.', parts: ['gasket', 'back', 'screw0', 'screw1', 'screw2', 'screw3'], rig: [-.12, PI - .42, .06] },
  { h: 'Wear the road.', p: 'Danfo yellow with two black stripes. You have seen it overtake you on the left.', parts: ['strapT', 'strapB'], rig: [-.32, 2*PI - .5, .08] },
];
const TOTAL = 18, E0 = .012, E1 = .125, S0 = .14, S1 = .885, DS = (S1 - S0) / STEPS.length;
$('#caps').innerHTML = `<div class="cap" data-i="-1"><h2>Eighteen parts.</h2><p>Every one of them does a job. Keep scrolling and they will find each other again.</p></div>` +
  STEPS.map((s, i) => `<div class="cap" data-i="${i}"><h2>${s.h}</h2><p>${s.p}</p></div>`).join('') +
  `<div class="cap" data-i="9"><h2>And it wakes up.</h2><p>Right on time. Yours, in fact: check the display.</p></div><div class="count" id="count"><span class="pips">${'<i></i>'.repeat(TOTAL)}</span><span id="ctxt"></span></div>`;

const COL = {
  danfo: { strap:'#fdb813', stripe:'#17101a', case:'#33123b', btn:'#ff5a3c', crown:'#fdb813', dial:['#241029','#f3ecf7','#fdb813'], bg:'#93a4f4', ink:'#17101a', note:'Yellow, two black stripes. Always first to leave the park.' },
  brt:   { strap:'#1f3fcf', stripe:'#ffffff', case:'#ece8ee', btn:'#ff5a3c', crown:'#ff5a3c', dial:['#f1edf3','#17101a','#1f3fcf'], bg:'#ff9a7d', ink:'#ffffff', note:'Its own lane. No comment on who else is in it.' },
  keke:  { strap:'#12774a', stripe:'#fdb813', case:'#fdb813', btn:'#ffffff', crown:'#12774a', dial:['#0c4a30','#ffffff','#fdb813'], bg:'#f6bfd3', ink:'#ffffff', note:'Three wheels. Fits where nothing else fits.' },
  ferry: { strap:'#f4f0ea', stripe:'#ff5a3c', case:'#0b6b63', btn:'#fdb813', crown:'#ff5a3c', dial:['#063f3b','#ffffff','#ff8a6e'], bg:'#fdc23c', ink:'#17101a', note:'The quiet way across, while the bridge thinks about it.' },
};
let pick = 'danfo';

/* ---------- renderer ---------- */
let R;
try { R = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: still }); } catch (e) { document.documentElement.classList.add('nogl'); }
const boot = () => { if (R) start(); };
Promise.all([document.fonts.load('40px Danfo', 'akoko'), document.fonts.load('700 40px "Familjen Grotesk Variable"', 'MON')]).then(boot, boot);

function start() {
  let dpr = min(devicePixelRatio || 1, 2);
  R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.0;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.setClearColor(0, 0);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .1, 80);
  scene.fog = new THREE.Fog('#2a1030', 19, 36);
  // studio: soft panels only, no picture
  { const s = new THREE.Scene(), pan = (w, h, x, y, z, v, tint = '#fff') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(v), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    s.background = new THREE.Color('#7d7784'); pan(9, 5, 0, 9, 3, 7); pan(2.2, 10, -9, 1, 4, 9); pan(1.2, 10, 9, 2, 1, 8, '#ffe9d2'); pan(7, 2, 3, -8, 5, 2, '#d6dcff'); pan(3, 3, 5, 5, 10, 5); pan(12, 3, 0, 3, -10, 3); pan(10, 7, -2, -4, 12, .12, '#8a7f95');
    const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(s, .025).texture; scene.environmentIntensity = .85; }
  const key = new THREE.DirectionalLight('#fff4e6', 2.3); key.position.set(-5, 9, 11); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left:-7, right:7, top:7, bottom:-7, near:1, far:34 }); key.shadow.bias = -.0006; key.shadow.normalBias = .025; key.shadow.radius = 4; scene.add(key);

  const W = buildWatch(), names = Object.keys(W.parts);
  for (const n of names) scene.add(W.parts[n]);

  /* ---------- how each part travels ---------- */
  const v3 = (a) => new THREE.Vector3(...a), qe = (a) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...a, 'YXZ'));
  const AX = { strapT:[0,1.6,0], strapB:[0,-1.6,0], screw0:[0,0,-5.4], screw1:[0,0,-5.4], screw2:[0,0,-5.4], screw3:[0,0,-5.4], back:[0,0,-4.4], gasket:[0,0,-3.5], battery:[0,0,-2.5], board:[0,0,-1.2], case:[0,0,.1], display:[0,0,1.5], dial:[0,0,2.4], crystal:[0,0,3.3], bezel:[0,0,4.2], buttonL:[0,0,5.2], buttonR:[0,0,5.2], crown:[1.6,0,0] };
  const IN = { battery:[0,0,-2.6], board:[0,0,2.4], crown:[2.4,0,0], gasket:[0,0,-2], back:[0,0,-2.4], strapT:[0,2.6,0], strapB:[0,-2.6,0] };
  // scattered positions: [x, y, z] as a share of the view, so it works at any screen shape
  const SC = { board:[.62,.5,-3], battery:[-.55,.62,-2], display:[.2,.78,-5], case:[.86,-.35,-4], dial:[-.16,.42,-7], crystal:[.42,-.7,-1], bezel:[-.8,.18,-5], buttonL:[.1,-.82,0], buttonR:[.72,.86,-1], crown:[-.3,.86,1], gasket:[.94,.2,-7], back:[-.45,.5,-9], strapT:[.35,.1,-10], strapB:[-.62,-.1,-11], screw0:[.52,.18,2], screw1:[-.42,.3,3], screw2:[.9,-.75,2], screw3:[.02,.2,0] };
  // hero moment for each part: [x, y, z, rx, ry, rz]
  const PR = { board:[.9,.35,5,-.35,.45,.12], battery:[.9,.3,6,.15,PI-.5,.1], display:[.9,.3,5.5,-.3,-.35,.08], case:[1,.3,3.5,-.5,.6,.1], dial:[.9,.35,5,-.2,-.4,.08], crystal:[.15,.75,5,-.65,-.4,.1], bezel:[1.9,-.3,4,-.7,.45,.2], buttonL:[-.35,.9,9,-.6,.5,.2], buttonR:[1.0,1.05,9,-.6,-.5,-.1], crown:[.6,-.45,9,.1,-.5,.2], gasket:[.3,.7,4,-.7,.5,.2], back:[1.5,.2,5,.12,PI-.35,.06], screw0:[-.9,1.5,9,.6,PI-.6,0], screw1:[-.5,.5,9,.5,PI+.7,0], screw2:[-.1,1.2,9.6,.9,PI-.3,0], screw3:[-1.1,-.2,9,.2,PI+.5,0], strapT:[-.1,-1.2,2.5,-.5,.35,-.55], strapB:[2.7,2.2,2.5,-.5,.35,-.35] };
  const info = {}; STEPS.forEach((s, i) => s.parts.forEach((n, j) => info[n] = { step: i, lag: j * (s.parts.length > 3 ? .042 : .06), dock: v3(W.dock[n]), ax: v3(AX[n]), into: v3(IN[n] || [0,0,2.6]), pq: qe(PR[n].slice(3)), sq: qe([(i*1.7+j)%3, (i*2.3+j*1.1)%6, (i*.9+j)%2]) }));

  /* ---------- layout ---------- */
  const lenis = calm || still ? null : new Lenis({ lerp: .085, wheelMultiplier: .9 });
  const sec = {}; let vw, vh, asp, tall, VH0, keys, diveW, bigC, bigW;
  const HALF = tan(14 * PI / 180);
  function layout() {
    vw = document.documentElement.clientWidth; vh = innerHeight; asp = vw / vh; tall = asp < .85;
    cam.aspect = vw / $('#gl').clientHeight; cam.updateProjectionMatrix(); R.setPixelRatio(dpr); R.setSize(vw, $('#gl').clientHeight, false);
    VH0 = 18 * HALF; // half-height of the view at the watch
    for (const id of ['hero','build','screen','rain','colours','specs','end']) { const e = $('#' + id), t = e.offsetTop, h = e.offsetHeight; sec[id] = { t, h, a: t, b: t + max(1, h - vh) }; }
    const at = (id, p) => lerp(sec[id].a, sec[id].b, p), f = tall ? clamp(asp * 1.35, .5, .9) : clamp(asp / 1.5, .72, 1);
    const S = (i) => S0 + DS * i, rx = tall ? 0 : 2.5 * clamp(asp / 1.7, .5, 1.15), ry = tall ? 1.35 : .1;
    const K = []; const k = (id, p, pos, rot, sc) => K.push({ y: at(id, p), pos, rot, sc });
    k('hero', 0, tall ? [0,.75,0] : [-.95*min(1,asp/1.67),.1,0], [-.3,.48,.16], (tall ? .9 : 1.02) * (tall ? f*1.15 : f));
    k('hero', 1, tall ? [0,.4,0] : [0,.1,0], [-.12,-.38,-.05], (tall ? 1.05 : 1.2) * (tall ? f*1.15 : f));
    if (tall) { k('build', E1*.55, [0,1,-3], [-1.15,-.1,.35], .62); k('build', E1, [0,1.2,-3], [-1.05,-.5,.3], .6); }
    else { k('build', E1*.55, [.2,.5,-2], [-.32,-1.12,.05], .8*f); k('build', E1, [1.4,.3,-3], [-.45,-.85,.08], .8*f); }
    STEPS.forEach((s, i) => { k('build', S(i) + DS*.3, [rx*1.02, ry, tall ? -5 : -4.5], s.rig, tall ? .72 : .95*f); k('build', S(i) + DS*.62, [rx*.92, ry, tall ? -1 : -.5], s.rig, tall ? .66 : .98*f); k('build', S(i) + DS*.95, [rx*.92, ry, tall ? -1 : -.5], [s.rig[0]+.06, s.rig[1]+.16, s.rig[2]], tall ? .66 : .98*f); });
    k('build', .94, [rx*.8, ry, 0], [-.16, 2*PI-.34, .04], tall ? .7 : 1.05*f); k('build', 1, [rx*.6, ry*.6, 1], [-.06, 2*PI-.1, 0], tall ? .74 : 1.1*f);
    const d = min(1.4 / (2*HALF), 2.9 / (2*HALF*asp)) * .82; diveW = 2.9 / (2*HALF*d) * vh; // how wide the 3D display is on screen, in px, at the end of the zoom
    k('screen', .1, [0, -.42*1.6, 4], [0, 2*PI, 0], 1.6); k('screen', .27, [0, -.42, 18 - d - .142], [0, 2*PI, 0], 1); k('screen', .5, [0, -.42, 18 - d - .142], [0, 2*PI, 0], 1);
    k('screen', .8, [0, 5, -3], [-.6, 2*PI, .4], .8*f);
    k('rain', 0, tall ? [0,.2,-2] : [1.8,.2,-1], [-.5, 2*PI+.7, -.5], .95*f, 1); k('rain', .5, tall ? [0,0,0] : [.2,-.1,1], [.35, 3*PI+.5, .35], 1.05*f); k('rain', 1, tall ? [0,.3,0] : [-2.1,.1,0], [-.35, 4*PI+.5, -.3], 1.0*f);
    k('colours', 0, tall ? [0,1.55,0] : [3.1*min(1,asp/1.6),0,0], [-.25, 4*PI-.62, .1], (tall ? .74 : 1.22)*f*(tall?1.1:1)); k('colours', 1, tall ? [0,1.55,0] : [3.1*min(1,asp/1.6),0,0], [-.25, 4*PI-.3, .1], (tall ? .74 : 1.22)*f*(tall?1.1:1));
    k('specs', .0, tall ? [0,1.1,0] : [3.7*min(1,asp/1.6),.1,0], [-.1, 4*PI-1.25, .12], .98*f); k('specs', 1, tall ? [0,7,0] : [3.7*min(1,asp/1.6),.1,0], [-.1, 4*PI-1.75, .12], .98*f);
    const ez = tall ? .68 : 1.2*f; k('end', 0, [0, tall ? 1.55 : .1, 0], [-.35, 4*PI-.35, 0], ez*.8); k('end', 1, [0, tall ? 1.55 : .1, 0], [0, 4*PI, 0], ez);
    keys = K.sort((a, b) => a.y - b.y);
    const px = vh / (2*VH0) * ez; const st = $('#end').style; st.setProperty('--sw', (.2*px).toFixed(1)+'px'); st.setProperty('--sx', (.27*px).toFixed(1)+'px');
    sizeBig();
  }
  const rig = new THREE.Object3D(), e = new THREE.Euler(0,0,0,'YXZ');
  function rigAt(y) { let i = 0; while (i < keys.length - 2 && y > keys[i+1].y) i++; const a = keys[i], b = keys[i+1], t = smooth(inv(a.y, b.y, y)); const m = (q, r) => q.map((v, j) => lerp(v, r[j], t)); const p = m(a.pos, b.pos), r = m(a.rot, b.rot); rig.position.set(...p); e.set(...r); rig.quaternion.setFromEuler(e); rig.scale.setScalar(lerp(a.sc, b.sc, t)); }

  /* ---------- rain ---------- */
  const N = 400, drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshPhysicalMaterial({ color:'#d9fffa', roughness:.04, transparent:true, opacity:.34, clearcoat:1, envMapIntensity:1.5, fog:false }), N);
  drops.frustumCulled = false; const D = [...Array(N)].map(() => ({ x: (Math.random()*2-1), y: Math.random(), z: -9 + Math.random()*20, s: .016 + Math.random()**4*.06, v: .8 + Math.random()*.7 })); const planes = [new THREE.Plane(), new THREE.Plane()]; drops.material.clippingPlanes = planes; R.localClippingEnabled = true; scene.add(drops);

  /* ---------- clock, timer, sound ---------- */
  const T = { mode: 'time', run: false, t0: 0, acc: 0 }, ms = () => T.acc + (T.run ? performance.now() - T.t0 : 0);
  let light = false, power = 1, flash = false, lastDraw = 0, lcdKey = '';
  const LC = () => ({ on: '#17101a', off: light ? 'rgba(23,16,26,.06)' : 'rgba(23,16,26,.075)', bg: light ? '#7fe9d6' : '#b4bfa2' });
  const big = $('#big'), bctx = big.getContext('2d');
  function sizeBig() { const w = big.offsetWidth; big.width = max(2, w * dpr); bigW = w; bigC = big.offsetTop + big.offsetHeight/2; big.height = max(2, w * 580/1200 * dpr); }
  const say = $('#say'), go = $('#go');
  const words = (m) => { const s = Math.round(m/1000), a = s/60|0, b = s%60; return (a ? `${a} minute${a>1?'s':''} ` : '') + `${b} second${b===1?'':'s'}`; };
  go.onclick = () => { click(); if (T.run) { T.acc = ms(); T.run = false; go.textContent = 'Start again'; say.textContent = `${words(T.acc)}. The road says thank you for your patience.`; } else { T.acc = 0; T.t0 = performance.now(); T.run = true; T.mode = 'timer'; go.textContent = 'Stop timer'; say.textContent = 'Counting. Nobody is moving, but at least somebody is keeping records.'; } };
  $('#rst').onclick = () => { click(); T.mode = 'time'; T.run = false; T.acc = 0; go.textContent = 'Start timer'; say.textContent = 'Press start when the road stops moving. Press again when it lets you go.'; };
  $('#lite').onclick = (ev) => { click(); light = !light; ev.currentTarget.textContent = light ? 'Light off' : 'Light on'; ev.currentTarget.setAttribute('aria-pressed', light); $('#lcdp').style.setProperty('--lcdbg', LC().bg); };
  let ac = null, sound = false;
  $('#snd').onclick = (ev) => { sound = !sound; ev.currentTarget.textContent = sound ? 'Sound on' : 'Sound off'; ev.currentTarget.setAttribute('aria-pressed', sound); if (sound) { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); click(); } };
  function click(f = 1) { if (!sound || !ac) return; const t = ac.currentTime, L = ac.sampleRate*.05|0, b = ac.createBuffer(1, L, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < L; i++) d[i] = (Math.random()*2-1) * exp(-i/(L*.09)); const s = ac.createBufferSource(); s.buffer = b; const q = ac.createBiquadFilter(); q.type = 'bandpass'; q.frequency.value = 2300*f; q.Q.value = 1.6; const g = ac.createGain(); g.gain.value = .9; s.connect(q).connect(g).connect(ac.destination); s.start(); const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(170*f, t); o.frequency.exponentialRampToValueAtTime(60, t+.07); og.gain.setValueAtTime(.35, t); og.gain.exponentialRampToValueAtTime(.001, t+.09); o.connect(og).connect(ac.destination); o.start(t); o.stop(t+.1); }

  /* ---------- colour picker ---------- */
  const tgt = {}, setPick = (c, now) => { pick = c; const o = COL[c]; for (const [m, k] of [['strap','strap'],['stripe','stripe'],['case','case'],['button','btn'],['crown','crown']]) { tgt[m] = new THREE.Color(o[k]); if (now) W.M[m].color.copy(tgt[m]); } W.paintDial(...o.dial); const r = document.documentElement.style; r.setProperty('--pick', o.bg); r.setProperty('--strap', o.strap); r.setProperty('--stripe', o.stripe); r.setProperty('--endink', o.ink); $('#note').textContent = o.note; $$('.pickname').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === c)); };
  $$('.pickname').forEach(b => b.onclick = () => { click(1.3); setPick(b.dataset.c); spin = calm ? 0 : 1; });
  let spin = 0; setPick('danfo', true);

  $$('a[href^="#"]').forEach(a => a.onclick = (ev) => { ev.preventDefault(); const id = a.getAttribute('href').slice(1), y = id === 'build' ? lerp(sec.build.a, sec.build.b, E1*.62) : sec[id].t; lenis ? lenis.scrollTo(y, { duration: 2.2 }) : scrollTo(0, y); });

  /* ---------- frame ---------- */
  const mouse = { x:0, y:0, sx:0, sy:0 }; addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse') { mouse.x = ev.clientX/innerWidth*2-1; mouse.y = ev.clientY/innerHeight*2-1; } });
  const caps = $$('.cap').map(el => ({ el, h: el.children[0], p: el.children[1], i: +el.dataset.i })), rc = $$('.rcap'), pips = $$('.pips i'), w1 = $('#w1'), w2 = $('#w2'), lp = $('#lcdp'), nav = $('nav');
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), qA = new THREE.Quaternion(), qS = new THREE.Quaternion(), mat = new THREE.Matrix4(), one = new THREE.Vector3(1,1,1), UP = v3([0,1,0]), ZZ = v3([0,0,1]);
  let landed = -1, kick = 0, kv = 0, tPrev = 0, slow = 0, frames = 0;
  const toWorld = (local, out) => out.copy(local).multiply(rig.scale).applyQuaternion(rig.quaternion).add(rig.position);

  function show(el, o) { el.style.opacity = o.toFixed(3); el.style.visibility = o > .01 ? 'visible' : 'hidden'; }
  function frame(now) {
    const dt = min(.05, (now - tPrev) / 1000 || .016), t = now / 1000; tPrev = now;
    const y = still ? scrollY : (lenis ? lenis.scroll : scrollY), P = (id) => (y - sec[id].a) / (sec[id].b - sec[id].a);
    const b = P('build'), sp = P('screen'), rp = P('rain'), cp = P('colours');
    mouse.sx += (mouse.x - mouse.sx) * min(1, dt*4); mouse.sy += (mouse.y - mouse.sy) * min(1, dt*4);
    rigAt(y);
    kv += (-kick*260 - kv*15) * dt; kick += kv * dt; if (spin > .001) spin *= exp(-dt*3.2);
    rig.position.y += -kick*.5 + (calm ? 0 : sin(t*.9)*.05*(sp > .02 && sp < .6 ? 0 : 1)); if (spin > .001) rig.quaternion.multiply(qA.setFromAxisAngle(UP, spin*-2*PI*spin));
    const dive = inv(-.2, .1, sp) * (1 - inv(.5,.6,sp)), pm = 1 - dive;
    cam.position.set(mouse.sx*.9*pm, -mouse.sy*.55*pm, 18); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    scene.fog.near = b > 0 && b < 1 ? 19 : 60; scene.fog.far = b > 0 && b < 1 ? 36 : 90;

    /* parts */
    const ex = inv(E0, E1, b), inBuild = b > 0 && b < S1 + .01; let n = 0;
    for (const name of names) {
      const o = W.parts[name], I = info[name], q = clamp((b - S0 - DS*I.step) / DS - I.lag, 0, 1.2);
      toWorld(I.dock, vA); qA.copy(rig.quaternion); let sc = rig.scale.x;
      if (name.startsWith('screw')) qA.multiply(qS.setFromAxisAngle(ZZ, inBuild ? (1 - inv(.55, .86, q)) * 14 : 0));
      if (inBuild && q < .86) {
        const s = SC[name], depth = (18 - s[2]) * HALF, idle = calm ? 0 : t;
        vC.set(s[0]*depth*asp, (tall ? s[1]*.55 + .32 : s[1])*depth + (b - S0)*(s[2] + 11)*1.1 - .4, s[2]); vC.y += sin(idle*.5 + s[0]*9)*.14; const sq = qB.copy(I.sq).premultiply(qS.setFromAxisAngle(UP, idle*.12 + b*7));
        if (ex < 1) { // pull apart along the axis, then drift away
          const u = inOut(inv(.0, .5, ex)), w = inOut(inv(.62, 1, ex)); toWorld(vB.copy(I.ax).multiplyScalar(u).add(I.dock), vA); vA.lerp(vC, w); qA.slerp(sq, w);
        } else { // scattered, then shown close up, then docked
          const pr = PR[name], a = inOut(inv(0, .3, q)), d = inv(.46, .7, q), g = inv(.66, .85, q), qp = qC.copy(I.pq).premultiply(qS.setFromAxisAngle(UP, (q - .3)*.9));
          const k = tall ? .62 : 1, px = tall ? (pr[0]-.9)*.7 : pr[0]*clamp(asp/1.7,.6,1.1) + .5; vD.set(px, pr[1] + (tall ? 1.1 : 0), tall ? pr[2]*.25 : pr[2]*.8);
          toWorld(vB.copy(I.into).multiplyScalar(1 - g*g*g).add(I.dock), vA); const du = inOut(d);
          vC.lerp(vD, a); vC.lerp(vA, du); vA.copy(vC); sq.slerp(qp, a); qA.copy(sq.slerp(qA, du)); sc = lerp(lerp(1, k*(name.startsWith('screw')||name==='crown'||name.startsWith('button') ? 1 : .92), a), sc, du);
        }
      }
      if (q >= .85 || b >= S1) n++;
      o.position.copy(vA); o.quaternion.copy(qA); o.scale.setScalar(sc);
    }
    if (b < E1*.2) n = 0;
    const L8 = (b - S0 - DS*8) / DS; W.setCurl(!inBuild ? 1 : ex < 1 ? lerp(1, .22, inOut(inv(.05,.6,ex))) : lerp(.22, 1, inOut(inv(.7, 1.02, L8))));
    if (n !== landed) { if (n > landed && landed >= 0 && b > S0 && b < 1) { kv += 1.9; click(.8 + (n%5)*.12); } landed = n; pips.forEach((p, i) => p.classList.toggle('on', i < n)); $('#ctxt').textContent = n === TOTAL ? 'All 18 in place' : `${n} of 18 in place`; }

    /* captions, drifting at their own speeds */
    for (const c of caps) { const q = c.i < 0 ? inv(E1*.2, S0 + DS*.1, b) : c.i === 9 ? inv(S1 + .005, 1.0, b) : (b - S0 - DS*c.i) / DS; const inn = inv(.04, .2, q), out = c.i === 9 ? 0 : inv(.86, .99, q); show(c.el, b > 0 && q > 0 ? inn * (1 - out) : 0); c.h.style.transform = `translateY(${((.5 - q)*(tall ? 60 : 118)).toFixed(1)}px)`; c.p.style.transform = `translateY(${((.5 - q)*(tall ? 36 : 64)).toFixed(1)}px)`; c.h.style.setProperty('--e', (100 * (1 - outCubic(inv(.05,.5,q)))).toFixed(0)); }
    $('#count').style.opacity = inv(E1*.6, S0, b);

    /* display */
    const wake = inv(S1 + .02, .965, b); power = b <= E0 || b >= 1 ? 1 : wake > .1 ? 1 : 0; flash = b < 1 && wake > .1 && wake < .55;
    const cur = new Date(), key2 = [T.mode, T.mode === 'timer' ? (ms()/40|0) : cur.getSeconds(), power, flash, light].join(); if (key2 !== lcdKey) { lcdKey = key2; const st = { mode: T.mode, ms: ms(), now: cur, power, all: flash }; W.lcdDraw(st, LC()); if (sp > .1 && sp < 1.2) drawLCD(bctx, big.width, big.height, st, { ...LC(), bg: null, paper: LC().bg }); }
    W.M.glass.opacity = lerp(.13, .0, inv(.0, .22, sp) * (sp < .6 ? 1 : 0));
    const lo = sp >= .272 ? 1 : 0; show(lp, lo * .998); /* a hair under 1: a fully opaque layer makes Chrome cull the wrong half of the 3D canvas */ const zt = inOut(inv(.275, .46, sp)), zoom = lerp(diveW/bigW, 1, zt); big.style.transform = `translateY(${((vh/2 - bigC)*(1 - zt)).toFixed(1)}px) scale(${zoom.toFixed(4)})`; lp.lastElementChild.style.opacity = inv(.42, .5, sp); lp.style.pointerEvents = lo > .5 ? 'auto' : 'none';

    /* hero + rain words */
    const hp = P('hero'); w1.style.setProperty('--e', (clamp(hp)*100).toFixed(0)); w1.style.setProperty('--sl', `${(hp*vh*.16).toFixed(1)}px`);
    w2.style.transform = `translate(-50%,calc(-50% + ${((.5 - rp)*vh*.35).toFixed(1)}px))`; w2.style.setProperty('--e', (clamp(rp)*100).toFixed(0));
    rc[0].style.opacity = inv(-.15, .05, rp) * (1 - inv(.4, .5, rp)); rc[1].style.opacity = inv(.55, .68, rp); rc[0].style.transform = `translateY(${(-rp*120).toFixed(1)}px)`; rc[1].style.transform = `translateY(${((.8 - rp)*110).toFixed(1)}px)`;

    /* rain, clipped to its own section */
    const top = sec.rain.t - y, bot = top + sec.rain.h; drops.visible = top < vh && bot > 0;
    if (drops.visible) { const H = $('#gl').clientHeight, pl = (py, s, pl) => { const ny = (1 - py/H*2)*HALF, d = vA.set(0, ny, -1).applyQuaternion(cam.quaternion), r = vB.set(1,0,0).applyQuaternion(cam.quaternion); vC.crossVectors(r, d).normalize().multiplyScalar(s); pl.setFromNormalAndCoplanarPoint(vC, cam.position); }; pl(top, -1, planes[0]); pl(bot, 1, planes[1]);
      const drop = (calm ? 0 : t*.55) + rp*2.2; D.forEach((d, i) => { const h = (18 - d.z)*HALF*1.15, f = ((d.y - drop*d.v) % 1 + 1) % 1; const ds = d.s*(tall ? .62 : 1); mat.makeScale(ds, ds*(2.4 + d.v*2), ds); mat.setPosition(d.x*h*asp, (f*2 - 1)*h, d.z); drops.setMatrixAt(i, mat); }); drops.instanceMatrix.needsUpdate = true; }

    for (const m in tgt) W.M[m].color.lerp(tgt[m], min(1, dt*7));
    const mid = y + 40, on = Object.entries(sec).find(([, s]) => mid >= s.t && mid < s.t + s.h)?.[0]; nav.style.setProperty('--navc', on === 'build' || on === 'specs' || (on === 'screen' && lo < .5) ? '#f3ecf7' : on === 'rain' ? '#fff' : on === 'end' ? COL[pick].ink : '#17101a');
    if (lo < 1 || sp > .9) R.render(scene, cam);
    // drop resolution on slow machines instead of dropping frames
    if (!still && ++frames > 40) { slow = slow*.95 + dt*.05; if (frames > 160 && slow > .03 && dpr > 1) { dpr = max(1, dpr - .35); frames = 0; R.setPixelRatio(dpr); R.setSize(vw, $('#gl').clientHeight, false); if (dpr < 1.4) key.shadow.radius = 2; } }
  }
  const vD = new THREE.Vector3(), qB = new THREE.Quaternion(), qC = new THREE.Quaternion();
  layout(); let rw = innerWidth, rh = innerHeight; addEventListener('resize', () => { if (innerWidth === rw && abs(innerHeight - rh) < 130 && tall) return; rw = innerWidth; rh = innerHeight; layout(); lcdKey = ''; });
  if (still) { window.__gs = { at(id, p, n = 1) { scrollTo(0, id === 'top' ? p : lerp(sec[id].a, sec[id].b, p)); lcdKey = ''; for (let i = 0; i < n; i++) frame(1000 + i*16); }, setPick, info: R.info, sec }; return; }
  R.compile(scene, cam);
  const loop = (now) => { lenis?.raf(now); if (!document.hidden) frame(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}
