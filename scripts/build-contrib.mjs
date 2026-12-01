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
const ktFix = (s) => s; // (keyTimes already normalised above)

// ---------- grid cells ----------
const cells = [];
const eatFlash = [];
weeksData.forEach((week, c) => {
  week.forEach((n, r) => {
    const x = c * p + (p - cell) / 2, y = r * p + (p - cell) / 2;
    const base = n > 0 ? LEVELS[Math.min(3, Math.ceil((4 * n) / maxDay) - 1)] : C.ink2;
    const tb = 15.2 + ((W - 1 - c) / W) * 1.6; // burn wave sweeps right to left
    if (n > 0) {
      const te = (T_MOVE * sAt(c, r)) / L;
      cells.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${base}">${kf('opacity', [[0, 1], [te, 1], [te + 0.001, 0.0], [D - 1.6, 0], [D - 0.6, 1], [D, 1]])}</rect>`);
      eatFlash.push(`<circle cx="${xc(c)}" cy="${y + cell / 2}" r="3" fill="none" stroke="${C.lime}" stroke-width="2" opacity="0">${kf('r', [[0, 3], [te, 3], [te + 0.5, 20], [D, 20]])}${kf('opacity', [[0, 0], [te - 0.001, 0], [te, 0.9], [te + 0.5, 0], [D, 0]])}</circle>`);
    } else {
      cells.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${base}">${kf('fill', [[0, base], [tb, base], [tb + 0.2, C.gold], [tb + 0.7, C.ember], [tb + 1.8, '#4a2a1c'], [D - 2.5, '#4a2a1c'], [D - 0.8, base], [D, base]])}</rect>`);
    }
  });
});

// ---------- dragon ----------
const N = 15, SP = 10; // segments & spacing in px
const LAG = SP / (L / T_MOVE);
const seg = (i) => {
  const e = Math.max(0, 1 - (i * SP) / L);
  const mt = (e * T_MOVE) / D;
  const r = i === 0 ? 0 : Math.max(3.2, 9 - i * 0.42);
  const motion = `<animateMotion dur="${D}s" begin="${num(i * LAG)}s" repeatCount="indefinite" rotate="auto" calcMode="linear" keyPoints="0;${e.toFixed(5)};${e.toFixed(5)}" keyTimes="0;${mt.toFixed(5)};1" path="${d}"/>`;
  if (i === 0) {
    return `<g>${motion}
<path d="M-12,-9 L-20,-17 L-5,-10 Z" fill="${C.paper}"/><path d="M-12,9 L-20,17 L-5,10 Z" fill="${C.paper}"/>
<path d="M-11,-10 L8,-9 L21,-3 L24,0 L21,3 L8,9 L-11,10 Z" fill="${C.hot}"/>
<path d="M2,-9 L8,-9 L21,-3 L24,0 L15,-1 Z" fill="#ffb199"/>
<circle cx="5" cy="-5" r="2.6" fill="${C.lime}"/><circle cx="5.6" cy="-5" r="1.1" fill="${C.ink}"/>
<circle cx="5" cy="5" r="2.6" fill="${C.lime}"/><circle cx="5.6" cy="5" r="1.1" fill="${C.ink}"/>
<circle cx="22" cy="0" r="0" fill="${C.gold}">${kf('r', [[0, 0], [FIRE0 - 0.2, 0], [FIRE0 + 0.2, 9], [FIRE0 + 3.2, 7], [FIRE0 + 3.8, 0], [D, 0]])}</circle></g>`;
  }
  const wing = i === 3 ? `<g><animateTransform attributeName="transform" type="scale" values="1 1;1 .45;1 1" dur=".5s" repeatCount="indefinite"/><path d="M-2,-3 L-14,-30 L9,-14 Z" fill="${C.paper}" opacity=".55"/><path d="M-2,3 L-14,30 L9,14 Z" fill="${C.paper}" opacity=".55"/></g>` : '';
  const spike = `<path d="M-3,${-r + 1} L0,${-r - 5} L3,${-r + 1} Z" fill="${C.lime}"/>`;
  return `<g>${motion}${wing}<circle r="${r.toFixed(1)}" fill="${i % 2 ? '#e8654a' : C.hot}"/>${spike}</g>`;
};
const dragon = Array.from({ length: N }, (_, k) => seg(N - 1 - k)).join('\n');
const dragonVis = kf('opacity', [[0, 0], [0.6, 0], [1.0, 1], [HIDE0, 1], [HIDE0 + 0.6, 0], [D, 0]]);

// ---------- fire ----------
const puffs = Array.from({ length: 22 }, (_, i) => {
  const a = FIRE0 + i * 0.09, b = a + 1.25;
  const col = i < 5 ? '#fff3a8' : i < 12 ? '#ffb347' : i < 18 ? C.ember : '#c2412d';
  const jy = Math.round(Math.sin(i * 1.7) * 7);
  const reach = 560 + (i % 4) * 30;
  return `<circle cx="${num(hx + 24)}" cy="${num(hy + jy)}" r="4" fill="${col}" opacity="0">
<animateTransform attributeName="transform" type="translate" dur="${D}s" repeatCount="indefinite" calcMode="spline" values="0 0;0 0;${-reach} ${-jy * 0.5};${-reach} ${-jy * 0.5}" keyTimes="0;${num(a / D)};${num(b / D)};1" keySplines="0 0 1 1;.2 .6 .4 1;0 0 1 1"/>
${kf('r', [[0, 4], [a, 4], [b, 17], [D, 17]])}
${kf('opacity', [[0, 0], [a - 0.001, 0], [a + 0.15, 0.95], [b - 0.25, 0.7], [b, 0], [D, 0]])}</circle>`;
}).join('\n');
const glowFire = `<ellipse cx="${num(hx - 280)}" cy="${num(hy)}" rx="300" ry="34" fill="${C.ember}" opacity="0">${kf('opacity', [[0, 0], [FIRE0, 0], [FIRE0 + 0.5, 0.22], [FIRE0 + 2.6, 0.18], [FIRE0 + 3.6, 0], [D, 0]])}</ellipse>`;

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
<filter id="fb" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="2.2"/></filter>
<clipPath id="card"><rect width="900" height="${H}" rx="14"/></clipPath></defs>
<g clip-path="url(#card)">
<rect width="900" height="${H}" fill="#0f0f0c"/>
<ellipse class="glow" cx="450" cy="${gy + gridH / 2}" rx="460" ry="${gridH}" fill="url(#gl)"/>
<g stroke="${C.ink2}" opacity=".5">${Array.from({ length: 19 }, (_, i) => `<line x1="${i * 50}" y1="0" x2="${i * 50}" y2="${H}"/>`).join('')}</g>
<rect x="0" y="-4" width="900" height="2" fill="${C.lime}" opacity=".2"><animate attributeName="y" values="-4;${H + 4}" dur="5s" repeatCount="indefinite"/></rect>
<rect x="24" y="30" width="0" height="4" fill="${C.lime}"><animate attributeName="width" from="0" to="64" dur=".8s" fill="freeze"/></rect>
<text x="24" y="68" class="d" font-size="40" fill="${C.paper}">Contributions</text>
<text x="876" y="62" text-anchor="end" class="m" font-size="12" fill="${C.muted}">LAST 12 MONTHS</text>
<g transform="translate(${gx} ${gy})">
${cells.join('\n')}
${eatFlash.join('\n')}
<g opacity="0">${dragonVis}
${dragon}
</g>
<g filter="url(#fb)">${glowFire}
${puffs}</g>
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
