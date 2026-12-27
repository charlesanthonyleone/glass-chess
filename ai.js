import {Chess,P,N,B,R,Q,K,VALUES} from './engine.js';

// Piece-square tables from White's perspective, a8 to h1.
const T={
[P]:[
 0, 0, 0, 0, 0, 0, 0, 0,
 50,50,50,50,50,50,50,50,
 10,10,20,30,30,20,10,10,
 5, 5,10,25,25,10, 5, 5,
 0, 0, 0,20,20, 0, 0, 0,
 5,-5,-10,0, 0,-10,-5, 5,
 5,10,10,-20,-20,10,10, 5,
 0, 0, 0, 0, 0, 0, 0, 0],
[N]:[
 -50,-40,-30,-30,-30,-30,-40,-50,
 -40,-20,0,0,0,0,-20,-40,
 -30,0,10,15,15,10,0,-30,
 -30,5,15,20,20,15,5,-30,
 -30,0,15,20,20,15,0,-30,
 -30,5,10,15,15,10,5,-30,
 -40,-20,0,5,5,0,-20,-40,
 -50,-40,-30,-30,-30,-30,-40,-50],
[B]:[
 -20,-10,-10,-10,-10,-10,-10,-20,
 -10,0,0,0,0,0,0,-10,
 -10,0,5,10,10,5,0,-10,
 -10,5,5,10,10,5,5,-10,
 -10,0,10,10,10,10,0,-10,
 -10,10,10,10,10,10,10,-10,
 -10,5,0,0,0,0,5,-10,
 -20,-10,-10,-10,-10,-10,-10,-20],
[R]:[
 0,0,0,0,0,0,0,0,
 5,10,10,10,10,10,10,5,
 -5,0,0,0,0,0,0,-5,
 -5,0,0,0,0,0,0,-5,
 -5,0,0,0,0,0,0,-5,
 -5,0,0,0,0,0,0,-5,
 -5,0,0,0,0,0,0,-5,
 0,0,0,5,5,0,0,0],
[Q]:[
 -20,-10,-10,-5,-5,-10,-10,-20,
 -10,0,0,0,0,0,0,-10,
 -10,0,5,5,5,5,0,-10,
 -5,0,5,5,5,5,0,-5,
 0,0,5,5,5,5,0,-5,
 -10,5,5,5,5,5,0,-10,
 -10,0,5,0,0,0,0,-10,
 -20,-10,-10,-5,-5,-10,-10,-20],
[K]:[
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -20,-30,-30,-40,-40,-30,-30,-20,
 -10,-20,-20,-20,-20,-20,-10,-10,
 20,20,0,0,0,0,20,20,
 20,30,10,0,0,10,30,20]
};
const MATE=100000;
export function evaluate(g){
 let score=0,nonPawn=0;
 const bishops=[0,0];
 for(let s=0;s<64;s++){
   const p=g.board[s];if(!p)continue;
   const t=Math.abs(p);
   if(t!==P&&t!==K)nonPawn+=VALUES[t];
 }
 for(let s=0;s<64;s++){
   const p=g.board[s];if(!p)continue;
   const t=Math.abs(p),c=p>0?1:-1;
   const i=c===1?s:(7-(s>>3))*8+(s&7);
   let v=VALUES[t]+T[t][i];
   if(t===K&&nonPawn<2600){
     const f=s&7,r=s>>3;
     v=VALUES[t]+Math.round((7-Math.abs(3.5-f)-Math.abs(3.5-r))*9);
   }
   if(t===B)bishops[c===1?0:1]++;
   score+=c*v;
 }
 if(bishops[0]>=2)score+=30;
 if(bishops[1]>=2)score-=30;
 return score*g.turn;
}
const same=(a,b)=>a&&b&&a.from===b.from&&a.to===b.to&&a.promotion===b.promotion;
const TIMEOUT={timeout:true};

export function chooseMove(fen,level='club',history=[]){
 const g=new Chess(fen);
 const start=performance.now();
 const cfg={
   casual:{depth:1,time:180,noise:150},
   club:{depth:3,time:280,noise:12},
   ruthless:{depth:8,time:340,noise:0}
 }[level]||{depth:3,time:280,noise:12};
 let nodes=0;
 const killers=[];
 const root=g.legal();
 if(!root.length)return null;
 const order=(moves,ply=0,best=null)=>{
   for(const m of moves){
     let v=0;
     if(m.captured)v=10000+10*VALUES[Math.abs(m.captured)]-VALUES[Math.abs(m.piece)]/10;
     if(m.promotion)v+=8000+VALUES[m.promotion];
     if(killers[ply]&&same(killers[ply],m))v+=500;
     const t=Math.abs(m.piece);
     if(!m.captured&&(t===N||t===B)){
       const f=m.to&7,r=m.to>>3;
       v+=12-(Math.abs(3.5-f)+Math.abs(3.5-r));
     }
     if(best&&same(best,m))v+=1000000;
     m.order=v;
   }
   return moves.sort((a,b)=>b.order-a.order);
 };
 const tick=()=>{
   nodes++;
   if((nodes&511)===0&&performance.now()-start>cfg.time)throw TIMEOUT;
 };
 let allowTimeout=false;
 function checkTime(){if(allowTimeout)tick();else nodes++;}

 function quiesce(alpha,beta,ply,qd){
   checkTime();
   const stand=evaluate(g);
   if(stand>=beta)return stand;
   if(stand>alpha)alpha=stand;
   if(qd<=0||ply>20)return stand;
   const caps=order(g.legal(true),ply);
   for(const m of caps){
     g.make(m);
     let score;
     try{score=-quiesce(-beta,-alpha,ply+1,qd-1);}
     finally{g.unmake(m);}
     if(score>=beta)return score;
     if(score>alpha)alpha=score;
   }
   return alpha;
 }

 const seen=new Map();
 for(const k of history)seen.set(k,(seen.get(k)||0)+1);

 function search(depth,alpha,beta,ply){
   checkTime();
   if(g.half>=100||g.insufficient())return 0;
   if(depth<=0){
     if(g.inCheck()&&ply<12)depth=1;
     else return quiesce(alpha,beta,ply,level==='casual'?2:5);
   }
   const moves=g.legal();
   if(!moves.length)return g.inCheck()?-MATE+ply:0;
   order(moves,ply);
   let best=-Infinity;
   for(const m of moves){
     g.make(m);
     let score;
     try{score=-search(depth-1,-beta,-alpha,ply+1);}
     finally{g.unmake(m);}
     if(score>best)best=score;
     if(score>alpha)alpha=score;
     if(alpha>=beta){
       if(!m.captured)killers[ply]=m;
       break;
     }
   }
   return best;
 }

 let bestMove=root[0],bestScore=0,completed=0;
 order(root);
 // Shuffle equal opening choices slightly while retaining tactical ordering.
 if(g.full<=3){
   for(const m of root)m.order+=Math.random()*0.5;
   root.sort((a,b)=>b.order-a.order);
 }
 for(let depth=1;depth<=cfg.depth;depth++){
   allowTimeout=depth>1;
   let alpha=-Infinity,localBest=null,localScore=-Infinity;
   const scored=[];
   try{
     const moves=order(root.slice(),0,completed?bestMove:null);
     for(const m of moves){
       g.make(m);
       let score;
       try{
         const window=cfg.noise?Math.max(alpha-cfg.noise*2,-Infinity):alpha;
         score=-search(depth-1,-Infinity,-window,1);
         if(history.length&&g.half>0){
           const k=g.key();
           if((seen.get(k)||0)>=1&&Math.abs(score)<MATE-100)score-=level==='casual'?0:35;
         }
       }finally{g.unmake(m);}
       scored.push({m,score});
       if(score>localScore){localScore=score;localBest=m;}
       if(score>alpha)alpha=score;
     }
   }catch(e){
     if(e!==TIMEOUT)throw e;
     // A completed deeper evaluation of a move is still useful if it beats the previous choice.
     break;
   }
   if(localBest){
     if(cfg.noise){
       let chosen=localBest,top=-Infinity;
       for(const x of scored){
         const v=x.score+(Math.random()*2-1)*cfg.noise;
         if(v>top){top=v;chosen=x.m;}
       }
       // Always take an immediate mate.
       bestMove=localScore>=MATE-10?localBest:chosen;
     }else bestMove=localBest;
     bestScore=localScore;completed=depth;
   }
   if(Math.abs(bestScore)>MATE-100)break;
   if(performance.now()-start>cfg.time*0.55)break;
 }
 return {from:bestMove.from,to:bestMove.to,promotion:bestMove.promotion,depth:completed,nodes,score:bestScore,ms:Math.round(performance.now()-start)};
}
