import assert from 'node:assert/strict';
import {Chess,parseSq,P,N,B,R,Q,K} from '../engine.js';
import {computeCaptureHorizons,computeBoardHorizons} from '../horizons.js';
import {Cognition,STORAGE_KEY,evaluateMove} from '../cognition.js';

let checks=0;
function test(name,fn){fn();checks++;console.log('ok - '+name);}
function seeded(seed=42){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function memory(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v))};}

test('adaptive assistance fades through every level and recovers after mistakes',()=>{
 const c=new Cognition(memory(),seeded());
 assert.equal(c.shadowOpacity(),1);
 for(const expected of [.7,.3,0,0])assert.equal(c.recordMove({accurate:true,piece:N}),expected);
 assert.equal(c.recordMove({accurate:false,piece:N}),.3);
 c.set('adaptive',false);
 assert.equal(c.recordMove({accurate:true,piece:N}),.3);
});
test('normal moves distinguish safe captures, missed captures, and unsafe moves',()=>{
 const g=new Chess('7k/8/8/3q4/8/8/8/K2R4 w - - 0 1');
 // Black queen is capturable by the rook; moving the king misses it.
 const h=computeBoardHorizons(g);
 const miss=g.legal().find(m=>m.from===parseSq('a1')&&m.to===parseSq('b1'));
 const take=g.legal().find(m=>m.from===parseSq('d1')&&m.to===parseSq('d5'));
 assert.equal(evaluateMove(g,miss,h).missed,true);
 assert.equal(evaluateMove(g,take,h).accurate,true);
 const start=new Chess();
 assert.equal(evaluateMove(start,start.findSAN('e4')).accurate,true);
});
test('every piece and mixed mode generate fresh, valid micro-boards',()=>{
 const storage=memory(),c=new Cognition(storage,seeded());
 const seen=new Set();
 for(const choice of [N,B,R,Q,P,K,'mixed']){
   for(let i=0;i<6;i++){
     const d=c.generateDrill(choice);
     assert(!seen.has(d.fen));seen.add(d.fen);
     if(choice!=='mixed')assert.equal(d.type,choice);
     const g=new Chess(d.fen),h=computeCaptureHorizons(g,d.start);
     assert.equal(Math.abs(g.board[d.start]),d.type);
     assert(h.targets.length>=2);
     const enemies=Array.from(g.board).filter(p=>p*d.color<0).length;
     assert(enemies>h.targets.length);
     assert.equal(d.flipped,d.color===-1);
   }
 }
 const restored=new Cognition(storage,seeded());
 assert(!seen.has(restored.generateDrill(N).fen));
});
test('drill feedback, mastery, and settings persist',()=>{
 const storage=memory(),c=new Cognition(storage,seeded());
 c.set('predict',true);c.set('stage',3);
 const d=c.generateDrill(N),g=new Chess(d.fen);
 const h=computeCaptureHorizons(g,d.start);
 const targets=h.targets.map(t=>t.square);
 const wrong=Array.from(g.board).findIndex((p,s)=>p*d.color<0&&!targets.includes(s));
 const r=c.submitDrill(d,[...targets.slice(1),wrong],3000);
 assert.deepEqual(r.missed,[targets[0]]);
 assert.deepEqual(r.wrong,[wrong]);
 assert.equal(r.hits.length,targets.length-1);
 assert.equal(r.perfect,false);
 assert(c.mastery(N)<100);
 const saved=new Cognition(storage,seeded());
 assert.equal(saved.settings.predict,true);
 assert.equal(saved.settings.stage,3);
 assert.equal(saved.data.drills,1);
 assert(saved.weakest(N).length>0);
 const d2=saved.generateDrill(N);
 const all=computeCaptureHorizons(new Chess(d2.fen),d2.start).targets.map(t=>t.square);
 assert.equal(saved.submitDrill(d2,all,2000).perfect,true);
 saved.reset();
 assert.equal(saved.data.drills,0);
 assert.equal(saved.settings.stage,3);
});
test('weak geometries bias future drills and return on a spaced schedule',()=>{
 let now=1000000;
 const c=new Cognition(memory(),seeded(9),()=>now);
 const key='N:backward:depth2';
 c.recordGeometry(key,false);
 assert.equal(c.data.weaknesses[key].dueAt,now+120000);
 const initial=c.weaknessWeight(key);
 now+=120001;
 assert(c.weaknessWeight(key)>initial);
 let focused=0;
 for(let i=0;i<12;i++)if(c.generateDrill(N).focus===key)focused++;
 assert(focused>=6,'focused drills: '+focused);
 c.recordGeometry(key,true);
 assert.equal(c.data.weaknesses[key].dueAt,now+600000);
});
test('paused tracking and unavailable or corrupt storage remain usable',()=>{
 const c=new Cognition({getItem(){return '{bad';},setItem(){throw new Error('blocked');}},seeded());
 const d=c.generateDrill(B);
 c.set('adaptive',false);
 c.submitDrill(d,[],1000,true);
 assert.equal(c.data.drills,0);
 c.set('adaptive',true);
 const r=c.submitDrill(c.generateDrill(B),[],5000,true);
 assert.equal(r.accuracy,0);
 assert.equal(r.timedOut,true);
 assert.equal(STORAGE_KEY,'glass-chess-cognition-v1');
});
console.log(checks+' tests passed');
