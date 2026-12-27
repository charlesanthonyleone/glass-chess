import {P,N,B,R,Q,K} from './engine.js';

const COLORS={
 1:{rgb:'56,189,248',core:'196,243,255'},
 '-1':{rgb:'244,63,94',core:'255,211,220'}
};
export class Renderer{
 constructor(canvas){
   this.canvas=canvas;this.ctx=canvas.getContext('2d');
   this.size=0;this.state=null;this.last=0;
   this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
   new ResizeObserver(()=>this.resize()).observe(canvas);
   const loop=t=>{
     // Keep animation smooth while avoiding unnecessary work on very high refresh displays.
     if(t-this.last>30){this.last=t;this.draw(t);}
     requestAnimationFrame(loop);
   };
   requestAnimationFrame(loop);
 }
 resize(){
   const size=this.canvas.clientWidth;
   if(!size)return;
   const dpr=Math.min(window.devicePixelRatio||1,3);
   this.size=size;this.dpr=dpr;
   this.canvas.width=Math.round(size*dpr);
   this.canvas.height=Math.round(size*dpr);
   this.draw(performance.now());
 }
 set(state){this.state=state;this.draw(performance.now());}
 xy(s){
   const v=this.state.flipped?63-s:s;
   const u=this.size/8;
   return [((v&7)+.5)*u,((v>>3)+.5)*u];
 }
 line(a,b,color,alpha,width=1,dash=false,offset=0){
   const ctx=this.ctx;
   let [x1,y1]=this.xy(a),[x2,y2]=this.xy(b);
   this.path(new Path2D(),color,alpha,width,dash,offset,p=>{p.moveTo(x1,y1);p.lineTo(x2,y2);});
 }
 path(_,color,alpha,width,dash,offset,build){
   const ctx=this.ctx,p=new Path2D();build(p);
   const c=typeof color==='number'?COLORS[color]:color;
   ctx.save();
   ctx.lineCap='round';ctx.lineJoin='round';
   if(dash){ctx.setLineDash([this.size/8*.105,this.size/8*.085]);ctx.lineDashOffset=-offset;}
   const scale=Math.max(.65,Math.min(1.25,this.size/720));
   ctx.strokeStyle='rgba('+c.rgb+','+(alpha*.10)+')';ctx.lineWidth=width*10*scale;ctx.stroke(p);
   ctx.strokeStyle='rgba('+c.rgb+','+(alpha*.24)+')';ctx.lineWidth=width*4.5*scale;ctx.stroke(p);
   ctx.strokeStyle='rgba('+c.rgb+','+(alpha*.75)+')';ctx.lineWidth=width*1.9*scale;ctx.stroke(p);
   ctx.strokeStyle='rgba('+c.core+','+Math.min(1,alpha*.95)+')';ctx.lineWidth=Math.max(.65,width*.72*scale);ctx.stroke(p);
   ctx.restore();
 }
 beam(r,alpha,width=1,dash=false,time=0,override=null){
   const ctx=this.ctx,u=this.size/8;
   const [x1,y1]=this.xy(r.from),[x2,y2]=this.xy(r.to);
   const color=override||r.color;
   const off=this.reduced?0:time*.012;
   if(r.type===N&&!dash){
     // Curved knight link, bowed consistently to one side.
     const dx=x2-x1,dy=y2-y1;
     const mx=(x1+x2)/2-dy*.16,my=(y1+y2)/2+dx*.16;
     this.path(null,color,alpha,width*.78,false,0,p=>{p.moveTo(x1,y1);p.quadraticCurveTo(mx,my,x2,y2);});
   }else if((r.type===P||r.type===K)&&!dash&&!override){
     const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1;
     const ux=dx/len,uy=dy/len;
     const sx=x1+ux*u*.25,sy=y1+uy*u*.25;
     const ex=x1+ux*len*.72,ey=y1+uy*len*.72;
     const a=u*.085;
     this.path(null,color,alpha,width*.72,false,0,p=>{
       p.moveTo(sx,sy);p.lineTo(ex,ey);
       p.moveTo(ex-ux*a-uy*a,ey-uy*a+ux*a);
       p.lineTo(ex,ey);
       p.lineTo(ex-ux*a+uy*a,ey-uy*a-ux*a);
     });
   }else{
     this.path(null,color,alpha,width,dash,off,p=>{p.moveTo(x1,y1);p.lineTo(x2,y2);});
   }
   if(alpha>.12){
     const c=typeof color==='number'?COLORS[color]:color;
     ctx.fillStyle='rgba('+c.rgb+','+Math.min(.9,alpha*1.2)+')';
     ctx.beginPath();ctx.arc(x2,y2,Math.max(1.2,u*.025),0,Math.PI*2);ctx.fill();
   }
 }
 ring(s,radius,color,width=1.5,dash=[]){
   const ctx=this.ctx,[x,y]=this.xy(s);
   ctx.save();ctx.strokeStyle=color;ctx.lineWidth=width;
   ctx.setLineDash(dash);ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.stroke();ctx.restore();
 }
 draw(time){
   const st=this.state;if(!st||!this.size)return;
   const ctx=this.ctx,u=this.size/8,a=st.analysis;
   ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
   ctx.clearRect(0,0,this.size,this.size);
   const pulse=this.reduced?.5:(Math.sin(time/430)+1)/2;
   const lens=st.lens;
   ctx.save();
   ctx.globalCompositeOperation='lighter';

   if(lens!=='crystal'){
     for(let s=0;s<64;s++){
       const w=a.white[s],b=a.black[s];
       if(!w&&!b)continue;
       const [x,y]=this.xy(s);
       let rgb,n;
       if(w&&b){rgb='192,92,255';n=Math.min(3,Math.max(w,b));}
       else if(w){rgb='34,177,235';n=w;}
       else{rgb='244,50,91';n=b;}
       let intensity=[0,.16,.25,.34][Math.min(3,n)];
       if(w&&b)intensity+=.08;
       if(lens==='tension'){
         if(w&&b)intensity*=1.05;
         else if(a.danger.has(s)||a.checks.some(c=>c.king===s))intensity*=.8;
         else intensity=0;
       }else if(lens==='xray')intensity*=.62;
       if(st.preview)intensity*=1.08;
       if(!intensity)continue;
       const left=x-u/2+1,top=y-u/2+1;
       const grad=ctx.createRadialGradient(x,y,u*.05,x,y,u*.72);
       grad.addColorStop(0,'rgba('+rgb+','+intensity+')');
       grad.addColorStop(.65,'rgba('+rgb+','+(intensity*.65)+')');
       grad.addColorStop(1,'rgba('+rgb+','+(intensity*.3)+')');
       ctx.fillStyle=grad;ctx.fillRect(left,top,u-2,u-2);
       ctx.strokeStyle='rgba('+rgb+','+(intensity*.65)+')';ctx.lineWidth=1;
       ctx.strokeRect(left+.5,top+.5,u-3,u-3);
       if(w&&b&&(w+b)>=3){
         const hot=ctx.createRadialGradient(x,y,0,x,y,u*.34);
         hot.addColorStop(0,'rgba(255,225,255,'+(.10+.08*pulse)+')');
         hot.addColorStop(1,'rgba(220,140,255,0)');
         ctx.fillStyle=hot;ctx.fillRect(left,top,u-2,u-2);
       }
     }

     // Draw short-range links first, then the long sliding lasers.
     const ordered=a.rays.slice().sort((r1,r2)=>{
       const rank=t=>t===P||t===K?0:t===N?1:2;
       return rank(r1.type)-rank(r2.type);
     });
     for(const r of ordered){
       let alpha=r.type===P?.25:r.type===K?.23:r.type===N?.39:.52;
       let width=r.type===Q?1.05:.9;
       const selected=st.selected;
       if(selected!==null&&selected!==undefined&&!st.preview){
         if(r.from===selected){alpha=.98;width=1.35;}
         else alpha*=.48;
       }
       if(lens==='tension'){
         const critical=a.danger.has(r.to)&&st.board[r.to]*r.color<0;
         if(critical){alpha=.95;width=1.3;}
         else alpha*=.12;
       }else if(lens==='xray'){
         alpha*=.48;
       }
       if(st.preview)alpha=Math.min(1,alpha*1.25+.04);
       this.beam(r,alpha,width,false,time);
     }

     // Traveling glints along sliding beams.
     if(!this.reduced&&lens==='battlefield'){
       let idx=0;
       for(const r of a.rays){
         idx++;
         if(r.type!==Q&&r.type!==R&&r.type!==B)continue;
         const [x1,y1]=this.xy(r.from),[x2,y2]=this.xy(r.to);
         const f=((time/1800)+idx*.137)%1;
         const x=x1+(x2-x1)*f,y=y1+(y2-y1)*f;
         let alpha=.55;
         if(st.selected!==null&&st.selected!==undefined&&st.selected!==r.from)alpha=.2;
         ctx.fillStyle='rgba('+COLORS[r.color].core+','+alpha+')';
         ctx.beginPath();ctx.arc(x,y,Math.max(1,u*.018),0,Math.PI*2);ctx.fill();
       }
     }

     if(lens==='xray'){
       for(const r of a.xrays){
         const important=!!r.kind;
         const gold={rgb:'250,204,80',core:'255,244,194'};
         this.beam(r,important?.98:r.target>=0?.48:.25,important?1.35:.9,true,time,important?gold:null);
       }
       for(const s of a.pins){
         this.ring(s,u*(.405+.015*pulse),'rgba(255,215,110,.98)',Math.max(1.6,u*.028));
         this.ring(s,u*.46,'rgba(255,215,110,.25)',Math.max(3,u*.06));
       }
       for(const s of a.skewers){
         this.ring(s,u*.42,'rgba(255,190,100,.9)',Math.max(1.4,u*.022),[u*.12,u*.07]);
       }
     }

     for(const s of a.danger){
       const [x,y]=this.xy(s);
       const rad=u*(.39+.025*pulse);
       ctx.save();
       ctx.strokeStyle='rgba(255,190,85,'+(.55+.4*pulse)+')';
       ctx.lineWidth=Math.max(1.3,u*.022);
       // Corner brackets distinguish danger from pin rings.
       const l=x-rad,rr=x+rad,t=y-rad,bt=y+rad,k=u*.13;
       ctx.beginPath();
       ctx.moveTo(l,t+k);ctx.lineTo(l,t);ctx.lineTo(l+k,t);
       ctx.moveTo(rr-k,t);ctx.lineTo(rr,t);ctx.lineTo(rr,t+k);
       ctx.moveTo(rr,bt-k);ctx.lineTo(rr,bt);ctx.lineTo(rr-k,bt);
       ctx.moveTo(l+k,bt);ctx.lineTo(l,bt);ctx.lineTo(l,bt-k);
       ctx.stroke();ctx.restore();
     }
   }

   // Checks remain visible in every lens because they are essential game information.
   for(const c of a.checks){
     if(lens!=='crystal')this.beam(c,1,1.9,false,time,{rgb:'255,190,65',core:'255,250,220'});
   }
   const kings=new Set(a.checks.map(c=>c.king));
   for(const k of kings){
     const [x,y]=this.xy(k);
     const g=ctx.createRadialGradient(x,y,0,x,y,u*.7);
     g.addColorStop(0,'rgba(255,205,110,.65)');g.addColorStop(1,'rgba(255,160,50,0)');
     ctx.fillStyle=g;ctx.fillRect(x-u*.7,y-u*.7,u*1.4,u*1.4);
     this.ring(k,u*(.40+.06*pulse),'rgba(255,235,170,.98)',Math.max(1.8,u*.03));
     ctx.save();ctx.strokeStyle='rgba(255,244,210,.9)';ctx.lineWidth=Math.max(1,u*.018);
     for(let i=0;i<8;i++){
       const ang=i*Math.PI/4+.2;
       const r1=u*(.43+.04*pulse),r2=u*(.49+.06*pulse);
       ctx.beginPath();ctx.moveTo(x+Math.cos(ang)*r1,y+Math.sin(ang)*r1);
       ctx.lineTo(x+Math.cos(ang+.13)*r2,y+Math.sin(ang+.13)*r2);ctx.stroke();
     }
     ctx.restore();
   }
   ctx.restore();
 }
}
