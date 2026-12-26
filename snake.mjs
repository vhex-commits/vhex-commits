import { writeFileSync } from 'node:fs';

const COLS = 53, ROWS = 7, CELL = 16, TOP = 3, BODY = 11;
const key = (x, y) => x + ',' + y;

// Shortest way to each reachable cell that does not run through the snake's own body.
function explore(from, blocked) {
  const seen = new Map([[key(...from), null]]), queue = [from];
  for (const [x, y] of queue) {
    for (const [dx, dy] of [[1, 0], [0, 1], [0, -1], [-1, 0]]) {
      const nx = x + dx, ny = y + dy, id = key(nx, ny);
      if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS || seen.has(id) || blocked.has(id)) continue;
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
const left = Math.floor((COLS - 17) / 2);
const marks = [];
for (let x = 0; x < 17; x++) for (let y = 0; y < 5; y++) if (logo[y][x] === '1') marks.push([x + left, y + 1]);

const route = [];
for (let x = -BODY - 2; x <= 0; x++) route.push([x, 3]);
const food = new Map(marks.map(([x, y]) => [key(x, y), { x, y }]));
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
for (let x = endX + 1; x <= COLS + BODY + 14; x++) route.push([x, endY]);

// Round the corners and keep the real distance to every cell, so tiles light up under the head.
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
const duration = (route.length * .09).toFixed(2);
const pct = n => (100 * n).toFixed(2) + '%';

const tile = (x, y, cls) => `<rect x="${x * CELL + 9}" y="${y * CELL + TOP}" width="12" height="12" rx="3" class="${cls}"/>`;
let base = '', lit = '', frames = '';
for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) base += tile(x, y, 'empty');
marks.forEach(([x, y], i) => {
  const t = reach[eaten.get(key(x, y))] / total;
  base += tile(x, y, 'mark');
  lit += tile(x, y, 'lit m' + i);
  frames += `.m${i}{animation-name:m${i}}@keyframes m${i}{0%,${pct(t)}{opacity:0}${pct(t + .012)},95%{opacity:1}99%,100%{opacity:0}}`;
});
const LAYERS = 12;
let snake = '';
for (let i = 0; i < LAYERS; i++) {
  const p = i / (LAYERS - 1), length = (BODY * CELL * (1 - p * .9)).toFixed(1);
  snake += `<use href="#route" class="body" style="--l:${length}px" stroke-width="${(3 + 9 * Math.sqrt(p)).toFixed(1)}" stroke="hsl(239,${(28 + 34 * p).toFixed(0)}%,${(38 + 34 * p).toFixed(0)}%)"/>`;
}

const width = COLS * CELL + 14, height = TOP * 2 + ROWS * CELL - 4;
const css = `
.empty{fill:#e9edf1}.mark{fill:#c3cdd5}.lit{fill:#20262d}
.body{fill:none;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:var(--l) ${Math.ceil(total * 2)}px}
.snake{display:none}
@media(prefers-color-scheme:dark){
.empty{fill:#181a26}.mark{fill:#3b3f4e}.lit{fill:#eeeefa}}
@media(prefers-reduced-motion:no-preference){
.snake{display:inline}
.lit{animation:${duration}s linear infinite}
.body{animation:slide ${duration}s linear infinite}
.head{offset-path:path("${line}");offset-rotate:auto;animation:lead ${duration}s linear infinite}
@keyframes slide{from{stroke-dashoffset:var(--l)}to{stroke-dashoffset:calc(var(--l) - ${total.toFixed(1)}px)}}
@keyframes lead{from{offset-distance:0%}to{offset-distance:100%}}
${frames}}`;
const head = '<g class="head"><rect x="-7" y="-7" width="15" height="14" rx="6" fill="#b4b6ff"/><circle cx="3.5" cy="-3" r="1.7" fill="#02030a"/><circle cx="3.5" cy="3" r="1.7" fill="#02030a"/></g>';
writeFileSync('snake.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><style>${css}</style><defs><path id="route" d="${line}"/></defs>${base}${lit}<g class="snake">${snake}${head}</g></svg>\n`);
console.log(route.length, 'steps;', duration + 's');
