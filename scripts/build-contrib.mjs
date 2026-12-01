// Builds dist/contributions.svg: a branded panel that wraps the snk snake with live stats.
// Env: GH_TOKEN (read), GH_USER. Reads dist/github-snake-dark.svg (made by Platane/snk).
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
    query: `query($u:String!){user(login:$u){contributionsCollection{restrictedContributionsCount contributionCalendar{totalContributions weeks{contributionDays{contributionCount date}}}} repositories(privacy:PUBLIC){totalCount}}}`,
    variables: { u: user },
  }),
});
const json = await res.json();
if (!json.data?.user) throw new Error('GraphQL failed: ' + JSON.stringify(json).slice(0, 300));
const cc = json.data.user.contributionsCollection;
const days = cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
const total = cc.contributionCalendar.totalContributions;
const active = days.filter((d) => d.contributionCount > 0).length;
let longest = 0, cur = 0;
for (const d of days) { cur = d.contributionCount > 0 ? cur + 1 : 0; longest = Math.max(longest, cur); }
const weeks = cc.contributionCalendar.weeks.map((w) => w.contributionDays.reduce((a, d) => a + d.contributionCount, 0)).slice(-26);
const maxW = Math.max(1, ...weeks);

const b64 = (f) => fs.readFileSync(path.join(here, 'fonts', f)).toString('base64');
const fonts = `@font-face{font-family:'BSD';font-weight:700;src:url(data:font/woff2;base64,${b64('big-shoulders-display-latin-700-normal.woff2')}) format('woff2')}
@font-face{font-family:'JBM';font-weight:500;src:url(data:font/woff2;base64,${b64('jetbrains-mono-latin-500-normal.woff2')}) format('woff2')}`;

const C = { ink: '#131310', ink2: '#2B2A25', lime: '#D3F23A', paper: '#F6F3EC', muted: '#A6A395', line: '#3a3b33', hot: '#ff8f78', cyan: '#7be0d0' };

// snake (nested as an inner <svg>)
let snake = fs.readFileSync('dist/github-snake-dark.svg', 'utf8').replace(/<\?xml[^>]*\?>/, '');
const vb = snake.match(/viewBox="([\d.\s-]+)"/)[1].split(/\s+/).map(Number);
const sw = 852, sh = Math.round((vb[3] / vb[2]) * sw);
snake = snake.replace(/<svg[^>]*>/, `<svg x="24" y="78" width="${sw}" height="${sh}" viewBox="${vb.join(' ')}" xmlns="http://www.w3.org/2000/svg">`);

const top = 78 + sh + 26;
const tiles = [
  ['TOTAL', total, C.lime],
  ['ACTIVE DAYS', active, C.cyan],
  ['LONGEST STREAK', longest, C.hot],
];
const tw = 210, tg = 16;
const tileSvg = tiles.map(([label, val, col], i) => {
  const x = 24 + i * (tw + tg), d = 0.3 + i * 0.2;
  return `<g class="up" style="animation-delay:${d}s"><rect x="${x}" y="${top}" width="${tw}" height="92" fill="${C.ink}" stroke="${C.line}"/>
<rect x="${x}" y="${top}" width="0" height="4" fill="${col}"><animate attributeName="width" from="0" to="${tw}" dur=".9s" begin="${d + 0.2}s" fill="freeze"/></rect>
<text x="${x + 16}" y="${top + 28}" class="m" font-size="11.5" fill="${C.muted}">${label}</text>
<text x="${x + 16}" y="${top + 74}" class="d" font-size="52" fill="${col}">${val}</text>
<circle cx="${x + tw - 18}" cy="${top + 26}" r="4" fill="${col}"><animate attributeName="opacity" values="1;.2;1" dur="2s" begin="${i * 0.5}s" repeatCount="indefinite"/></circle></g>`;
}).join('\n');

// weekly bars (last 26 weeks) with a travelling highlight
const bx0 = 24 + 3 * (tw + tg) + 6, bw = 900 - 24 - bx0, bh = 92;
const step = bw / weeks.length;
const bars = weeks.map((v, i) => {
  const h = Math.max(3, Math.round((v / maxW) * (bh - 26)));
  const x = bx0 + i * step + 1;
  return `<rect x="${x.toFixed(1)}" y="${top + bh - h}" width="${(step - 3).toFixed(1)}" height="${h}" fill="${C.lime}" opacity=".85"><animate attributeName="height" from="0" to="${h}" dur=".6s" begin="${(0.6 + i * 0.04).toFixed(2)}s" fill="freeze"/><animate attributeName="y" from="${top + bh}" to="${top + bh - h}" dur=".6s" begin="${(0.6 + i * 0.04).toFixed(2)}s" fill="freeze"/><animate attributeName="fill" values="${C.lime};${C.paper};${C.lime};${C.lime}" keyTimes="0;.06;.12;1" dur="5s" begin="${(2.4 + i * 0.09).toFixed(2)}s" repeatCount="indefinite"/></rect>`;
}).join('\n');
const H = top + bh + 24;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${H}" viewBox="0 0 900 ${H}" role="img" aria-label="Contributions: ${total} in the last year, ${active} active days, longest streak ${longest} days, with an animated snake over the contribution graph">
<style>${fonts}
.d{font-family:'BSD','Big Shoulders Display',Impact,sans-serif;font-weight:700;text-transform:uppercase}
.m{font-family:'JBM','JetBrains Mono',Consolas,monospace;font-weight:500}
.up{animation:u .7s cubic-bezier(.2,.8,.2,1) both}@keyframes u{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
.glow{animation:g 3.5s ease-in-out infinite}@keyframes g{0%,100%{opacity:.35}50%{opacity:.9}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<defs><radialGradient id="gl"><stop offset="0" stop-color="${C.lime}" stop-opacity=".28"/><stop offset="1" stop-color="${C.lime}" stop-opacity="0"/></radialGradient>
<clipPath id="card"><rect width="900" height="${H}" rx="14"/></clipPath></defs>
<g clip-path="url(#card)">
<rect width="900" height="${H}" fill="#0f0f0c"/>
<ellipse class="glow" cx="450" cy="${78 + sh / 2}" rx="460" ry="${sh}" fill="url(#gl)"/>
<g stroke="${C.ink2}" opacity=".5">${Array.from({ length: 19 }, (_, i) => `<line x1="${i * 50}" y1="0" x2="${i * 50}" y2="${H}"/>`).join('')}</g>
<rect x="0" y="-4" width="900" height="2" fill="${C.lime}" opacity=".2"><animate attributeName="y" values="-4;${H + 4}" dur="5s" repeatCount="indefinite"/></rect>
<rect x="24" y="30" width="0" height="4" fill="${C.lime}"><animate attributeName="width" from="0" to="64" dur=".8s" fill="freeze"/></rect>
<text x="24" y="68" class="d" font-size="40" fill="${C.paper}">Contributions</text>
<text x="876" y="62" text-anchor="end" class="m" font-size="12" fill="${C.muted}">LAST 12 MONTHS</text>
${snake}
${tileSvg}
<text x="${bx0}" y="${top - 8}" class="m" font-size="11" fill="${C.muted}">WEEKLY ACTIVITY · 26 WEEKS</text>
${bars}
</g>
<rect x=".5" y=".5" width="899" height="${H - 1}" rx="14" fill="none" stroke="${C.line}"/>
</svg>`;
fs.writeFileSync('dist/contributions.svg', svg);
console.log({ total, active, longest, weeks: weeks.length, bytes: svg.length });
