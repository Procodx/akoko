// Draws the watch display. Used twice: on the 3D watch and full-size inside the page.
const SEG = { 0:'abcdef',1:'bc',2:'abged',3:'abgcd',4:'fgbc',5:'afgcd',6:'afgedc',7:'abc',8:'abcdefg',9:'abcdfg','-':'g',' ':'' };
function seg(c, id, x, y, w, h, t) {
  const g = t * 0.13, m = y + h / 2, k = t / 2;
  const H = (yy) => [[x+g+k, yy], [x+g+t, yy-k], [x+w-g-t, yy-k], [x+w-g-k, yy], [x+w-g-t, yy+k], [x+g+t, yy+k]];
  const V = (xx, a, b) => [[xx, a+g+k*.2], [xx+k, a+g+k*1.2], [xx+k, b-g-k*1.2], [xx, b-g-k*.2], [xx-k, b-g-k*1.2], [xx-k, a+g+k*1.2]];
  const top = y + k, bot = y + h - k, L = x + k, R = x + w - k;
  const p = { a:H(top), g:H(m), d:H(bot), f:V(L,top,m), b:V(R,top,m), e:V(L,m,bot), c:V(R,m,bot) }[id];
  c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fill();
}
export function digit(c, ch, x, y, w, h, t, on, off) {
  const lit = SEG[ch] ?? '';
  for (const id of 'abcdefg') { const s = lit.includes(id); c.fillStyle = s ? on : off; seg(c, id, x, y, w, h, t); }
}
const pad = (n) => String(Math.floor(n)).padStart(2, '0');
export const DAYS = ['SUN','MON','TUE','WED','THU','FRI','SAT'];
/* state: {mode:'time'|'timer', ms, power 0..1, all:boolean} ; canvas space is 1200 x 580 */
export function drawLCD(c, W, H, st, col) {
  c.save(); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,W,H);
  if (col.bg) { c.fillStyle = col.bg; c.fillRect(0,0,W,H); }
  const k = Math.min(W/1200, H/580); c.translate((W-1200*k)/2, (H-580*k)/2); c.scale(k,k);
  const on = col.on, off = col.off, now = st.now || new Date(), all = st.all, P = st.power;
  const lit = (b) => (all || b) && P > 0.5 ? on : off;
  c.font = '700 40px "Familjen Grotesk Variable", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  DAYS.forEach((d, i) => { const x = 96 + i*168, a = all || now.getDay() === i;
    if (a && P > .5) { c.fillStyle = on; c.beginPath(); c.roundRect(x-62, 34, 124, 56, 28); c.fill(); c.fillStyle = col.bg || col.paper; }
    else c.fillStyle = off;
    c.fillText(d, x, 64); });
  let big, small;
  if (st.mode === 'timer') { const s = st.ms/1000; big = pad(Math.min(99, s/60)) + pad(s%60); small = pad((s*100)%100); }
  else { big = pad(now.getHours()) + pad(now.getMinutes()); small = pad(now.getSeconds()); }
  if (all) { big = '8888'; small = '88'; } if (P <= .5) { big = '    '; small = '  '; }
  c.transform(1,0,-0.07,1,26,0);
  const y = 132, h = 316, w = 182, t = 40; const xs = [30, 236, 500, 706];
  xs.forEach((x, i) => digit(c, big[i], x, y, w, h, t, on, off));
  c.fillStyle = lit(st.mode === 'timer' || now.getSeconds() % 2 === 0);
  c.beginPath(); c.roundRect(440, y+84, 36, 36, 10); c.roundRect(440, y+198, 36, 36, 10); c.fill();
  [928, 1048].forEach((x, i) => digit(c, small[i], x, y+146, 100, 170, 24, on, off));
  c.transform(1,0,0.07,1,-26,0);
  // tiny bus, lit while the go-slow timer runs
  c.fillStyle = lit(st.mode === 'timer'); c.beginPath(); c.roundRect(952, 150, 176, 84, [26,34,10,10]); c.fill();
  c.beginPath(); c.arc(992, 238, 19, 0, 7); c.arc(1090, 238, 19, 0, 7); c.fill();
  if (st.mode === 'timer' || all) { c.fillStyle = col.bg || col.paper; [968,1012,1056].forEach(x => { c.beginPath(); c.roundRect(x, 166, 34, 28, 7); c.fill(); }); }
  const n = 30, s = st.mode === 'timer' ? (st.ms/1000)%60 : now.getSeconds();
  for (let i = 0; i < n; i++) { c.fillStyle = lit(i*2 <= s); c.beginPath(); c.roundRect(36 + i*37.8, 494, 29, 48, 8); c.fill(); }
  c.restore();
}
