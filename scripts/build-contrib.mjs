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
const weekly = weeksData.map((w) => w.reduce((a, n) => a + n, 0)).slice(-52);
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
const CHARGE0 = 14.6;    // dragon inhales, orb swells
const FIRE0 = 15.4;      // fire starts
const FIRE_LEN = 3.4;    // seconds of breathing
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
    const tb = FIRE0 + 0.15 + ((hx - 40 - xc(c)) / (hx - 10)) * 0.8; // burn wave follows the flame front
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
const BLACK = '#070705', SCALE = '#1a1c12', MEMB = '#0d0f08';
const radius = (i) => (i < 3 ? 5.5 + i * 1.3 : Math.max(2.2, 9.4 - (i - 3) * 0.5));
const HS = 1.55; // head scale
const seg = (i) => {
  const e = Math.max(0, 1 - (i * SP) / L);
  const mt = (e * T_MOVE) / D;
  const r = radius(i);
  const motion = `<animateMotion dur="${D}s" begin="${num(i * LAG)}s" repeatCount="indefinite" rotate="auto" calcMode="linear" keyPoints="0;${e.toFixed(5)};${e.toFixed(5)}" keyTimes="0;${mt.toFixed(5)};1" path="${d}"/>`;
  if (i === 0) {
    // jaw: cracks open while charging, gapes wide while breathing
    const jaw = [[0, 0], [CHARGE0, 0], [CHARGE0 + 0.3, 9], [FIRE0 - 0.05, 12], [FIRE0 + 0.12, 30], [FIRE0 + FIRE_LEN, 28], [FIRE0 + FIRE_LEN + 0.5, 0], [D, 0]];
    const jawAnim = `<animateTransform attributeName="transform" type="rotate" dur="${D}s" repeatCount="indefinite" values="${jaw.map((j) => `${j[1]} -2 3`).join(';')}" keyTimes="${jaw.map((j) => (j[0] / D).toFixed(5)).join(';')}"/>`;
    const blink = `<animate attributeName="ry" values="2.4;2.4;.3;2.4" keyTimes="0;.9;.95;1" dur="3.1s" repeatCount="indefinite"/>`;
    const eyeFlare = kf('opacity', [[0, 0.3], [CHARGE0, 0.3], [FIRE0, 0.9], [FIRE0 + FIRE_LEN, 0.9], [FIRE0 + FIRE_LEN + 0.6, 0.3], [D, 0.3]]);
    const upright = `<animateTransform attributeName="transform" type="scale" dur="${D}s" repeatCount="indefinite" calcMode="discrete" values="${HS} ${HS};${HS} ${-HS};${HS} ${HS}" keyTimes="0;${((T_MOVE - 0.12) / D).toFixed(5)};${((HIDE0 + 0.7) / D).toFixed(5)}"/>`;
    return `<g>${motion}<g transform="scale(${HS})">${upright}
<!-- swept-back horns -->
<path d="M-3,-7 C-9,-12 -17,-17 -28,-17 C-21,-14 -15,-10 -10,-4 Z" fill="${C.lime}"/>
<path d="M-7,-3 C-13,-6 -19,-8 -25,-7 C-19,-5 -14,-2 -10,0 Z" fill="#9fc21f"/>
<!-- cheek frill -->
<path d="M-8,2 L-17,5 L-11,7 L-19,11 L-9,10 Z" fill="${BLACK}"/>
<path d="M-8,2 L-17,5 M-11,7 L-19,11" stroke="${C.lime}" stroke-width=".8" opacity=".9"/>
<!-- lower jaw -->
<g>${jawAnim}<path d="M-6,3 L12,4 L22,4.6 L25,6.2 L20,9 L4,9.6 L-6,8 Z" fill="${BLACK}"/>
<path d="M-4,8.4 L19,8.2" stroke="${C.lime}" stroke-width=".7" opacity=".7"/>
<path d="M7,4.3 L8.4,6.8 L9.8,4.4 Z M12,4.5 L13.4,7 L14.8,4.6 Z M16.6,4.7 L17.8,6.8 L19,4.8 Z M21,5 L22,6.6 L23,5 Z" fill="#f6ffc2"/>
<circle cx="12" cy="6.4" r="0" fill="#f6ffc2">${kf('r', [[0, 0], [CHARGE0, 0], [FIRE0, 2.5], [FIRE0 + FIRE_LEN, 2.5], [FIRE0 + FIRE_LEN + 0.4, 0], [D, 0]])}</circle></g>
<!-- skull & snout -->
<path d="M-11,-7 C-5,-11 4,-10.5 10,-8 L20,-5.4 C24,-4.6 27,-2.6 27,0 C27,2 25,3.2 22,3.4 L6,4 L-6,3.6 L-11,7 C-14,2 -14,-3 -11,-7 Z" fill="${BLACK}"/>
<!-- brow ridge & spikes -->
<path d="M1,-8.4 C5,-10.2 9,-9.6 13,-7.2" fill="none" stroke="${C.lime}" stroke-width="1.3" stroke-linecap="round"/>
<path d="M-6,-9 L-3.4,-14 L-1,-9.4 Z M0,-9.6 L2.6,-13.6 L4.4,-9.6 Z" fill="${C.lime}"/>
<!-- snout ridge, nostril, scale lines -->
<path d="M13,-6.6 C18,-5.6 22,-4.6 25.4,-2.6" fill="none" stroke="${C.lime}" stroke-width=".8" opacity=".75"/>
<path d="M22.6,-2.2 C23.6,-2.8 24.8,-2.4 25,-1.4" fill="none" stroke="${C.lime}" stroke-width="1.1" stroke-linecap="round"/>
<path d="M-4,-2 L2,-3 M-5,1 L1,0.4 M10,1.6 L20,1.2" stroke="${C.lime}" stroke-width=".6" opacity=".45"/>
<!-- upper fangs -->
<path d="M8,3.4 L9.4,6.2 L10.6,3.6 Z M17,3.2 L18.2,5.8 L19.4,3.4 Z" fill="#f6ffc2"/>
<!-- glowing eye -->
<ellipse cx="9" cy="-4" rx="5.4" ry="4" fill="${C.lime}" opacity=".3">${eyeFlare}</ellipse>
<path d="M5.6,-4.2 C7,-6.4 11,-6.6 12.6,-4 C11,-2.4 7.2,-2.2 5.6,-4.2 Z" fill="${C.lime}"/>
<ellipse cx="9.2" cy="-4.2" rx=".7" ry="2.4" fill="${BLACK}">${blink}</ellipse>
<path d="M5,-6.6 L13,-6" stroke="${BLACK}" stroke-width="1.1"/></g></g>`;
  }
  // big bat wings: arm to the wrist, four fingers, scalloped membrane
  const wingPath = (s) => `M3,${s * 3} L-10,${s * 40} L-2,${s * 84} Q-16,${s * 70} -30,${s * 80} Q-36,${s * 62} -52,${s * 64} Q-50,${s * 48} -64,${s * 42} Q-44,${s * 26} -18,${s * 6} Z`;
  const bones = (s) => `M3,${s * 3} L-10,${s * 40} L-2,${s * 84} M-10,${s * 40} L-30,${s * 80} M-10,${s * 40} L-52,${s * 64} M-10,${s * 40} L-64,${s * 42}`;
  const veins = (s) => `M-8,${s * 50} Q-14,${s * 60} -18,${s * 72} M-24,${s * 52} Q-32,${s * 58} -40,${s * 66} M-30,${s * 42} Q-42,${s * 44} -54,${s * 50} M-20,${s * 26} Q-34,${s * 30} -46,${s * 36}`;
  const claw = (s) => `M-10,${s * 40} L-4,${s * 37} L-7,${s * 42} Z`;
  const flap = `<animateTransform attributeName="transform" type="scale" values="1 1;1 .22;1 1" keyTimes="0;.45;1" calcMode="spline" keySplines=".5 0 .7 1;.3 0 .5 1" dur=".8s" repeatCount="indefinite"/>`;
  const wing = i === 4 ? `<g>${flap}
<path d="${wingPath(-1)}" fill="${MEMB}"/><path d="${wingPath(1)}" fill="${MEMB}"/>
<path d="${veins(-1)} ${veins(1)}" fill="none" stroke="${C.lime}" stroke-width=".5" opacity=".35"/>
<path d="${bones(-1)} ${bones(1)}" fill="none" stroke="${C.lime}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
<path d="${claw(-1)} ${claw(1)}" fill="#f6ffc2"/></g>` : '';
  const legs = i === 3 || i === 9 ? `<path d="M-2,${-r} L-6,${-r - 5} L-3,${-r - 6} M-2,${r} L-6,${r + 5} L-3,${r + 6}" fill="none" stroke="${BLACK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` : '';
  const ridge = i >= 2 && i < N - 1 ? `<path d="M-${num(r * 0.7)},${num(-r + 0.6)} L${num(r * 0.1)},${num(-r - (i % 2 ? 3.5 : 6))} L${num(r * 0.6)},${num(-r + 0.6)} Z" fill="${C.lime}"/>` : '';
  const tail = i === N - 1 ? `<path d="M0,0 L-10,-6 L-16,0 L-10,6 Z" fill="${C.lime}"/><path d="M-2,0 L-10,-3.5 L-13,0 L-10,3.5 Z" fill="${BLACK}"/>` : '';
  const plate = `<path d="M${num(r * 1.15)},0 C${num(r * 0.6)},${num(-r)} ${num(-r * 0.8)},${num(-r)} ${num(-r * 1.25)},0 C${num(-r * 0.8)},${num(r)} ${num(r * 0.6)},${num(r)} ${num(r * 1.15)},0 Z" fill="${i % 2 ? BLACK : SCALE}"/>`;
  const belly = `<path d="M${num(-r * 0.6)},${num(r * 0.55)} L${num(r * 0.5)},${num(r * 0.55)}" stroke="${C.lime}" stroke-width="${r > 5 ? 1.2 : 0.8}" stroke-linecap="round" opacity=".75"/>`;
  return `<g>${motion}${legs}${tail}${plate}${ridge}${belly}${wing}</g>`;
};
// wing segment drawn last so the wings sit over the body
const order = Array.from({ length: N }, (_, k) => N - 1 - k).filter((i) => i !== 4 && i !== 0);
const dragon = [...order, 4, 0].map(seg).join('\n');
const dragonVis = kf('opacity', [[0, 0], [0.6, 0], [1.0, 1], [HIDE0, 1], [HIDE0 + 0.6, 0], [D, 0]]);

// ---------- fire breath ----------
const mx = hx - 26 * HS, my = hy + 5 * HS; // mouth, in grid coords (head ends facing left, flipped upright)
const REACH = mx + 30;               // past the left edge of the grid
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const travel = (a, life, reach, ey) => {
  const midX = mx - reach * 0.45, midY = my + ey * 0.45 + (rnd() * 2 - 1) * 8;
  const kt = [0, a / D, (a + life * 0.45) / D, (a + life) / D, 1].map((x) => x.toFixed(5)).join(';');
  const pos = `${num(mx)} ${num(my)};${num(mx)} ${num(my)};${num(midX)} ${num(midY)};${num(mx - reach)} ${num(my + ey)};${num(mx - reach)} ${num(my + ey)}`;
  return `<animateTransform attributeName="transform" type="translate" dur="${D}s" repeatCount="indefinite" values="${pos}" keyTimes="${kt}"/>`;
};
const flame = (i, n, life, rMax, cols, spread) => {
  const a = FIRE0 + 0.03 + (i / n) * (FIRE_LEN - life), b = a + life;
  const reach = REACH * (0.75 + rnd() * 0.3);
  const ey = (rnd() * 2 - 1) * spread;
  const r0 = 2 + rnd() * 2, r1 = rMax * (0.6 + rnd() * 0.5);
  return `<circle r="${num(r0)}" fill="${cols[0]}" opacity="0">${travel(a, life, reach, ey)}
${kf('r', [[0, r0], [a, r0], [b, r1], [D, r1]])}
${kf('fill', [[0, cols[0]], [a, cols[0]], [a + life * 0.3, cols[1]], [a + life * 0.7, cols[2]], [D, cols[2]]])}
${kf('opacity', [[0, 0], [a - 0.001, 0], [a + 0.06, 1], [a + life * 0.6, 0.85], [b, 0], [D, 0]])}</circle>`;
};
// flame tongues: teardrops whose tails trail back toward the mouth
const TONGUE = 'M-8,0 C-8,-6 -1,-7.5 4,-4 C8,-2 13,-1 22,0 C13,1 8,2 4,4 C-1,7.5 -8,6 -8,0 Z';
const tongue = (i, n, life, cols, spread) => {
  const a = FIRE0 + 0.05 + (i / n) * (FIRE_LEN - life), b = a + life;
  const reach = REACH * (0.7 + rnd() * 0.35);
  const ey = (rnd() * 2 - 1) * spread;
  const s1 = 1.2 + rnd() * 1.3, tilt = num((ey / reach) * -57 + (rnd() * 2 - 1) * 8);
  return `<g opacity="0">${travel(a, life, reach, ey)}${kf('opacity', [[0, 0], [a - 0.001, 0], [a + 0.05, 1], [a + life * 0.5, 0.9], [b, 0], [D, 0]])}
<g transform="rotate(${tilt})"><g><animateTransform attributeName="transform" type="scale" dur="${D}s" repeatCount="indefinite" values="0.3 0.3;0.3 0.3;${num(s1 * 1.3)} ${num(s1 * 0.8)};${num(s1)} ${num(s1 * 1.2)};${num(s1)} ${num(s1 * 1.2)}" keyTimes="0;${(a / D).toFixed(5)};${((a + life * 0.5) / D).toFixed(5)};${(b / D).toFixed(5)};1"/>
<path d="${TONGUE}" fill="${cols[0]}">${kf('fill', [[0, cols[0]], [a, cols[0]], [a + life * 0.35, cols[1]], [a + life * 0.8, cols[2]], [D, cols[2]]])}</path>
<path d="${TONGUE}" transform="scale(.5)" fill="#f6ffc2" opacity=".85"/></g></g></g>`;
};
const outer = Array.from({ length: 60 }, (_, i) => flame(i, 60, 1.0, 32, ['#e6fb6a', '#b4d625', '#7f9e16'], 56)).join('\n');
const tongues = Array.from({ length: 56 }, (_, i) => tongue(i, 56, 0.9, ['#f6ffc2', C.lime, '#8fb81d'], 40)).join('\n');
const core = Array.from({ length: 50 }, (_, i) => flame(i, 50, 0.55, 11, ['#ffffff', '#f6ffc2', C.lime], 12)).join('\n');
// a white-hot beam that punches out first, then flickers
const beam = `<g transform="translate(${num(mx)} ${num(my)})"><g>
<animateTransform attributeName="transform" type="scale" dur="${D}s" repeatCount="indefinite" values="0 0.2;0 0.2;1 1.3;1 .8;1 1.15;1 .9;1 1.1;0.6 0.2;0 0.1;0 0.1" keyTimes="${[0, FIRE0, FIRE0 + 0.25, FIRE0 + 0.8, FIRE0 + 1.4, FIRE0 + 2.0, FIRE0 + 2.7, FIRE0 + FIRE_LEN, FIRE0 + FIRE_LEN + 0.3, D].map((t) => (t / D).toFixed(5)).join(';')}"/>
<path d="M4,-3 C-180,-9 -480,-24 -${num(REACH)},-32 L-${num(REACH)},32 C-480,24 -180,9 4,3 Z" fill="url(#beamG)"/>
<path d="M4,-1.2 C-160,-3 -420,-8 -${num(REACH * 0.8)},-10 L-${num(REACH * 0.8)},10 C-420,8 -160,3 4,1.2 Z" fill="url(#beamCore)"/></g></g>`;
// charge-up: motes get sucked into the mouth while an orb swells
const inhale = Array.from({ length: 14 }, (_, i) => {
  const ang = (i / 14) * Math.PI * 2, dist = 34 + rnd() * 26;
  const a = CHARGE0 + rnd() * 0.25, b = FIRE0 - 0.08;
  const sx = mx + Math.cos(ang) * dist, sy = my + Math.sin(ang) * dist;
  return `<circle r="1.8" fill="${i % 2 ? C.lime : '#f6ffc2'}" opacity="0"><animateTransform attributeName="transform" type="translate" dur="${D}s" repeatCount="indefinite" calcMode="spline" values="${num(sx)} ${num(sy)};${num(sx)} ${num(sy)};${num(mx)} ${num(my)};${num(mx)} ${num(my)}" keyTimes="0;${(a / D).toFixed(5)};${(b / D).toFixed(5)};1" keySplines="0 0 1 1;.6 0 .9 .6;0 0 1 1"/>${kf('opacity', [[0, 0], [a - 0.001, 0], [a + 0.1, 1], [b, 1], [b + 0.01, 0], [D, 0]])}</circle>`;
}).join('\n');
const orb = `<circle cx="${num(mx)}" cy="${num(my)}" r="0" fill="url(#orbG)">${kf('r', [[0, 0], [CHARGE0, 0], [FIRE0 - 0.05, 16], [FIRE0 + 0.15, 26], [FIRE0 + FIRE_LEN, 20], [FIRE0 + FIRE_LEN + 0.4, 0], [D, 0]])}</circle>`;
const rings = [0, 0.18, 0.36].map((dl, k) => `<circle cx="${num(mx)}" cy="${num(my)}" r="4" fill="none" stroke="${k ? C.lime : '#f6ffc2'}" stroke-width="${3 - k}" opacity="0">${kf('r', [[0, 4], [FIRE0 + dl, 4], [FIRE0 + dl + 0.6, 70 + k * 30], [D, 70 + k * 30]])}${kf('opacity', [[0, 0], [FIRE0 + dl - 0.001, 0], [FIRE0 + dl, 0.9], [FIRE0 + dl + 0.6, 0], [D, 0]])}</circle>`).join('\n');
const sparks = Array.from({ length: 40 }, (_, i) => {
  const a = FIRE0 + 0.1 + (i / 40) * (FIRE_LEN - 0.3), b = a + 0.8 + rnd() * 0.6;
  const x1 = mx - 80 - rnd() * (REACH - 80), y1 = my + (rnd() * 2 - 1) * 80 - 12;
  const sz = num(1.5 + rnd() * 2);
  return `<rect width="${sz}" height="${sz}" fill="${i % 3 ? C.lime : '#f6ffc2'}" opacity="0"><animateTransform attributeName="transform" type="translate" dur="${D}s" repeatCount="indefinite" calcMode="spline" values="${num(mx)} ${num(my)};${num(mx)} ${num(my)};${num(x1)} ${num(y1)};${num(x1)} ${num(y1)}" keyTimes="0;${(a / D).toFixed(5)};${(b / D).toFixed(5)};1" keySplines="0 0 1 1;.2 .6 .3 1;0 0 1 1"/>${kf('opacity', [[0, 0], [a - 0.001, 0], [a + 0.08, 1], [b, 0], [D, 0]])}</rect>`;
}).join('\n');
// embers float up off the scorched grid after the flame passes
const embers = Array.from({ length: 36 }, (_, i) => {
  const x0 = rnd() * (W * p), y0 = rnd() * 7 * p;
  const a = FIRE0 + 0.3 + ((mx - x0) / (mx + 30)) * 0.8 + rnd() * 1.2, b = a + 1.4 + rnd() * 1.2;
  const dx = (rnd() * 2 - 1) * 14, rise = 40 + rnd() * 60;
  return `<circle r="${num(0.8 + rnd() * 1.2)}" fill="${i % 4 ? C.lime : '#f6ffc2'}" opacity="0"><animateTransform attributeName="transform" type="translate" dur="${D}s" repeatCount="indefinite" values="${num(x0)} ${num(y0)};${num(x0)} ${num(y0)};${num(x0 + dx)} ${num(y0 - rise * 0.5)};${num(x0 - dx * 0.5)} ${num(y0 - rise)};${num(x0 - dx * 0.5)} ${num(y0 - rise)}" keyTimes="0;${(a / D).toFixed(5)};${(((a + b) / 2) / D).toFixed(5)};${(b / D).toFixed(5)};1"/>${kf('opacity', [[0, 0], [a - 0.001, 0], [a + 0.15, 0.95], [b, 0], [D, 0]])}</circle>`;
}).join('\n');
// smoke curling up behind the flames
const smoke = Array.from({ length: 22 }, (_, i) => {
  const x0 = mx - 60 - rnd() * (REACH - 60), y0 = my + (rnd() * 2 - 1) * 30;
  const a = FIRE0 + 0.5 + (i / 22) * FIRE_LEN, b = a + 2.2;
  return `<circle cx="${num(x0)}" cy="${num(y0)}" r="6" fill="#2b2f1e" opacity="0"><animateTransform attributeName="transform" type="translate" dur="${D}s" repeatCount="indefinite" values="0 0;0 0;${num((rnd() * 2 - 1) * 12)} -60;${num((rnd() * 2 - 1) * 12)} -60" keyTimes="0;${(a / D).toFixed(5)};${(b / D).toFixed(5)};1"/>${kf('r', [[0, 6], [a, 6], [b, 22], [D, 22]])}${kf('opacity', [[0, 0], [a - 0.001, 0], [a + 0.4, 0.55], [b, 0], [D, 0]])}</circle>`;
}).join('\n');
const glowFire = `<ellipse cx="${num(mx / 2)}" cy="${num(my)}" rx="${num(mx / 2 + 60)}" ry="90" fill="url(#fireGlow)" opacity="0">${kf('opacity', [[0, 0], [FIRE0, 0], [FIRE0 + 0.2, 1], [FIRE0 + FIRE_LEN - 0.4, 0.85], [FIRE0 + FIRE_LEN + 0.6, 0], [D, 0]])}</ellipse>`;
const puffs = `${outer}\n${tongues}\n${core}`;
// camera shake while the breath is at full blast
const shakeT = [0, FIRE0 - 0.01];
const shakeV = ['0 0', '0 0'];
for (let t = FIRE0, k = 0; t < FIRE0 + 1.2; t += 0.06, k++) {
  const amp = 3.2 * (1 - (t - FIRE0) / 1.2);
  shakeT.push(t); shakeV.push(`${num(Math.sin(k * 2.3) * amp)} ${num(Math.cos(k * 3.1) * amp)}`);
}
shakeT.push(FIRE0 + 1.25, D); shakeV.push('0 0', '0 0');
const shake = `<animateTransform attributeName="transform" type="translate" dur="${D}s" repeatCount="indefinite" values="${shakeV.join(';')}" keyTimes="${shakeT.map((t) => (t / D).toFixed(5)).join(';')}"/>`;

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
const tiles = [['TOTAL', total, C.lime]];
const tw = 210, tg = 16;
const tileSvg = tiles.map(([label, val, col], i) => {
  const x = 24 + i * (tw + tg), dl = 0.3 + i * 0.2;
  return `<g class="up" style="animation-delay:${dl}s"><rect x="${x}" y="${top}" width="${tw}" height="92" fill="${C.ink}" stroke="${C.line}"/>
<rect x="${x}" y="${top}" width="0" height="4" fill="${col}"><animate attributeName="width" from="0" to="${tw}" dur=".9s" begin="${dl + 0.2}s" fill="freeze"/></rect>
<text x="${x + 16}" y="${top + 28}" class="m" font-size="11.5" fill="${C.muted}">${label}</text>
<text x="${x + 16}" y="${top + 74}" class="d" font-size="52" fill="${col}">${val}</text>
<circle cx="${x + tw - 18}" cy="${top + 26}" r="4" fill="${col}"><animate attributeName="opacity" values="1;.2;1" dur="2s" begin="${i * 0.5}s" repeatCount="indefinite"/></circle></g>`;
}).join('\n');
const bx0 = 24 + tiles.length * (tw + tg) + 6, bw = 900 - 24 - bx0, bh = 92, step = bw / weekly.length;
const bars = weekly.map((v, i) => {
  const h = Math.max(3, Math.round((v / maxW) * (bh - 26))), x = bx0 + i * step + 1;
  return `<rect x="${x.toFixed(1)}" y="${top + bh - h}" width="${(step - 3).toFixed(1)}" height="${h}" fill="${C.lime}" opacity=".85"><animate attributeName="height" from="0" to="${h}" dur=".6s" begin="${(0.6 + i * 0.04).toFixed(2)}s" fill="freeze"/><animate attributeName="y" from="${top + bh}" to="${top + bh - h}" dur=".6s" begin="${(0.6 + i * 0.04).toFixed(2)}s" fill="freeze"/><animate attributeName="fill" values="${C.lime};${C.paper};${C.lime};${C.lime}" keyTimes="0;.06;.12;1" dur="5s" begin="${(2.4 + i * 0.05).toFixed(2)}s" repeatCount="indefinite"/></rect>`;
}).join('\n');
const H = top + bh + 24;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${H}" viewBox="0 0 900 ${H}" role="img" aria-label="Contributions: ${total} in the last year. An animated dragon eats the contribution graph and then breathes fire over it.">
<style>${fonts}
.d{font-family:'BSD','Big Shoulders Display',Impact,sans-serif;font-weight:700;text-transform:uppercase}
.m{font-family:'JBM','JetBrains Mono',Consolas,monospace;font-weight:500}
.up{animation:u .7s cubic-bezier(.2,.8,.2,1) both}@keyframes u{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
.glow{animation:g 3.5s ease-in-out infinite}@keyframes g{0%,100%{opacity:.35}50%{opacity:.9}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<defs><radialGradient id="gl"><stop offset="0" stop-color="${C.lime}" stop-opacity=".28"/><stop offset="1" stop-color="${C.lime}" stop-opacity="0"/></radialGradient>
<radialGradient id="fireGlow"><stop offset="0" stop-color="${C.lime}" stop-opacity=".32"/><stop offset=".6" stop-color="${C.lime}" stop-opacity=".1"/><stop offset="1" stop-color="${C.lime}" stop-opacity="0"/></radialGradient>
<filter id="fb" filterUnits="userSpaceOnUse" x="-80" y="-120" width="1000" height="340"><feGaussianBlur in="SourceGraphic" stdDeviation="5" result="bl"/><feColorMatrix in="bl" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 10 -3" result="goo"/><feTurbulence type="fractalNoise" baseFrequency=".05 .14" numOctaves="2" seed="3" result="n"/><feDisplacementMap in="goo" in2="n" scale="9" xChannelSelector="R" yChannelSelector="G" result="w"/><feGaussianBlur in="w" stdDeviation="8" result="halo"/><feMerge><feMergeNode in="halo"/><feMergeNode in="w"/></feMerge></filter>
<linearGradient id="beamG" x1="1" x2="0"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".25" stop-color="#f6ffc2" stop-opacity=".8"/><stop offset=".6" stop-color="${C.lime}" stop-opacity=".45"/><stop offset="1" stop-color="${C.lime}" stop-opacity="0"/></linearGradient>
<linearGradient id="beamCore" x1="1" x2="0"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#f6ffc2" stop-opacity=".7"/><stop offset="1" stop-color="#f6ffc2" stop-opacity="0"/></linearGradient>
<radialGradient id="orbG"><stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#f6ffc2"/><stop offset=".6" stop-color="${C.lime}" stop-opacity=".6"/><stop offset="1" stop-color="${C.lime}" stop-opacity="0"/></radialGradient>
<filter id="smk" filterUnits="userSpaceOnUse" x="-80" y="-160" width="1000" height="380"><feGaussianBlur stdDeviation="5"/></filter>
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
<g>${shake}<g transform="translate(${gx} ${gy})">
${cells.join('\n')}
${eatFlash.join('\n')}
${glowFire}
<g filter="url(#smk)">${smoke}</g>
${inhale}
<g filter="url(#fb)">${beam}
${puffs}</g>
${orb}
${rings}
${sparks}
${embers}
<g opacity="0">${dragonVis}
<g filter="url(#rim)">${dragon}</g>
</g>
</g></g>
${tileSvg}
<text x="${bx0}" y="${top - 8}" class="m" font-size="11" fill="${C.muted}">WEEKLY ACTIVITY · 52 WEEKS</text>
${bars}
</g>
<rect x=".5" y=".5" width="899" height="${H - 1}" rx="14" fill="none" stroke="${C.line}"/>
</svg>`;
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/contributions.svg', svg);
console.log({ total, weeks: W, L: Math.round(L), bytes: svg.length, lastDown });
