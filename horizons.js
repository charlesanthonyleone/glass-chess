// Glass Chess v2 — bounded capture horizons for each individual piece.
// A horizon counts moves by the same piece; opposing replies are not predicted.
import {Chess,P,N,B,R,Q,K,RAYS,KNIGHT,KING,ORTHO,DIAG,ALL} from './engine.js';

export const HORIZON_COLORS=[null,'#F59E0B','#A855F7','#10B981'];
const DIRS=[null,null,null,DIAG,ORTHO,ALL,null];
const EMPTY=new Set();

function makeContext(input,options={}){
 const g=input instanceof Chess?input:null;
 const ctx={g,board:g?g.board:input,turn:g?g.turn:0,ep:g?g.ep:(options.ep??-1),legal:null,defense:new Int8Array(64)};
 if(g){
   ctx.legal=new Array(64);
   for(const m of (options.legal||g.legal())){
     if(m.flag===3||m.flag===4)continue;
     (ctx.legal[m.from]||(ctx.legal[m.from]=new Set())).add(m.to);
   }
 }
 return ctx;
}

function defended(ctx,s){
 if(!ctx.defense[s]){
   const p=ctx.board[s];
   let yes=false;
   if(p){
     if(ctx.g)yes=ctx.g.attacked(s,p>0?1:-1);
     else{
       const b=ctx.board,c=p>0?1:-1,f=s&7,r=s>>3,pr=r+c;
       if(pr>=0&&pr<8){
         if(f>0&&b[pr*8+f-1]===P*c)yes=true;
         if(f<7&&b[pr*8+f+1]===P*c)yes=true;
       }
       for(const x of KNIGHT[s])if(b[x]===N*c)yes=true;
       for(const x of KING[s])if(b[x]===K*c)yes=true;
       for(let d=0;d<8&&!yes;d++){
         for(const x of RAYS[s][d]){
           if(!b[x])continue;
           if(b[x]*c>0){const t=Math.abs(b[x]);if(t===Q||t===((d&1)?B:R))yes=true;}
           break;
         }
       }
     }
   }
   ctx.defense[s]=yes?1:-1;
 }
 return ctx.defense[s]===1;
}

function search(ctx,start,maxDepth,options={}){
 const original=ctx.board,p=original[start];
 const out={square:start,piece:p||0,counts:[0,0,0],targets:[],promotions:[],complete:true};
 if(options.reach)out.reach=new Int8Array(64);
 if(!p)return out;
 const c=p>0?1:-1,t=Math.abs(p);
 const limit=Math.max(0,Math.min(3,Math.floor(maxDepth)||0));
 const b=original.slice();b[start]=0;
 const ids=new Int8Array(64).fill(-1);
 let enemies=0;
 for(let i=0;i<64;i++)if(b[i]*c<0&&Math.abs(b[i])!==K)ids[i]=enemies++;
 if((!enemies&&!options.reach)||!limit)return out;

 let first=options.legalFirst||null;
 if(!first&&ctx.g&&ctx.turn===c)first=ctx.legal[start]||EMPTY;
 const ep=ctx.ep;
 const found=new Uint8Array(64);
 let foundCount=0,d=1,st=null,next=[],expanded=0;
 let frontier=[{s:start,prev:null,lo:0,hi:0,caps:0,cap:-1}];
 const visited=new Set([start]);
 const budget=options.budget||12000;

 const visit=(to,cap)=>{
   if(d===1&&first&&!first.has(to))return;
   const victim=b[cap];
   if(victim&&Math.abs(victim)===K)return;
   if(options.reach&&!out.reach[to])out.reach[to]=d;
   if(victim&&!found[cap]){
     found[cap]=1;foundCount++;
     const path=[to];
     for(let n=st;n;n=n.prev)path.push(n.s);
     path.reverse();
     out.counts[d-1]++;
     out.targets.push({square:cap,landing:to,piece:victim,depth:d,path,defended:defended(ctx,cap),captures:st.caps});
   }
   if(t===P&&((to>>3)===0||(to>>3)===7)){
     out.promotions.push({square:to,depth:d});
     return;
   }
   if(d===limit)return;
   let lo=st.lo,hi=st.hi,key;
   if(victim){
     const id=ids[cap];
     if(id<31)lo=(lo|(1<<id))>>>0;else hi=(hi|(1<<(id-31)))>>>0;
   }
   key=hi===0&&lo<33554432?lo*64+to:to+':'+lo+':'+hi;
   if(visited.has(key))return;
   visited.add(key);
   next.push({s:to,prev:st,lo,hi,caps:st.caps+(victim?1:0),cap:victim?cap:-1});
 };

 const removed=[];
 for(d=1;d<=limit;d++){
   next=[];
   if(d>1&&frontier.length>1)frontier.sort((a,b)=>a.caps-b.caps);
   for(let q=0;q<frontier.length;q++){
     if(!options.reach&&foundCount===enemies)break;
     if(++expanded>budget){out.complete=false;break;}
     st=frontier[q];
     removed.length=0;
     for(let n=st;n;n=n.prev)if(n.cap>=0){b[n.cap]=0;removed.push(n.cap);}
     const s=st.s;
     if(t===N||t===K){
       const list=(t===N?KNIGHT:KING)[s];
       for(let i=0;i<list.length;i++){const to=list[i];if(b[to]*c<=0)visit(to,to);}
     }else if(t===P){
       const f=s&7,r=s>>3,nr=r-c;
       if(nr>=0&&nr<8){
         const one=s-8*c;
         if(!b[one]){
           visit(one,one);
           if(r===(c===1?6:1)){
             const two=s-16*c;
             if(!b[two])visit(two,two);
           }
         }
         for(let df=-1;df<=1;df+=2){
           const nf=f+df;if(nf<0||nf>7)continue;
           const to=nr*8+nf;
           if(b[to]*c<0)visit(to,to);
           else if(d===1&&ep===to&&!b[to]&&b[to+8*c]===-P*c)visit(to,to+8*c);
         }
       }
     }else{
       const dirs=DIRS[t],rays=RAYS[s];
       for(let j=0;j<dirs.length;j++){
         const ray=rays[dirs[j]];
         for(let i=0;i<ray.length;i++){
           const to=ray[i],v=b[to];
           if(v*c>0)break;
           visit(to,to);
           if(v)break;
         }
       }
     }
     for(let i=0;i<removed.length;i++)b[removed[i]]=original[removed[i]];
   }
   if(!out.complete){
     // Preserve only completed depth levels if an unusual position exceeds the budget.
     out.targets=out.targets.filter(x=>x.depth<d);
     out.counts=[0,0,0];
     for(const x of out.targets)out.counts[x.depth-1]++;
     break;
   }
   if(!options.reach&&foundCount===enemies)break;
   frontier=next;
 }
 out.targets.sort((a,b)=>a.depth-b.depth||a.square-b.square);
 return out;
}

export function computeCaptureHorizons(board,piece,maxDepth=3,options={}){
 const start=typeof piece==='number'?piece:(piece.square??piece.from);
 return search(makeContext(board,options),start,maxDepth,options);
}

export function computeBoardHorizons(input,maxDepth=3,options={}){
 const ctx=makeContext(input,options);
 const pieces=new Array(64).fill(null);
 const threats=Array.from({length:64},()=>[]);
 for(let s=0;s<64;s++){
   if(!ctx.board[s])continue;
   const h=search(ctx,s,maxDepth,options);
   pieces[s]=h;
   for(const target of h.targets)threats[target.square].push({from:s,depth:target.depth,path:target.path,defended:target.defended});
 }
 for(const list of threats)if(list.length>1)list.sort((a,b)=>a.depth-b.depth||a.from-b.from);
 return {pieces,threats};
}

// The six earliest targets are displayed; the remainder is summarized by a badge.
export function visibleBands(horizon){
 if(!horizon)return {arcs:[],overflow:0};
 return {arcs:horizon.targets.slice(0,6),overflow:Math.max(0,horizon.targets.length-6)};
}
