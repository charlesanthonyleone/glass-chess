import assert from 'node:assert/strict';
import {Chess,parseSq,sqName,P,N,B,R,Q,K,KNIGHT} from '../engine.js';
import {computeCaptureHorizons,computeBoardHorizons,visibleBands} from '../horizons.js';
import {GAMES} from '../games.js';

let checks=0;
function test(name,fn){fn();checks++;console.log('ok - '+name);}
const sq=parseSq;
function position(pieces,turn='w',ep='-'){
 const g=new Chess('8/8/8/8/8/8/8/8 '+turn+' - '+ep+' 0 1');
 for(const [name,p] of Object.entries(pieces))g.board[sq(name)]=p;
 return g;
}
function target(h,name){return h.targets.find(t=>t.square===sq(name));}
const knight=()=>position({d4:N,f5:-R,h6:-Q,c8:-B,a1:K,h8:-K});

test('blueprint knight shows gold, violet, and emerald capture horizons',()=>{
 const g=knight(),before=g.fen();
 const h=computeCaptureHorizons(g,sq('d4'));
 assert.deepEqual(h.counts,[1,1,1]);
 assert.equal(target(h,'f5').depth,1);
 assert.equal(target(h,'h6').depth,2);
 assert.deepEqual(target(h,'h6').path.map(sqName),['d4','f5','h6']);
 assert.equal(target(h,'c8').depth,3);
 const path=target(h,'c8').path;
 assert.equal(path.length,4);
 assert.equal(sqName(path[0]),'d4');assert.equal(sqName(path[3]),'c8');
 for(let i=1;i<path.length;i++)assert(KNIGHT[path[i-1]].includes(path[i]));
 const documented=['d4','c6','a7','c8'].map(sq);
 for(let i=1;i<documented.length;i++)assert(KNIGHT[documented[i-1]].includes(documented[i]));
 assert.equal(g.fen(),before);
});
test('shortest horizon is retained once per target and depth is bounded',()=>{
 const g=position({a1:R,a5:-P,b5:-N});
 const h=computeCaptureHorizons(g,sq('a1'));
 assert.equal(h.targets.length,2);
 assert.equal(target(h,'a5').depth,1);
 assert.equal(target(h,'b5').depth,2);
 assert.deepEqual(computeCaptureHorizons(g,sq('a1'),1).counts,[1,0,0]);
 assert.deepEqual(computeCaptureHorizons(g,sq('a1'),0).counts,[0,0,0]);
 assert.deepEqual(computeCaptureHorizons(g,sq('h8')).targets,[]);
});
test('pins and checks restrict the first move of the side to move',()=>{
 const pinned=position({e1:K,e2:N,e8:-R,d4:-P,a8:-K});
 const h=computeCaptureHorizons(pinned,sq('e2'));
 assert.equal(h.targets.length,0);
 pinned.turn=-1;
 assert.equal(target(computeCaptureHorizons(pinned,sq('e2')),'d4').depth,1);

 const checked=position({e1:K,e8:-R,a1:R,a7:-P,h8:-K});
 assert.equal(computeCaptureHorizons(checked,sq('a1')).targets.length,0);
 assert.equal(target(computeCaptureHorizons(checked,sq('e1')),'e8'),undefined);
});
test('opponent uses piece geometry and defended targets are marked',()=>{
 const g=knight();
 const h=computeBoardHorizons(g);
 assert.equal(target(h.pieces[sq('f5')],'d4').depth,2);
 assert.equal(target(h.pieces[sq('d4')],'f5').defended,true);
 assert.equal(target(h.pieces[sq('d4')],'h6').defended,false);
 assert.equal(h.threats[sq('h6')][0].depth,2);
});
test('friendly pieces block landing and sliding; captured enemies open later lines',()=>{
 const blocked=position({a1:R,a3:P,a5:-P});
 const detour=target(computeCaptureHorizons(blocked,sq('a1')),'a5');
 assert.equal(detour.depth,3);
 assert(!detour.path.includes(sq('a3')));
 assert.equal(computeCaptureHorizons(blocked,sq('a1'),1).targets.length,0);
 const chain=position({a1:R,a3:-P,a5:-P});
 const h=computeCaptureHorizons(chain,sq('a1'));
 assert.equal(target(h,'a3').depth,1);
 assert.equal(target(h,'a5').depth,2);
 assert.deepEqual(target(h,'a5').path.map(sqName),['a1','a3','a5']);
 const king=position({a1:R,a3:-K,a5:-P});
 const around=computeCaptureHorizons(king,sq('a1'));
 assert.equal(target(around,'a3'),undefined);
 assert.equal(target(around,'a5').depth,3);
 assert(!target(around,'a5').path.includes(sq('a3')));
});
test('pawns capture diagonally, take en passant only initially, and stop at promotion',()=>{
 const g=new Chess('7k/8/8/3pP3/8/8/8/K7 w - d6 0 1');
 const h=computeCaptureHorizons(g,sq('e5'));
 assert.equal(target(h,'d5').depth,1);
 assert.equal(target(h,'d5').landing,sq('d6'));
 const p=position({e2:P,e3:-P,d3:-N,c4:-B});
 const ph=computeCaptureHorizons(p,sq('e2'));
 assert.equal(target(ph,'e3'),undefined);
 assert.equal(target(ph,'d3').depth,1);
 assert.equal(target(ph,'c4').depth,2);
 const black=position({e7:-P,d6:N,c5:B},'b');
 const bh=computeCaptureHorizons(black,sq('e7'));
 assert.equal(target(bh,'d6').depth,1);
 assert.equal(target(bh,'c5').depth,2);
 const promo=position({a7:P,b8:-N,h8:-Q});
 const pr=computeCaptureHorizons(promo,sq('a7'));
 assert.equal(target(pr,'b8').depth,1);
 assert.equal(target(pr,'h8'),undefined);
 assert(pr.promotions.length>0);
});
test('all piece types follow their movement geometry',()=>{
 const cases=[
  [B,'d4','f6',1],[R,'d4','d7',1],[Q,'d4','a7',1],
  [K,'d4','e5',1],[K,'d4','g4',3],[B,'d4','d5',0]
 ];
 for(const [t,a,b,d] of cases){
   const h=computeCaptureHorizons(position({[a]:t,[b]:-P}),sq(a));
   assert.equal(target(h,b)?.depth||0,d);
 }
});
test('display caps arcs at six earliest targets',()=>{
 const g=position({d4:Q,d5:-P,d6:-P,e4:-P,c4:-P,a4:-P,h4:-P,a1:-P,h8:-P,b7:-P});
 const h=computeCaptureHorizons(g,sq('d4'));
 const v=visibleBands(h);
 assert.equal(v.arcs.length,6);
 assert.equal(v.overflow,h.targets.length-6);
 assert.deepEqual(v.arcs,h.targets.slice(0,6));
});
test('full-board recalculation stays below three milliseconds',()=>{
 const positions=[];
 for(const game of GAMES){
   const g=new Chess();
   for(const san of game.list){positions.push(g.clone());g.make(g.findSAN(san));}
 }
 for(const g of positions.slice(0,15))computeBoardHorizons(g);
 const times=positions.map(g=>{const a=performance.now();computeBoardHorizons(g);return performance.now()-a;}).sort((a,b)=>a-b);
 const median=times[Math.floor(times.length/2)];
 console.log('  horizon median '+median.toFixed(3)+' ms; maximum '+times.at(-1).toFixed(3)+' ms');
 assert(median<3);
 assert(times[Math.floor(times.length*.95)]<3);
});
console.log(checks+' tests passed');
