import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const res = await fetch('https://github.com/users/vhex-commits/contributions');
if (!res.ok) throw Error('Calendar request failed ' + res.status);
const days = [...(await res.text()).matchAll(/<td\b[^>]*data-date="([\d-]+)"[^>]*data-level="([0-4])"/g)]
  .map(([, date, level]) => ({ time: Date.parse(date), level: Number(level) }))
  .sort((a, b) => a.time - b.time);
assert(days.length >= 360 && days.length <= 371);

const DAY = 86400000, ROWS = 7, CELL = 16, TOP = 22, BODY = 11;
const firstRow = new Date(days[0].time).getUTCDay();
const cols = Math.ceil((days.length + firstRow) / ROWS);
const key = (x, y) => x + ',' + y;
const cells = new Map();
days.forEach((day, i) => {
  assert.equal(day.time, days[0].time + i * DAY);
  const x = Math.floor((i + firstRow) / ROWS), y = (i + firstRow) % ROWS;
  cells.set(key(x, y), { ...day, x, y });
});

// Shortest way to each reachable cell that does not run through the snake's own body.
function explore(from, blocked) {
  const seen = new Map([[key(...from), null]]), queue = [from];
  for (const [x, y] of queue) {
    for (const [dx, dy] of [[1, 0], [0, 1], [0, -1], [-1, 0]]) {
      const nx = x + dx, ny = y + dy, id = key(nx, ny);
      if (nx < 0 || nx >= cols || ny < 0 || ny >= ROWS || seen.has(id) || blocked.has(id)) continue;
      seen.set(id, [x, y]);
      queue.push([nx, ny]);
    }
  }
  return seen;
}
function pathTo(seen, x, y) {
  const path = [];
  for (let p = [x, y]; seen.get(key(...p)); p = seen.get(key(...p))) path.unshift(p);
  return path;
}

const logo = ['10001 11111 10001', '10001 10000 01010', '11111 11110 00100', '10001 10000 01010', '10001 11111 10001'];
const left = Math.floor((cols - 17) / 2);
const marks = [];
for (let x = 0; x < 17; x++) for (let y = 0; y < 5; y++) if (logo[y][x] === '1') marks.push([x + left, y + 1]);

const route = [];
for (let x = -BODY - 2; x <= 0; x++) route.push([x, 3]);
// The wordmark is on the menu too, so a quiet year still gives the snake a full route.
const food = new Map(marks.map(([x, y]) => [key(x, y), { x, y }]));
for (const [id, c] of cells) if (c.level) food.set(id, c);
const eaten = new Map();
const visit = p => {
  route.push(p);
  if (food.delete(key(...p))) eaten.set(key(...p), route.length - 1);
};
if (food.delete(key(0, 3))) eaten.set(key(0, 3), route.length - 1);
while (food.size) {
  const head = route.at(-1);
  let seen = explore(head, new Set(route.slice(-BODY, -1).map(p => key(...p))));
  if (![...food.keys()].some(id => seen.has(id))) seen = explore(head, new Set());
  let best;
  for (const [id, c] of food) {
    if (!seen.has(id)) continue;
    const path = pathTo(seen, c.x, c.y), score = path.length + c.x * 1.2;
    if (!best || score < best.score) best = { path, score };
  }
  best.path.forEach(visit);
}
const [endX, endY] = route.at(-1);
for (let x = endX + 1; x <= cols + BODY + 14; x++) route.push([x, endY]);

// Round the corners and keep the real distance to every cell, so tiles vanish under the head.
const at = ([x, y]) => [x * CELL + 15, y * CELL + TOP + 6];
const R = 7, half = (() => {
  let length = 0, px = -R, py = 0;
  for (let i = 1; i <= 50; i++) {
    const t = i / 100, x = -R * (1 - t) ** 2, y = R * t * t;
    length += Math.hypot(x - px, y - py); px = x; py = y;
  }
  return length;
})();
let line = 'M' + at(route[0]), total = 0;
const reach = [0];
let trim = 0;
for (let i = 1; i < route.length; i++) {
  const [ax, ay] = at(route[i - 1]), [bx, by] = at(route[i]), next = route[i + 1] && at(route[i + 1]);
  const turn = next && (bx - ax !== next[0] - bx || by - ay !== next[1] - by);
  const ux = Math.sign(bx - ax), uy = Math.sign(by - ay);
  total += trim ? half + CELL - R : CELL;
  if (turn && next[0] === ax && next[1] === ay) line += 'L' + [bx, by], trim = 0;
  else if (turn) {
    const vx = Math.sign(next[0] - bx), vy = Math.sign(next[1] - by);
    line += `L${bx - ux * R},${by - uy * R}Q${bx},${by} ${bx + vx * R},${by + vy * R}`;
    total += half - R;
    trim = 1;
  } else trim = 0, next || (line += 'L' + [bx, by]);
  reach.push(total);
}
const duration = Math.min(34, Math.max(18, route.length * .085)).toFixed(2);
const pct = n => (100 * n).toFixed(2) + '%';


const tile = (x, y, cls) => `<rect x="${x * CELL + 9}" y="${y * CELL + TOP}" width="12" height="12" rx="3" class="${cls}"/>`;
let base = '', lit = '', commits = '', frames = '';
for (const { x, y } of cells.values()) base += tile(x, y, 'empty');
marks.forEach(([x, y], i) => {
  const t = reach[eaten.get(key(x, y))] / total;
  base += tile(x, y, 'mark');
  lit += tile(x, y, 'lit m' + i);
  frames += `.m${i}{animation-name:m${i}}@keyframes m${i}{0%,${pct(t)}{opacity:0}${pct(t + .012)},95%{opacity:1}99%,100%{opacity:0}}`;
});
let active = 0;
for (const [id, i] of eaten) {
  const { x, y, level } = cells.get(id), t = reach[i] / total;
  if (!level) continue;
  active++;
  commits += tile(x, y, `l${level} c${i}`);
  frames += `.c${i}{animation-name:c${i}}@keyframes c${i}{0%,${pct(t - .002)}{opacity:1;transform:none}${pct(t + .004)},96%{opacity:0;transform:scale(.2)}99.5%,100%{opacity:1;transform:none}}`;
}

let months = '', lastX = -9;
for (const { x, y, time } of cells.values()) {
  const date = new Date(time);
  if (date.getUTCDate() > 7 || y || x - lastX < 3 || x > cols - 2) continue;
  months += `<text x="${x * CELL + 9}" y="12">${date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })}</text>`;
  lastX = x;
}

const LAYERS = 12;
let snake = '';
for (let i = 0; i < LAYERS; i++) {
  const p = i / (LAYERS - 1), length = (BODY * CELL * (1 - p * .9)).toFixed(1);
  snake += `<use href="#route" class="body" style="--l:${length}px" stroke-width="${(3 + 9 * Math.sqrt(p)).toFixed(1)}" stroke="hsl(239,${(28 + 34 * p).toFixed(0)}%,${(38 + 34 * p).toFixed(0)}%)"/>`;
}

const width = cols * CELL + 14, height = TOP + ROWS * CELL + 4;
const css = `
text{font:10px -apple-system,"Segoe UI",sans-serif;fill:#59636e}
.empty{fill:#e9edf1}.mark{fill:#c3cdd5}.lit{fill:#20262d}
.l1{fill:#d3d4f4}.l2{fill:#a6a8e2}.l3{fill:#6f71bd}.l4{fill:#43447a}
.body{fill:none;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:var(--l) ${Math.ceil(total * 2)}px}
.snake{display:none}
@media(prefers-color-scheme:dark){
text{fill:#8b949e}.empty{fill:#181a26}.mark{fill:#3b3f4e}.lit{fill:#eeeefa}
.l1{fill:#2b2c5c}.l2{fill:#43447a}.l3{fill:#6f71bd}.l4{fill:#a9abf5}}
@media(prefers-reduced-motion:no-preference){
.snake{display:inline}
.lit,[class*=" c"]{animation:${duration}s linear infinite;transform-box:fill-box;transform-origin:center}
.body{animation:slide ${duration}s linear infinite}
.head{offset-path:path("${line}");offset-rotate:auto;animation:lead ${duration}s linear infinite}
@keyframes slide{from{stroke-dashoffset:var(--l)}to{stroke-dashoffset:calc(var(--l) - ${total.toFixed(1)}px)}}
@keyframes lead{from{offset-distance:0%}to{offset-distance:100%}}
${frames}}`;
const head = '<g class="head"><rect x="-7" y="-7" width="15" height="14" rx="6" fill="#b4b6ff"/><circle cx="3.5" cy="-3" r="1.7" fill="#02030a"/><circle cx="3.5" cy="3" r="1.7" fill="#02030a"/></g>';
writeFileSync('hex-snake.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><style>${css}</style><defs><path id="route" d="${line}"/></defs>${months}${base}${lit}${commits}<g class="snake">${snake}${head}</g></svg>\n`);
console.log(days.length, 'days;', active, 'active;', route.length, 'steps;', duration + 's;', 'route length', total.toFixed(1));
