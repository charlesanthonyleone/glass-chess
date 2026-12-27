import assert from 'node:assert/strict';
import {Chess,perft,parseSq,Q,N} from '../engine.js';
import {GAMES} from '../games.js';
import {chooseMove} from '../ai.js';
import {analyze} from '../analysis.js';

let checks=0;
function test(name,fn){fn();checks++;console.log('ok - '+name);}
function play(g,...sans){for(const s of sans){const m=g.findSAN(s);assert(m,'Illegal move '+s+' in '+g.fen());g.make(m);}return g;}
const sq=parseSq;

test('initial perft',()=>{
 const g=new Chess();
 assert.equal(perft(g,1),20);assert.equal(perft(g,2),400);assert.equal(perft(g,3),8902);assert.equal(perft(g,4),197281);
});
test('Kiwipete perft: castling, pins, captures',()=>{
 const g=new Chess('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
 assert.equal(perft(g,1),48);assert.equal(perft(g,2),2039);assert.equal(perft(g,3),97862);
});
test('endgame and en-passant perft positions',()=>{
 assert.equal(perft(new Chess('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'),3),2812);
 assert.equal(perft(new Chess('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'),3),9467);
 assert.equal(perft(new Chess('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8'),3),62379);
});
test('en passant and horizontal exposure',()=>{
 const g=play(new Chess(),'e4','a6','e5','d5','exd6');
 assert.equal(g.board[sq('d5')],0);assert.equal(g.board[sq('d6')],1);
 const pinned=new Chess('8/8/8/k2pP2R/8/8/8/7K b - - 0 1');
 // Separate position: black king on h5, white rook on a5.
 const p=new Chess('8/8/8/K2pP2r/8/8/8/7k w - d6 0 1');
 assert(!p.legal().some(m=>m.flag===2));
 const legal=new Chess('8/8/8/3pP3/8/8/8/K6k w - d6 0 1');
 assert(legal.legal().some(m=>m.flag===2));
});
test('castling restrictions',()=>{
 const g=new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
 assert(g.findSAN('O-O'));assert(g.findSAN('O-O-O'));
 const c=play(g.clone(),'O-O-O');assert.equal(c.board[sq('d1')],4);assert.equal(c.board[sq('a1')],0);
 const attacked=new Chess('r3k2r/8/8/8/8/8/5r2/R3K2R w KQkq - 0 1');
 assert(!attacked.findSAN('O-O'));
 const bAttacked=new Chess('1r2k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
 assert(bAttacked.findSAN('O-O-O'));
});
test('four promotion choices',()=>{
 const g=new Chess('7k/P7/8/8/8/8/8/K7 w - - 0 1');
 assert.deepEqual(g.legal().filter(m=>m.from===sq('a7')).map(m=>m.promotion).sort(),[2,3,4,5]);
});
test('terminal positions',()=>{
 assert.equal(play(new Chess(),'f3','e5','g4','Qh4#').status().type,'checkmate');
 assert.equal(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').status().type,'stalemate');
 assert.equal(new Chess('7k/8/8/8/8/8/8/KB6 w - - 0 1').status().type,'insufficient');
 assert.equal(new Chess('7k/8/8/8/8/8/R7/K7 w - - 100 1').status().type,'fifty');
 const g=new Chess(),keys=[g.key()];
 for(const s of ['Nf3','Nf6','Ng1','Ng8','Nf3','Nf6','Ng1','Ng8']){play(g,s);keys.push(g.key());}
 assert.equal(g.status(keys).type,'repetition');
});
test('make and unmake restore FEN',()=>{
 const g=new Chess('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
 const f=g.fen();
 for(const m of g.legal()){g.make(m);g.unmake(m);assert.equal(g.fen(),f);}
});
for(const game of GAMES)test(game.title+' is legal through checkmate',()=>{
 const g=new Chess();
 for(const san of game.list){
   const m=g.findSAN(san);assert(m,game.title+': '+san);
   assert.equal(g.san(m),san);g.make(m);
 }
 assert.equal(g.status().type,'checkmate');assert.equal(g.status().winner,1);
});
test('AI finds mate and captures hanging queen',()=>{
 const mate=new Chess('7k/8/5KQ1/8/8/8/8/8 w - - 0 1');
 for(const level of ['casual','club','ruthless']){
   const r=chooseMove(mate.fen(),level);
   const g=mate.clone();const m=g.legal().find(m=>m.from===r.from&&m.to===r.to&&m.promotion===r.promotion);
   assert(m);g.make(m);assert.equal(g.status().type,'checkmate');
 }
 const g=new Chess('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1');
 const r=chooseMove('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1','club');
 assert.equal(r.to,sq('d5'));
});
test('x-ray detects absolute pin',()=>{
 const a=analyze(new Chess('4k3/8/8/4n3/8/8/8/K3R3 w - - 0 1'));
 assert(a.pins.has(sq('e5')));
});
console.log(checks+' tests passed');
