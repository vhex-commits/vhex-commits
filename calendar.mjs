import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const res = await fetch('https://github.com/users/vhex-commits/contributions');
if (!res.ok) throw Error('Calendar request failed ' + res.status);
const days = [...(await res.text()).matchAll(/<td\b[^>]*data-date="([\d-]+)"[^>]*data-level="([0-4])"/g)]
  .map(([,date, level]) => [Date.parse(date), Number(level)]).sort(([a],[b]) => a-b);
assert(days.length >= 360 && days.length <= 371);
const cells = new Map();
const start = new Date(days[0][0]).getUTCDay();
days.forEach(([date,level], i) => {
  assert.equal(date, days[0][0] + i*86400000);
  cells.set([Math.floor((i+start)/7),(i+start)%7].join(),level);
});
const cols = Math.ceil((days.length+start)/7);
const logo = [
  '10001 11111 10001',
  '10001 10000 01010',
  '11111 11110 00100',
  '10001 10000 01010',
  '10001 11111 10001'
];
// Start at the newest week. Return below the grid to avoid crossing the tail.
const route = [];
for (let y=0;y<7;y++) {
  for(let i=0;i<cols;i++) route.push([y%2 ? i : cols-1-i,y]);
}
for(let x=0;x<=cols;x++) route.push([x,7]);
for(let y=6;y>=0;y--) route.push([cols,y]);
const pct = i => (100*i/route.length).toFixed(4)+'%';
const step = 0.067;
const duration = (route.length*step).toFixed(3);
const move = ([x,y]) => 'translate('+(x*16+9)+'px,'+(y*16+9)+'px)';
let css = `
.empty{fill:#e9e7ec}.mark{fill:#c5adc0}
@media(prefers-color-scheme:dark){.empty{fill:#22242e}.mark{fill:#59364f}}
@media(prefers-reduced-motion:no-preference){
.body{animation:run ${duration}s linear infinite}
@keyframes run{${[...route,route[0]].map((p,i)=>pct(i)+'{transform:'+move(p)+'}').join('')}}
`;
let tiles = '', snake = '';
const levels = ['','#ff9ece','#ff73b8','#f54296','#db166d'];
route.forEach(([x,y],i)=>{
  const level = cells.get([x,y].join());
  if(level===undefined) return;
  const mark = logo[y-1]?.[x-Math.floor((cols-17)/2)]==='1';
  const rect = '<rect x="'+(x*16+9)+'" y="'+(y*16+9)+'" width="12" height="12" rx="3"';
  tiles += rect+' class="'+(mark?'mark':'empty')+'"/>';
  if(level){
    tiles += rect+' fill="'+levels[level]+'" class="d'+i+'"/>';
    css += '.d'+i+'{animation:e'+i+' '+duration+'s linear infinite}@keyframes e'+i+'{'+pct(i)+',100%{opacity:1}'+pct(i+1)+',97%{opacity:0}}';
  }
});
for(let i=10;i>=0;i--){
  const s = 14-i*.7;
  snake += `<g class="body" style="transform:${move(route[30-i])};animation-delay:${i*step-duration}s"><rect x="${6-s/2}" y="${6-s/2}" width="${s}" height="${s}" rx="4" fill="hsl(330,100%,${56+i*2.4}%)"/>${i?'':'<circle cx="4" cy="4" r="1.5"/><circle cx="8" cy="8" r="1.5"/>'}</g>`;
}
const w = (cols+1)*16+14;
writeFileSync('snake.svg',`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="142" viewBox="0 0 ${w} 142"><style>${css}}</style>${tiles}${snake}</svg>\n`);
console.log(days.length, 'days;',days.filter(d=>d[1]).length,'active');
