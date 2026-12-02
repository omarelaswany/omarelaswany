// Builds dist/contributions.svg: a branded panel where a dragon eats your contribution
// graph and then breathes fire over it, plus live stats and weekly bars.
// Env: GH_TOKEN (read), GH_USER.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const user = process.env.GH_USER;
const token = process.env.GH_TOKEN;
if (!user || !token) throw new Error('GH_USER and GH_TOKEN are required');

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-build' },
  body: JSON.stringify({
    query: `query($u:String!){user(login:$u){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{contributionCount date}}}}}}`,
    variables: { u: user },
  }),
});
const json = await res.json();
if (!json.data?.user) throw new Error('GraphQL failed: ' + JSON.stringify(json).slice(0, 300));
const cal = json.data.user.contributionsCollection.contributionCalendar;
const weeksData = cal.weeks.map((w) => w.contributionDays.map((d) => d.contributionCount));
const days = weeksData.flat();
const total = cal.totalContributions;
const active = days.filter((n) => n > 0).length;
let longest = 0, cur = 0;
for (const n of days) { cur = n > 0 ? cur + 1 : 0; longest = Math.max(longest, cur); }
const weekly = weeksData.map((w) => w.reduce((a, n) => a + n, 0)).slice(-26);
const maxW = Math.max(1, ...weekly);
const maxDay = Math.max(1, ...days);

const b64 = (f) => fs.readFileSync(path.join(here, 'fonts', f)).toString('base64');
const fonts = `@font-face{font-family:'BSD';font-weight:700;src:url(data:font/woff2;base64,${b64('big-shoulders-display-latin-700-normal.woff2')}) format('woff2')}
@font-face{font-family:'JBM';font-weight:500;src:url(data:font/woff2;base64,${b64('jetbrains-mono-latin-500-normal.woff2')}) format('woff2')}`;

const C = { ink: '#131310', ink2: '#2B2A25', lime: '#D3F23A', paper: '#F6F3EC', muted: '#A6A395', line: '#3a3b33', hot: '#ff8f78', cyan: '#7be0d0', ember: '#ff6a3d', gold: '#ffd166' };
const LEVELS = ['#5a7016', '#8fb81d', '#bfe02a', '#D3F23A'];

// ---------- timeline & geometry ----------
const D = 24;            // loop seconds
const T_MOVE = 14.5;     // dragon reaches the end of the path
const FIRE0 = 14.9;      // fire starts
const HIDE0 = D - 2.2;   // dragon fades out
const p = 14, cell = 11, R = p / 2;
const gx = 24, gy = 100;
const W = weeksData.length;
const xc = (c) => c * p + R;
const yt = R, yb = 6 * p + R;
const num = (n) => Number(n.toFixed(2));

let d = `M ${xc(0)} ${yt}`;
for (let c = 0; c < W; c++) {
  const down = c % 2 === 0;
  d += ` V ${down ? yb : yt}`;
  if (c < W - 1) d += ` A ${R} ${R} 0 0 ${down ? 0 : 1} ${xc(c + 1)} ${down ? yb : yt}`;
}
const lastDown = (W - 1) % 2 === 0;
const xe = xc(W - 1), yEnd = lastDown ? yb : yt, sgn = lastDown ? -1 : 1, sweep = lastDown ? 0 : 1, rr = 22;
d += ` A ${rr} ${rr} 0 0 ${sweep} ${xe + 2 * rr} ${yEnd}`;
d += ` L ${xe + 2 * rr} ${yEnd + sgn * 30}`;
d += ` A ${rr} ${rr} 0 0 ${sweep} ${xe + rr} ${yEnd + sgn * (30 + rr)}`;
const hx = xe + rr, hy = yEnd + sgn * (30 + rr);
const arcLen = Math.PI * R, colLen = 6 * p;
const L = W * colLen + (W - 1) * arcLen + Math.PI * rr + 30 + (Math.PI / 2) * rr;
const sAt = (c, r) => c * (colLen + arcLen) + (c % 2 === 0 ? r * p : (6 - r) * p);

// keyframe helper: stops [[seconds, value]] across 0..D, discrete jumps via near-duplicate times
const kf = (attr, stops, extra = '') => {
  const s = [...stops].sort((a, b) => a[0] - b[0]);
  if (s[0][0] > 0) s.unshift([0, s[0][1]]);
  if (s[s.length - 1][0] < D) s.push([D, s[s.length - 1][1]]);
  return `<animate attributeName="${attr}" dur="${D}s" repeatCount="indefinite" values="${s.map((x) => x[1]).join(';')}" keyTimes="${s.map((x) => (x[0] / D).toFixed(5)).join(';')}" ${extra}/>`;
};

// ---------- grid cells ----------
const burn = (tb, base) => [[tb, C.ink2], [tb + 0.12, '#f6ffc2'], [tb + 0.45, C.lime], [tb + 1.5, '#4a5c12'], [tb + 3.0, '#262c10'], [D - 2.4, '#262c10'], [D - 0.8, base], [D, base]];
const cells = [];
const eatFlash = [];
weeksData.forEach((week, c) => {
  week.forEach((n, r) => {
    const x = c * p + (p - cell) / 2, y = r * p + (p - cell) / 2;
    const base = n > 0 ? LEVELS[Math.min(3, Math.ceil((4 * n) / maxDay) - 1)] : C.ink2;
    const tb = FIRE0 + 0.12 + ((hx + 30 - xc(c)) / (hx + 60)) * 0.85; // burn wave follows the flame front
    if (n > 0) {
      const te = (T_MOVE * sAt(c, r)) / L;
      cells.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${base}">${kf('fill', [[0, base], [te, base], [te + 0.01, C.ink2], ...burn(tb, base)])}</rect>`);
      eatFlash.push(`<circle cx="${xc(c)}" cy="${y + cell / 2}" r="3" fill="none" stroke="${C.lime}" stroke-width="2" opacity="0">${kf('r', [[0, 3], [te, 3], [te + 0.5, 20], [D, 20]])}${kf('opacity', [[0, 0], [te - 0.001, 0], [te, 0.9], [te + 0.5, 0], [D, 0]])}</circle>`);
    } else {
      cells.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${base}">${kf('fill', [[0, base], ...burn(tb, base)])}</rect>`);
    }
  });
});

// ---------- dragon (black silhouette, lime accents) ----------
const N = 18, SP = 9; // segments & spacing in px
const LAG = SP / (L / T_MOVE);
const BLACK = '#070705', SCALE = '#1a1c12';
const radius = (i) => (i < 3 ? 5.5 + i * 1.3 : Math.max(2.2, 9.4 - (i - 3) * 0.5));
const seg = (i) => {
  const e = Math.max(0, 1 - (i * SP) / L);
  const mt = (e * T_MOVE) / D;
  const r = radius(i);
  const motion = `<animateMotion dur="${D}s" begin="${num(i * LAG)}s" repeatCount="indefinite" rotate="auto" calcMode="linear" keyPoints="0;${e.toFixed(5)};${e.toFixed(5)}" keyTimes="0;${mt.toFixed(5)};1" path="${d}"/>`;
  if (i === 0) {
    const jaw = [[0, 0], [FIRE0 - 0.3, 0], [FIRE0 + 0.15, 22], [FIRE0 + 3.3, 22], [FIRE0 + 3.9, 0], [D, 0]];
    const jawAnim = `<animateTransform attributeName="transform" type="rotate" dur="${D}s" repeatCount="indefinite" values="${jaw.map((j) => `${j[1]} 0 3`).join(';')}" keyTimes="${jaw.map((j) => (j[0] / D).toFixed(5)).join(';')}"/>`;
    const blink = `<animate attributeName="ry" values="2.3;2.3;.3;2.3" keyTimes="0;.9;.95;1" dur="3.1s" repeatCount="indefinite"/>`;
    return `<g>${motion}<g transform="scale(1.3)">
<path d="M-4,-6 C-10,-10 -16,-15 -24,-15 C-18,-12 -14,-9 -9,-4 Z" fill="${C.lime}"/>
<path d="M-6,-3 C-12,-5 -17,-7 -21,-6 C-16,-4 -12,-2 -8,0 Z" fill="#8fb81d"/>
<g>${jawAnim}<path d="M-2,3 L18,4.2 L22,6 L17,8.6 L-2,8 Z" fill="${BLACK}"/>
<path d="M6,4.3 L7.6,6.6 L9.2,4.4 Z M11,4.5 L12.6,6.8 L14.2,4.6 Z M15.4,4.8 L16.8,6.6 L18,4.9 Z" fill="${C.lime}"/></g>
<path d="M-10,-7 C-4,-10 6,-9 12,-6 L22,-3 C26,-1.5 26,2 22,3 L6,4 L-10,7 C-13,2 -13,-3 -10,-7 Z" fill="${BLACK}"/>
<path d="M-2,-8.4 C4,-9 9,-7.6 13,-5.6" fill="none" stroke="${C.lime}" stroke-width=".9" stroke-linecap="round" opacity=".8"/>
<path d="M2,-8.8 L4,-12.5 L6,-8.6 Z M7,-7.8 L9,-11 L10.5,-7 Z" fill="${C.lime}"/>
<path d="M8,2.6 L9.4,4.8 L10.8,2.8 Z M13,2.4 L14.4,4.6 L15.8,2.6 Z" fill="${C.lime}"/>
<ellipse cx="8" cy="-3.4" rx="4.6" ry="3.4" fill="${C.lime}" opacity=".25"/>
<ellipse cx="8" cy="-3.4" rx="2.8" ry="2.3" fill="${C.lime}">${blink}</ellipse>
<rect x="7.6" y="-5.2" width="1" height="3.6" rx=".5" fill="${BLACK}"/>
<circle cx="22.4" cy="-1.6" r=".9" fill="${C.lime}"/>
<circle cx="23" cy="3" r="0" fill="#f6ffc2">${kf('r', [[0, 0], [FIRE0 - 0.2, 0], [FIRE0 + 0.15, 6], [FIRE0 + 3.2, 5], [FIRE0 + 3.8, 0], [D, 0]])}</circle></g></g>`;
  }
  const wingPath = (s) => `M2,${s * 4} C-2,${s * 20} -10,${s * 34} -26,${s * 46} L-22,${s * 34} L-32,${s * 36} L-24,${s * 24} L-33,${s * 22} L-20,${s * 14} L-10,${s * 8} Z`;
  const bones = (s) => `M2,${s * 4} L-26,${s * 46} M-4,${s * 12} L-32,${s * 36} M-6,${s * 10} L-33,${s * 22}`;
  const wing = i === 4 ? `<g><animateTransform attributeName="transform" type="scale" values="1 1;1 .3;1 1" keyTimes="0;.5;1" calcMode="spline" keySplines=".4 0 .6 1;.4 0 .6 1" dur=".7s" repeatCount="indefinite"/>
<path d="${wingPath(-1)}" fill="${BLACK}"/><path d="${wingPath(1)}" fill="${BLACK}"/>
<path d="${bones(-1)} ${bones(1)}" fill="none" stroke="${C.lime}" stroke-width=".9" opacity=".7"/></g>` : '';
  const legs = i === 3 || i === 9 ? `<path d="M-2,${-r} L-6,${-r - 5} L-3,${-r - 6} M-2,${r} L-6,${r + 5} L-3,${r + 6}" fill="none" stroke="${BLACK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` : '';
  const ridge = i >= 2 && i < N - 1 ? `<path d="M-${num(r * 0.7)},${num(-r + 0.6)} L${num(r * 0.1)},${num(-r - (i % 2 ? 3.5 : 6))} L${num(r * 0.6)},${num(-r + 0.6)} Z" fill="${C.lime}"/>` : '';
  const tail = i === N - 1 ? `<path d="M0,0 L-10,-6 L-16,0 L-10,6 Z" fill="${C.lime}"/><path d="M-2,0 L-10,-3.5 L-13,0 L-10,3.5 Z" fill="${BLACK}"/>` : '';
  const plate = `<path d="M${num(r * 1.15)},0 C${num(r * 0.6)},${num(-r)} ${num(-r * 0.8)},${num(-r)} ${num(-r * 1.25)},0 C${num(-r * 0.8)},${num(r)} ${num(r * 0.6)},${num(r)} ${num(r * 1.15)},0 Z" fill="${i % 2 ? BLACK : SCALE}"/>`;
  const belly = `<path d="M${num(-r * 0.6)},${num(r * 0.55)} L${num(r * 0.5)},${num(r * 0.55)}" stroke="${C.lime}" stroke-width="${r > 5 ? 1.2 : 0.8}" stroke-linecap="round" opacity=".75"/>`;
  return `<g>${motion}${wing}${legs}${tail}${plate}${ridge}${belly}</g>`;
};
const dragon = Array.from({ length: N }, (_, k) => seg(N - 1 - k)).join('\n');
const dragonVis = kf('opacity', [[0, 0], [0.6, 0], [1.0, 1], [HIDE0, 1], [HIDE0 + 0.6, 0], [D, 0]]);

// ---------- fire (lime flame cone) ----------
const mx = hx + 30, my = hy + 4; // mouth, in grid coords
const REACH = mx + 30;            // past the left edge of the grid
const FIRE_LEN = 3.3;             // seconds of breathing
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const flame = (i, n, life, rMax, cols, spread) => {
  const a = FIRE0 + 0.05 + (i / n) * (FIRE_LEN - life), b = a + life;
  const reach = REACH * (0.75 + rnd() * 0.3);
  const ey = (rnd() * 2 - 1) * spread;
  const midX = mx - reach * 0.45, midY = my + ey * 0.5 + (rnd() * 2 - 1) * 6;
  const kt = [0, a / D, (a + life * 0.45) / D, b / D, 1].map((x) => x.toFixed(5)).join(';');
  const pos = `${num(mx)} ${num(my)};${num(mx)} ${num(my)};${num(midX)} ${num(midY)};${num(mx - reach)} ${num(my + ey)};${num(mx - reach)} ${num(my + ey)}`;
  const r0 = 2 + rnd() * 2, r1 = rMax * (0.6 + rnd() * 0.5);
  return `<circle r="${num(r0)}" fill="${cols[0]}" opacity="0">
<animateTransform attributeName="transform" type="translate" dur="${D}s" repeatCount="indefinite" values="${pos}" keyTimes="${kt}"/>
${kf('r', [[0, r0], [a, r0], [b, r1], [D, r1]])}
${kf('fill', [[0, cols[0]], [a, cols[0]], [a + life * 0.3, cols[1]], [a + life * 0.7, cols[2]], [D, cols[2]]])}
${kf('opacity', [[0, 0], [a - 0.001, 0], [a + 0.06, 1], [a + life * 0.6, 0.85], [b, 0], [D, 0]])}</circle>`;
};
// outer, darker tongues first, then bright core on top
const outer = Array.from({ length: 80 }, (_, i) => flame(i, 80, 1.0, 30, ['#e6fb6a', '#b4d625', '#7f9e16'], 52)).join('\n');
const mid = Array.from({ length: 80 }, (_, i) => flame(i, 80, 0.85, 20, ['#eaff7a', C.lime, '#6f8a12'], 34)).join('\n');
const core = Array.from({ length: 60 }, (_, i) => flame(i, 60, 0.6, 11, ['#ffffff', '#f6ffc2', C.lime], 14)).join('\n');
const sparks = Array.from({ length: 30 }, (_, i) => {
  const a = FIRE0 + 0.2 + (i / 30) * (FIRE_LEN - 0.4), b = a + 0.9 + rnd() * 0.5;
  const x1 = mx - 120 - rnd() * (REACH - 120), y1 = my + (rnd() * 2 - 1) * 70 - 10;
  return `<rect width="2.5" height="2.5" fill="${i % 3 ? C.lime : '#f6ffc2'}" opacity="0"><animateTransform attributeName="transform" type="translate" dur="${D}s" repeatCount="indefinite" calcMode="spline" values="${num(mx)} ${num(my)};${num(mx)} ${num(my)};${num(x1)} ${num(y1)};${num(x1)} ${num(y1)}" keyTimes="0;${(a / D).toFixed(5)};${(b / D).toFixed(5)};1" keySplines="0 0 1 1;.2 .6 .3 1;0 0 1 1"/>${kf('opacity', [[0, 0], [a - 0.001, 0], [a + 0.08, 1], [b, 0], [D, 0]])}</rect>`;
}).join('\n');
const glowFire = `<ellipse cx="${num(mx / 2)}" cy="${num(my)}" rx="${num(mx / 2 + 40)}" ry="70" fill="url(#fireGlow)" opacity="0">${kf('opacity', [[0, 0], [FIRE0, 0], [FIRE0 + 0.4, 1], [FIRE0 + FIRE_LEN - 0.4, 0.8], [FIRE0 + FIRE_LEN + 0.5, 0], [D, 0]])}</ellipse>`;
const puffs = `${outer}\n${mid}\n${core}`;

// ---------- live counter (counts up as the dragon eats) ----------
const events = [];
weeksData.forEach((week, c) => week.forEach((n, r) => { if (n > 0) events.push({ te: (T_MOVE * sAt(c, r)) / L, n }); }));
events.sort((a, b) => a.te - b.te);
let run = 0;
const steps = [{ from: 0, to: events.length ? events[0].te : T_MOVE, v: 0 }];
events.forEach((ev, k) => { run += ev.n; steps.push({ from: ev.te, to: k + 1 < events.length ? events[k + 1].te : D, v: run }); });
const counter = steps.map((s) => `<text x="876" y="84" text-anchor="end" class="d" font-size="46" fill="${C.lime}" opacity="0">${kf('opacity', [[0, 0], [s.from - 0.001, 0], [s.from, 1], [s.to - 0.001, 1], [s.to, 0], [D, 0]].filter((x, idx, arr) => idx === 0 || x[0] >= arr[idx - 1][0]))}${s.v}</text>`).join('\n');

// ---------- stats + bars ----------
const gridH = 7 * p;
const top = gy + gridH + 70;
const tiles = [['TOTAL', total, C.lime], ['ACTIVE DAYS', active, C.cyan], ['LONGEST STREAK', longest, C.hot]];
const tw = 210, tg = 16;
const tileSvg = tiles.map(([label, val, col], i) => {
  const x = 24 + i * (tw + tg), dl = 0.3 + i * 0.2;
  return `<g class="up" style="animation-delay:${dl}s"><rect x="${x}" y="${top}" width="${tw}" height="92" fill="${C.ink}" stroke="${C.line}"/>
<rect x="${x}" y="${top}" width="0" height="4" fill="${col}"><animate attributeName="width" from="0" to="${tw}" dur=".9s" begin="${dl + 0.2}s" fill="freeze"/></rect>
<text x="${x + 16}" y="${top + 28}" class="m" font-size="11.5" fill="${C.muted}">${label}</text>
<text x="${x + 16}" y="${top + 74}" class="d" font-size="52" fill="${col}">${val}</text>
<circle cx="${x + tw - 18}" cy="${top + 26}" r="4" fill="${col}"><animate attributeName="opacity" values="1;.2;1" dur="2s" begin="${i * 0.5}s" repeatCount="indefinite"/></circle></g>`;
}).join('\n');
const bx0 = 24 + 3 * (tw + tg) + 6, bw = 900 - 24 - bx0, bh = 92, step = bw / weekly.length;
const bars = weekly.map((v, i) => {
  const h = Math.max(3, Math.round((v / maxW) * (bh - 26))), x = bx0 + i * step + 1;
  return `<rect x="${x.toFixed(1)}" y="${top + bh - h}" width="${(step - 3).toFixed(1)}" height="${h}" fill="${C.lime}" opacity=".85"><animate attributeName="height" from="0" to="${h}" dur=".6s" begin="${(0.6 + i * 0.04).toFixed(2)}s" fill="freeze"/><animate attributeName="y" from="${top + bh}" to="${top + bh - h}" dur=".6s" begin="${(0.6 + i * 0.04).toFixed(2)}s" fill="freeze"/><animate attributeName="fill" values="${C.lime};${C.paper};${C.lime};${C.lime}" keyTimes="0;.06;.12;1" dur="5s" begin="${(2.4 + i * 0.09).toFixed(2)}s" repeatCount="indefinite"/></rect>`;
}).join('\n');
const H = top + bh + 24;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${H}" viewBox="0 0 900 ${H}" role="img" aria-label="Contributions: ${total} in the last year, ${active} active days, longest streak ${longest} days. An animated dragon eats the contribution graph and then breathes fire over it.">
<style>${fonts}
.d{font-family:'BSD','Big Shoulders Display',Impact,sans-serif;font-weight:700;text-transform:uppercase}
.m{font-family:'JBM','JetBrains Mono',Consolas,monospace;font-weight:500}
.up{animation:u .7s cubic-bezier(.2,.8,.2,1) both}@keyframes u{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
.glow{animation:g 3.5s ease-in-out infinite}@keyframes g{0%,100%{opacity:.35}50%{opacity:.9}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<defs><radialGradient id="gl"><stop offset="0" stop-color="${C.lime}" stop-opacity=".28"/><stop offset="1" stop-color="${C.lime}" stop-opacity="0"/></radialGradient>
<radialGradient id="fireGlow"><stop offset="0" stop-color="${C.lime}" stop-opacity=".32"/><stop offset=".6" stop-color="${C.lime}" stop-opacity=".1"/><stop offset="1" stop-color="${C.lime}" stop-opacity="0"/></radialGradient>
<filter id="fb" filterUnits="userSpaceOnUse" x="-80" y="-120" width="1000" height="340"><feGaussianBlur in="SourceGraphic" stdDeviation="5" result="bl"/><feColorMatrix in="bl" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 10 -3" result="goo"/><feTurbulence type="fractalNoise" baseFrequency=".05 .14" numOctaves="2" seed="3" result="n"/><feDisplacementMap in="goo" in2="n" scale="9" xChannelSelector="R" yChannelSelector="G" result="w"/><feGaussianBlur in="w" stdDeviation="8" result="halo"/><feMerge><feMergeNode in="halo"/><feMergeNode in="w"/></feMerge></filter>
<filter id="rim" filterUnits="userSpaceOnUse" x="-80" y="-120" width="1000" height="340"><feMorphology in="SourceAlpha" operator="dilate" radius="1.1" result="d"/><feFlood flood-color="${C.lime}"/><feComposite in2="d" operator="in" result="o"/><feGaussianBlur in="o" stdDeviation="3" result="g"/><feComponentTransfer in="g" result="g2"><feFuncA type="linear" slope=".7"/></feComponentTransfer><feMerge><feMergeNode in="g2"/><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<clipPath id="card"><rect width="900" height="${H}" rx="14"/></clipPath></defs>
<g clip-path="url(#card)">
<rect width="900" height="${H}" fill="#0f0f0c"/>
<ellipse class="glow" cx="450" cy="${gy + gridH / 2}" rx="460" ry="${gridH}" fill="url(#gl)"/>
<g stroke="${C.ink2}" opacity=".5">${Array.from({ length: 19 }, (_, i) => `<line x1="${i * 50}" y1="0" x2="${i * 50}" y2="${H}"/>`).join('')}</g>
<rect x="0" y="-4" width="900" height="2" fill="${C.lime}" opacity=".2"><animate attributeName="y" values="-4;${H + 4}" dur="5s" repeatCount="indefinite"/></rect>
<rect x="24" y="30" width="0" height="4" fill="${C.lime}"><animate attributeName="width" from="0" to="64" dur=".8s" fill="freeze"/></rect>
<text x="24" y="68" class="d" font-size="40" fill="${C.paper}">Contributions</text>
<text x="876" y="36" text-anchor="end" class="m" font-size="12" fill="${C.muted}">CONTRIBUTIONS · LAST 12 MONTHS</text>
${counter}
<g transform="translate(${gx} ${gy})">
${cells.join('\n')}
${eatFlash.join('\n')}
${glowFire}
<g filter="url(#fb)">${puffs}</g>
${sparks}
<g opacity="0">${dragonVis}
<g filter="url(#rim)">${dragon}</g>
</g>
</g>
${tileSvg}
<text x="${bx0}" y="${top - 8}" class="m" font-size="11" fill="${C.muted}">WEEKLY ACTIVITY · 26 WEEKS</text>
${bars}
</g>
<rect x=".5" y=".5" width="899" height="${H - 1}" rx="14" fill="none" stroke="${C.line}"/>
</svg>`;
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/contributions.svg', svg);
console.log({ total, active, longest, weeks: W, L: Math.round(L), bytes: svg.length, lastDown });
