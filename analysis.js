import {P,N,B,R,Q,K,VALUES,RAYS,slideDirs,KNIGHT,KING} from './engine.js';

export function analyze(g){
 const b=g.board;
 const white=new Array(64).fill(0),black=new Array(64).fill(0);
 const rays=[],xrays=[],pins=new Set(),skewers=new Set();
 const add=(s,c)=>{if(c===1)white[s]++;else black[s]++;};
 for(let s=0;s<64;s++){
   const p=b[s];if(!p)continue;
   const c=p>0?1:-1,t=Math.abs(p);
   if(t===B||t===R||t===Q){
     for(const d of slideDirs(t)){
       const ray=RAYS[s][d];
       if(!ray.length)continue;
       let end=-1,i=0;
       for(;i<ray.length;i++){
         end=ray[i];add(end,c);
         if(b[end])break;
       }
       rays.push({from:s,to:end,color:c,type:t,path:ray.slice(0,i+1)});
       if(i<ray.length&&b[end]){
         let j=i+1,second=-1;
         for(;j<ray.length;j++){
           second=ray[j];
           if(b[second])break;
         }
         if(second>=0){
           const firstP=b[end],secondP=b[second];
           let kind='';
           if(firstP*c<0&&secondP*c<0){
             const a=Math.abs(firstP),z=Math.abs(secondP);
             if(a!==K&&(z===K||VALUES[z]>VALUES[a])){kind='pin';pins.add(end);}
             else if(a===K||VALUES[a]>VALUES[z]){
               // A skewer requires the front piece to be valuable enough to move.
               if(a===K||a===Q||a===R){kind='skewer';skewers.add(end);}
             }
           }
           xrays.push({from:end,origin:s,to:second,color:c,type:t,kind,target:secondP?second:-1});
         }
       }
     }
   }else{
     let targets=[];
     if(t===N)targets=KNIGHT[s];
     else if(t===K)targets=KING[s];
     else if(t===P)targets=g.targets(s);
     for(const to of targets){
       add(to,c);
       rays.push({from:s,to,color:c,type:t,path:[to]});
     }
   }
 }
 let w=0,bl=0,contested=0;
 for(let s=0;s<64;s++){
   if(white[s]&&black[s])contested++;
   else if(white[s])w++;
   else if(black[s])bl++;
 }
 const danger=new Set();
 for(let s=0;s<64;s++){
   const p=b[s];if(!p||Math.abs(p)===K)continue;
   const c=p>0?1:-1;
   const att=c===1?black[s]:white[s],def=c===1?white[s]:black[s];
   if(!att)continue;
   if(att>def){danger.add(s);continue;}
   const lower=rays.some(r=>r.to===s&&r.color===-c&&VALUES[r.type]<VALUES[Math.abs(p)]);
   if(lower)danger.add(s);
 }
 const checks=[];
 for(const c of [1,-1]){
   const k=g.king(c);
   if(k<0)continue;
   for(const r of rays)if(r.to===k&&r.color===-c)checks.push({...r,king:k});
 }
 return {white,black,rays,xrays,pins,skewers,danger,checks,w,b:bl,contested,neutral:64-w-bl-contested};
}
