// Glass Chess v2 — local cognitive profile, adaptive assistance, and procedural drills.
import {Chess,P,N,B,R,Q,K,VALUES,NAMES,LETTERS,parseSq} from './engine.js';
import {computeCaptureHorizons} from './horizons.js';

export const STORAGE_KEY='glass-chess-cognition-v1';
export const FADE_LEVELS=[1,.7,.3,0];
export const PIECE_TYPES=[N,B,R,Q,P,K];
export const STAGES={
 1:{name:'Full Prism',description:'Attack lasers and 1–3 move capture bands together.'},
 2:{name:'Piece Bands',description:'Lasers off. Read every capture horizon directly from the pieces.'},
 3:{name:'Shadow Pulse',description:'Bands fade as you play accurately, and return when you hesitate or miss a capture.'},
 4:{name:'Pure Crystal',description:'An unassisted glass board. Check the bands after a move if you wish.'}
};

function defaults(){
 const pieces={};
 for(const t of PIECE_TYPES)pieces[LETTERS[t]]={drills:0,correct:0,total:0,recent:[],level:0,baselineMs:0};
 return {version:1,settings:{stage:2,predict:false,postCheck:false,contrast:false,adaptive:true},
   shadow:{level:0,streak:0},pieces,weaknesses:{},events:[],seen:[],drills:0,streak:0,bestStreak:0};
}
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);

export function geometryOf(piece,start,target){
 const t=Math.abs(piece),c=piece>0?1:-1;
 const end=target.square;
 const forward=((start>>3)-(end>>3))*c;
 const direction=forward<0?'backward':forward>0?'forward':'sideways';
 const tags=[LETTERS[t]+':'+direction+':depth'+target.depth];
 if(target.captures>0)tags.push(LETTERS[t]+':chain:depth'+target.depth);
 if(target.depth>1&&(t===B||t===R||t===Q)){
   const a=target.path;
   for(let i=2;i<a.length;i++){
     const d1=[(a[i-1]&7)-(a[i-2]&7),(a[i-1]>>3)-(a[i-2]>>3)];
     const d2=[(a[i]&7)-(a[i-1]&7),(a[i]>>3)-(a[i-1]>>3)];
     if(d1[0]*d2[1]-d1[1]*d2[0]!==0){tags.push(LETTERS[t]+':turn:depth'+target.depth);break;}
   }
 }
 return tags;
}
export function geometryLabel(key){
 const [letter,kind,depth]=key.split(':');
 const t=LETTERS.indexOf(letter),name=NAMES[t]||'Piece';
 const d=depth?Number(depth.replace('depth','')):0;
 const move=d?d+'-move ':'';
 if(kind==='fork')return name+' multi-target forks';
 if(kind==='chain')return move+name.toLowerCase()+' capture chains';
 if(kind==='turn')return move+name.toLowerCase()+(t===B?' diagonal turns':' turns');
 if(kind==='distractor')return name+' unreachable targets';
 if(t===N)return move+kind+' knight jumps';
 return move+kind+' '+name.toLowerCase()+' captures';
}

function fenOf(board,color){
 const rows=[];
 for(let r=0;r<8;r++){
   let row='',empty=0;
   for(let f=0;f<8;f++){
     const p=board[r*8+f];
     if(!p){empty++;continue;}
     if(empty){row+=empty;empty=0;}
     const ch=LETTERS[Math.abs(p)];
     row+=p>0?ch:ch.toLowerCase();
   }
   if(empty)row+=empty;
   rows.push(row);
 }
 return rows.join('/')+' '+(color===1?'w':'b')+' - - 0 1';
}
function signature(fen){
 // Compact deterministic hash keeps the history of generated boards small.
 let a=2166136261,b=5381;
 for(let i=0;i<fen.length;i++){const x=fen.charCodeAt(i);a=Math.imul(a^x,16777619);b=Math.imul(b,33)^x;}
 return (a>>>0).toString(36)+(b>>>0).toString(36);
}

export class Cognition{
 constructor(storage=null,random=Math.random,now=()=>Date.now()){
   this.storage=storage;this.random=random;this.now=now;
   this.data=defaults();
   try{
     const saved=JSON.parse(storage?.getItem(STORAGE_KEY)||'null');
     if(obj(saved)&&saved.version===1){
       const d=this.data;
       if(obj(saved.settings)){
         for(const k of Object.keys(d.settings)){
           const v=saved.settings[k];
           if(k==='stage'){if([1,2,3,4].includes(v))d.settings.stage=v;}
           else if(typeof v==='boolean')d.settings[k]=v;
         }
       }
       if(obj(saved.shadow)&&Number.isInteger(saved.shadow.level)&&saved.shadow.level>=0&&saved.shadow.level<=3)
         d.shadow={level:saved.shadow.level,streak:Number(saved.shadow.streak)||0};
       if(obj(saved.pieces))for(const k of Object.keys(d.pieces)){
         const p=saved.pieces[k];
         if(obj(p))d.pieces[k]={...d.pieces[k],...p,recent:Array.isArray(p.recent)?p.recent.filter(x=>typeof x==='number').slice(-20):[]};
       }
       if(obj(saved.weaknesses))for(const [k,w] of Object.entries(saved.weaknesses)){
         if(/^[PNBRQK]:[a-z]+(?::depth[123])?$/.test(k)&&obj(w))d.weaknesses[k]=w;
       }
       if(Array.isArray(saved.events))d.events=saved.events.slice(-200);
       if(Array.isArray(saved.seen))d.seen=saved.seen.filter(x=>typeof x==='string');
       for(const k of ['drills','streak','bestStreak'])if(Number.isFinite(saved[k]))d[k]=saved[k];
     }
   }catch{}
   this.seen=new Set(this.data.seen);
   // Reviews left for the next session become due when a new session starts.
   for(const w of Object.values(this.data.weaknesses)){
     if(w.nextSession&&w.stage>=2){w.dueAt=Math.min(w.dueAt||Infinity,this.now());w.nextSession=false;}
   }
 }
 save(){
   try{this.storage?.setItem(STORAGE_KEY,JSON.stringify(this.data));}catch{}
 }
 get settings(){return this.data.settings;}
 set(key,value){this.data.settings[key]=value;this.save();}
 reset(){
   const settings={...this.data.settings};
   this.data=defaults();this.data.settings=settings;this.seen=new Set();this.save();
 }
 mastery(t){
   const p=this.data.pieces[LETTERS[t]];
   if(!p||!p.recent.length)return null;
   return Math.round(100*p.recent.reduce((a,b)=>a+b,0)/p.recent.length);
 }
 weaknessWeight(key){
   const w=this.data.weaknesses[key];
   if(!w)return 0;
   const misses=Number(w.misses)||0;
   if(misses<=0)return 0;
   const accuracy=((Number(w.hits)||0)+1)/((Number(w.hits)||0)+misses+2);
   const due=Number(w.dueAt)<=this.now()?2:1;
   return (1+Math.min(misses,5)*.6)*(1.5-accuracy)*due;
 }
 weakest(t=null){
   return Object.keys(this.data.weaknesses)
     .filter(k=>(!t||k[0]===LETTERS[t])&&this.weaknessWeight(k)>0)
     .sort((a,b)=>this.weaknessWeight(b)-this.weaknessWeight(a));
 }
 weighted(items,weight){
   let total=0;
   for(const x of items)total+=Math.max(0,weight(x));
   if(total<=0)return items[Math.floor(this.random()*items.length)];
   let r=this.random()*total;
   for(const x of items){r-=Math.max(0,weight(x));if(r<0)return x;}
   return items[items.length-1];
 }
 recordGeometry(key,correct){
   const all=this.data.weaknesses;
   let w=all[key];
   if(!w){
     if(correct)return;
     w=all[key]={misses:0,hits:0,stage:0,dueAt:0,nextSession:true};
   }
   const now=this.now();
   if(!correct){
     w.misses=(Number(w.misses)||0)+1;
     w.stage=0;w.dueAt=now+120000;w.nextSession=true;w.last=now;
   }else{
     w.hits=(Number(w.hits)||0)+1;
     if(now>=w.dueAt){
       w.stage=(Number(w.stage)||0)+1;
       if(w.stage===1)w.dueAt=now+600000;
       else if(w.stage===2){w.dueAt=now+86400000;w.nextSession=true;}
       else{w.dueAt=now+86400000;w.nextSession=false;}
     }
     // Repeated successful retrieval gradually resolves a weakness.
     if(w.hits>=3&&w.hits>=w.misses*2){delete all[key];}
   }
 }
 shadowOpacity(){return FADE_LEVELS[this.data.shadow.level]??1;}
 recordMove(evaluation){
   const d=this.data;
   if(!this.settings.adaptive)return this.shadowOpacity();
   if(evaluation.accurate){
     d.shadow.streak++;
     d.shadow.level=Math.min(3,d.shadow.level+1);
   }else{
     d.shadow.streak=0;
     d.shadow.level=Math.max(0,d.shadow.level-1);
   }
   const letter=LETTERS[Math.abs(evaluation.piece||0)];
   if(letter&&d.pieces[letter])d.pieces[letter].level=d.shadow.level;
   this.save();
   return this.shadowOpacity();
 }

 generateDrill(choice='mixed'){
   const rnd=this.random,int=n=>Math.floor(rnd()*n);
   let t=typeof choice==='number'?choice:PIECE_TYPES.find(x=>LETTERS[x]===choice);
   if(!t){
     t=this.weighted(PIECE_TYPES,x=>{
       const m=this.mastery(x);
       const weak=this.weakest(x).reduce((s,k)=>s+this.weaknessWeight(k),0);
       return 1+(m===null?.5:(100-m)/50)+Math.min(4,weak*.45);
     });
   }
   const weak=this.weakest(t);
   let focus=null;
   if(weak.length&&rnd()<.78)focus=this.weighted(weak,k=>this.weaknessWeight(k));

   let best=null,bestScore=-Infinity;
   for(let attempt=0;attempt<160;attempt++){
     const color=rnd()<.5?1:-1;
     const board=new Int8Array(64);
     let f=1+int(6),r=1+int(6);
     if(t===P){
       // Keep at least three forward ranks available before promotion.
       const rank=2+int(3);
       r=color===1?8-rank:rank-1;
       f=int(8);
     }
     const start=r*8+f;
     board[start]=t*color;
     const free=()=>{
       const a=[];for(let s=0;s<64;s++)if(!board[s])a.push(s);
       return a[int(a.length)];
     };
     const put=(s,c)=>{
       let type=1+int(c===color?4:5);
       if(type===P&&((s>>3)===0||(s>>3)===7))type=N;
       board[s]=c*type;
     };
     // Long-range pieces need a sheltered corner to create an unreachable target.
     if(t===R||t===Q){
       const corners=[0,7,56,63].filter(corner=>
         Math.abs((corner&7)-f)>1||Math.abs((corner>>3)-r)>1
       ).sort(()=>rnd()-.5);
       const count=rnd()<.3?2:1;
       for(const corner of corners.slice(0,count)){
         const cf=corner&7,cr=corner>>3;
         const df=cf===0?1:-1,dr=cr===0?1:-1;
         for(const [x,y] of [[cf+df,cr],[cf,cr+dr],[cf+df,cr+dr]])board[y*8+x]=color*(rnd()<.5?P:N);
         put(corner,-color);
       }
     }
     const friends=(t===R||t===Q)?int(2):1+int(3);
     for(let i=0;i<friends;i++){
       let s=free();
       // Prefer some blockers near the training piece so they affect its routes.
       if(rnd()<.65){
         const near=[];
         for(let x=0;x<64;x++)if(!board[x]&&Math.max(Math.abs((x&7)-f),Math.abs((x>>3)-r))<=2)near.push(x);
         if(near.length)s=near[int(near.length)];
       }
       put(s,color);
     }
     const existing=Array.from(board).filter(p=>p*color<0).length;
     const desired=[1,2,3];
     if(!existing)desired.push(0);
     const enemyCount=4+int(3);
     while(desired.length+existing<enemyCount)desired.push([1,2,3,0,0][int(5)]);
     for(let i=desired.length-1;i>0;i--){const j=int(i+1);[desired[i],desired[j]]=[desired[j],desired[i]];}

     for(const want of desired){
       const reach=computeCaptureHorizons(board,start,3,{reach:true}).reach;
       let options=[];
       for(let s=0;s<64;s++)if(!board[s]&&reach[s]===want)options.push(s);
       if(focus&&want>0&&options.length){
         const [,kind,depth]=focus.split(':');
         const preferred=options.filter(s=>{
           const forward=(r-(s>>3))*color;
           const dir=forward<0?'backward':forward>0?'forward':'sideways';
           if(depth&&Number(depth.slice(5))!==want)return false;
           if(['forward','backward','sideways'].includes(kind))return dir===kind;
           return true;
         });
         if(preferred.length&&rnd()<.8)options=preferred;
       }
       const s=options.length?options[int(options.length)]:free();
       put(s,-color);
     }
     const fen=fenOf(board,color),sig=signature(fen);
     if(this.seen.has(sig))continue;
     const game=new Chess(fen),h=computeCaptureHorizons(game,start);
     const enemies=[];
     for(let s=0;s<64;s++)if(board[s]*color<0)enemies.push(s);
     const distractors=enemies.filter(s=>!h.targets.some(x=>x.square===s));
     if(h.targets.length<2||!distractors.length)continue;
     const tags=drillTags(board[start],start,h);
     const horizons=new Set(h.targets.map(x=>x.depth)).size;
     let score=horizons*2+rnd()*2;
     if(focus&&tags.has(focus))score+=12;
     for(const k of tags.keys())score+=Math.min(3,this.weaknessWeight(k))*.35;
     if(score>bestScore){
       bestScore=score;
       best={fen,start,type:t,color,flipped:color===-1,signature:sig,focus:focus&&tags.has(focus)?focus:null};
     }
     if(attempt>=2&&best&&((!focus&&bestScore>=7)||(focus&&best.focus)))break;
   }
   if(!best)throw new Error('Could not generate a new training board');
   this.seen.add(best.signature);
   this.data.seen.push(best.signature);
   this.save();
   return best;
 }

 submitDrill(drill,selected,elapsedMs=0,timedOut=false){
   const g=new Chess(drill.fen),h=computeCaptureHorizons(g,drill.start);
   const chosen=new Set(selected);
   const targets=new Set(h.targets.map(x=>x.square));
   const hits=[],missed=[],wrong=[],correctRejected=[];
   for(const x of h.targets)(chosen.has(x.square)?hits:missed).push(x.square);
   for(let s=0;s<64;s++){
     if(g.board[s]*drill.color<0&&!targets.has(s))(chosen.has(s)?wrong:correctRejected).push(s);
   }
   const total=h.targets.length+wrong.length+correctRejected.length;
   const accuracy=total?(hits.length+correctRejected.length)/total:1;
   const perfect=!missed.length&&!wrong.length&&!timedOut;
   const d=this.data;
   if(this.settings.adaptive){
     for(const x of h.targets)for(const key of geometryOf(g.board[drill.start],drill.start,x))
       this.recordGeometry(key,chosen.has(x.square));
     const tags=drillTags(g.board[drill.start],drill.start,h);
     const fork=LETTERS[drill.type]+':fork';
     if(tags.has(fork))this.recordGeometry(fork,missed.length===0);
     if(wrong.length)this.recordGeometry(LETTERS[drill.type]+':distractor',false);
     else if(correctRejected.length)this.recordGeometry(LETTERS[drill.type]+':distractor',true);

     const p=d.pieces[LETTERS[drill.type]];
     // A timed-out drill with no answers must not earn full credit for rejected distractors.
     const scored=timedOut&&!chosen.size?0:accuracy;
     p.drills++;p.correct+=hits.length+correctRejected.length;p.total+=total;
     p.recent.push(scored);p.recent=p.recent.slice(-20);
     if(!p.baselineMs)p.baselineMs=Math.max(1000,elapsedMs);
     d.drills++;
     d.streak=perfect?d.streak+1:0;
     d.bestStreak=Math.max(d.bestStreak,d.streak);
     d.events.push({type:'drill',piece:LETTERS[drill.type],accuracy:scored,elapsedMs:Math.round(elapsedMs),at:this.now()});
     d.events=d.events.slice(-200);
     this.save();
   }
   return {hits,missed,wrong,correctRejected,accuracy:timedOut&&!chosen.size?0:accuracy,perfect,timedOut,horizon:h};
 }
}

export function drillTags(piece,start,h){
 const tags=new Map();
 for(const x of h.targets)for(const k of geometryOf(piece,start,x))tags.set(k,(tags.get(k)||0)+1);
 if([1,2,3].some(d=>h.targets.filter(x=>x.depth===d).length>=2))tags.set(LETTERS[Math.abs(piece)]+':fork',1);
 return tags;
}

// Conservative assessment of a normal move for adaptive assistance.
export function evaluateMove(game,m,horizons=null){
 const c=Math.sign(m.piece);
 let free=[];
 if(horizons){
   for(let s=0;s<64;s++){
     const h=horizons.pieces[s];
     if(!h||h.piece*c<=0)continue;
     for(const x of h.targets)if(x.depth===1&&!x.defended)free.push(x);
   }
 }else{
   for(const x of game.legal(true))if(x.captured&&!game.attacked(x.flag===2?x.to+8*c:x.to,-c))
     free.push({square:x.to,piece:x.captured,depth:1});
 }
 const after=game.clone();after.make(m);
 const moved=after.board[m.to];
 const attacked=after.attacked(m.to,-c),guarded=after.attacked(m.to,c);
 const capturedValue=m.captured?VALUES[Math.abs(m.captured)]:0;
 let unsafe=false;
 if(attacked&&Math.abs(moved)!==K){
   if(!guarded)unsafe=capturedValue<VALUES[Math.abs(moved)];
   else{
     const attackers=after.attackers(m.to,-c);
     const cheapest=Math.min(...attackers.map(s=>VALUES[Math.abs(after.board[s])]));
     unsafe=cheapest+capturedValue<VALUES[Math.abs(moved)];
   }
 }
 const mate=after.inCheck(-c)&&after.legal().length===0;
 if(mate)return {accurate:true,missed:false,unsafe:false,piece:m.piece};
 const missed=!m.captured&&free.some(x=>VALUES[Math.abs(x.piece)]>=300);
 return {accurate:!unsafe&&!missed,missed,unsafe,piece:m.piece,geometry:missed?
   (()=>{for(let s=0;s<64;s++){const h=horizons?.pieces[s];if(h&&h.piece*c>0){const x=h.targets.find(y=>y.depth===1&&!y.defended&&VALUES[Math.abs(y.piece)]>=300);if(x)return geometryOf(h.piece,s,x)[0];}}return null;})():null};
}
