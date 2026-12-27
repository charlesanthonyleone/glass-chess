// Glass Chess — self-contained rules engine.
// Squares run a8 (0) to h1 (63). White pieces are positive; Black pieces are negative.
export const P=1,N=2,B=3,R=4,Q=5,K=6;
export const START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const VALUES=[0,100,320,330,500,900,20000];
export const LETTERS=' PNBRQK';
export const NAMES=['','Pawn','Knight','Bishop','Rook','Queen','King'];
export const fileOf=s=>s&7;
export const rowOf=s=>s>>3;
export const sqName=s=>'abcdefgh'[s&7]+(8-(s>>3));
export const parseSq=n=>('abcdefgh'.indexOf(n[0])+8*(8-Number(n[1])));
export const colorOf=p=>p>0?1:p<0?-1:0;

const DIRS=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];
// 0,2,4,6 orthogonal; 1,3,5,7 diagonal
export const RAYS=[];
export const KNIGHT=[];
export const KING=[];
for(let s=0;s<64;s++){
  const f=s&7,r=s>>3;
  RAYS.push(DIRS.map(([df,dr])=>{
    const a=[];let x=f+df,y=r+dr;
    while(x>=0&&x<8&&y>=0&&y<8){a.push(y*8+x);x+=df;y+=dr;}
    return a;
  }));
  const kn=[],ki=[];
  for(const [df,dr] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]){
    const x=f+df,y=r+dr;if(x>=0&&x<8&&y>=0&&y<8)kn.push(y*8+x);
  }
  for(const [df,dr] of DIRS){
    const x=f+df,y=r+dr;if(x>=0&&x<8&&y>=0&&y<8)ki.push(y*8+x);
  }
  KNIGHT.push(kn);KING.push(ki);
}
export const ORTHO=[0,2,4,6],DIAG=[1,3,5,7],ALL=[0,1,2,3,4,5,6,7];
export function slideDirs(t){return t===B?DIAG:t===R?ORTHO:t===Q?ALL:[];}

const CASTLE_MASK=new Array(64).fill(15);
CASTLE_MASK[60]=15&~3;CASTLE_MASK[4]=15&~12;
CASTLE_MASK[63]&=~1;CASTLE_MASK[56]&=~2;
CASTLE_MASK[7]&=~4;CASTLE_MASK[0]&=~8;

export class Chess{
 constructor(fen=START){this.load(fen);}
 load(fen){
   const parts=fen.trim().split(/\s+/);
   this.board=new Int8Array(64);
   const rows=parts[0].split('/');
   if(rows.length!==8)throw new Error('Invalid FEN');
   rows.forEach((row,r)=>{
     let f=0;
     for(const ch of row){
       if(/\d/.test(ch))f+=Number(ch);
       else{
         const t=LETTERS.indexOf(ch.toUpperCase());
         if(t<1)throw new Error('Invalid FEN piece');
         this.board[r*8+f++] = ch===ch.toUpperCase()?t:-t;
       }
     }
     if(f!==8)throw new Error('Invalid FEN row');
   });
   this.turn=parts[1]==='b'?-1:1;
   this.castling=0;
   const c=parts[2]||'-';
   if(c.includes('K'))this.castling|=1;
   if(c.includes('Q'))this.castling|=2;
   if(c.includes('k'))this.castling|=4;
   if(c.includes('q'))this.castling|=8;
   this.ep=parts[3]&&parts[3]!=='-'?parseSq(parts[3]):-1;
   this.half=Number(parts[4]||0);
   this.full=Number(parts[5]||1);
   this.stack=[];
   return this;
 }
 fen(){
   const rows=[];
   for(let r=0;r<8;r++){
     let out='',empty=0;
     for(let f=0;f<8;f++){
       const p=this.board[r*8+f];
       if(!p){empty++;continue;}
       if(empty){out+=empty;empty=0;}
       const ch=LETTERS[Math.abs(p)];
       out+=p>0?ch:ch.toLowerCase();
     }
     if(empty)out+=empty;
     rows.push(out);
   }
   let c='';
   if(this.castling&1)c+='K';if(this.castling&2)c+='Q';
   if(this.castling&4)c+='k';if(this.castling&8)c+='q';
   return [rows.join('/'),this.turn===1?'w':'b',c||'-',this.ep>=0?sqName(this.ep):'-',this.half,this.full].join(' ');
 }
 clone(){return new Chess(this.fen());}
 king(color=this.turn){return this.board.indexOf(K*color);}
 attacked(s,by){
   const b=this.board,f=s&7,r=s>>3;
   // A white pawn attacks upward, so a white pawn attacking s stands one row below s.
   const pr=r+by;
   if(pr>=0&&pr<8){
     if(f>0&&b[pr*8+f-1]===P*by)return true;
     if(f<7&&b[pr*8+f+1]===P*by)return true;
   }
   for(const t of KNIGHT[s])if(b[t]===N*by)return true;
   for(const t of KING[s])if(b[t]===K*by)return true;
   const rays=RAYS[s];
   for(let d=0;d<8;d++){
     const ray=rays[d];
     for(let i=0;i<ray.length;i++){
       const p=b[ray[i]];
       if(!p)continue;
       if(p*by>0){
         const t=Math.abs(p);
         if(t===Q||t===((d&1)?B:R))return true;
       }
       break;
     }
   }
   return false;
 }
 inCheck(color=this.turn){
   const k=this.king(color);
   return k>=0&&this.attacked(k,-color);
 }
 attackers(s,by){
   const out=[],b=this.board;
   for(let i=0;i<64;i++){
     const p=b[i];
     if(p*by<=0)continue;
     if(this.targets(i).includes(s))out.push(i);
   }
   return out;
 }
 // Squares attacked by a piece, including squares occupied by friendly pieces.
 targets(s){
   const p=this.board[s];if(!p)return [];
   const t=Math.abs(p),c=p>0?1:-1,f=s&7,r=s>>3;
   if(t===N)return KNIGHT[s].slice();
   if(t===K)return KING[s].slice();
   if(t===P){
     const out=[],nr=r-c;
     if(nr>=0&&nr<8){
       if(f>0)out.push(nr*8+f-1);
       if(f<7)out.push(nr*8+f+1);
     }
     return out;
   }
   const out=[];
   for(const d of slideDirs(t)){
     for(const to of RAYS[s][d]){
       out.push(to);
       if(this.board[to])break;
     }
   }
   return out;
 }
 pseudo(capturesOnly=false){
   const b=this.board,c=this.turn,moves=[];
   const add=(from,to,flag=0)=>{
     const p=b[from],target=b[to];
     const captured=flag===2?-P*c:target;
     if(Math.abs(p)===P&&((to>>3)===0||(to>>3)===7)){
       for(const promotion of [Q,R,B,N])moves.push({from,to,piece:p,captured,promotion,flag});
     }else moves.push({from,to,piece:p,captured,promotion:0,flag});
   };
   for(let s=0;s<64;s++){
     const p=b[s];if(p*c<=0)continue;
     const t=Math.abs(p),f=s&7,r=s>>3;
     if(t===P){
       const one=s-8*c,nr=r-c;
       if(nr<0||nr>7)continue;
       if(!b[one]){
         const promotes=nr===0||nr===7;
         if(!capturesOnly||promotes)add(s,one);
         if(!capturesOnly&&r===(c===1?6:1)){
           const two=s-16*c;
           if(!b[two])add(s,two,1);
         }
       }
       for(const df of [-1,1]){
         const nf=f+df;if(nf<0||nf>7)continue;
         const to=nr*8+nf,target=b[to];
         if(target*c<0&&Math.abs(target)!==K)add(s,to);
         else if(to===this.ep&&!target&&b[to+8*c]===-P*c)add(s,to,2);
       }
     }else if(t===N||t===K){
       for(const to of (t===N?KNIGHT[s]:KING[s])){
         const target=b[to];
         if(target*c>0||Math.abs(target)===K)continue;
         if(capturesOnly&&!target)continue;
         add(s,to);
       }
       if(t===K&&!capturesOnly){
         const home=c===1?60:4;
         if(s===home){
           const ks=c===1?1:4,qs=c===1?2:8;
           if((this.castling&ks)&&b[home+3]===R*c&&!b[home+1]&&!b[home+2]&&
              !this.attacked(home,-c)&&!this.attacked(home+1,-c)&&!this.attacked(home+2,-c))
             add(s,home+2,3);
           if((this.castling&qs)&&b[home-4]===R*c&&!b[home-1]&&!b[home-2]&&!b[home-3]&&
              !this.attacked(home,-c)&&!this.attacked(home-1,-c)&&!this.attacked(home-2,-c))
             add(s,home-2,4);
         }
       }
     }else{
       for(const d of slideDirs(t)){
         for(const to of RAYS[s][d]){
           const target=b[to];
           if(!target){if(!capturesOnly)add(s,to);continue;}
           if(target*c<0&&Math.abs(target)!==K)add(s,to);
           break;
         }
       }
     }
   }
   return moves;
 }
 make(m){
   const b=this.board,c=this.turn;
   this.stack.push([this.castling,this.ep,this.half,this.full]);
   b[m.from]=0;
   if(m.flag===2)b[m.to+8*c]=0;
   b[m.to]=m.promotion?m.promotion*c:m.piece;
   if(m.flag===3){b[m.from+1]=b[m.from+3];b[m.from+3]=0;}
   else if(m.flag===4){b[m.from-1]=b[m.from-4];b[m.from-4]=0;}
   this.castling&=CASTLE_MASK[m.from]&CASTLE_MASK[m.to];
   this.ep=m.flag===1?(m.from+m.to)/2:-1;
   this.half=(Math.abs(m.piece)===P||m.captured)?0:this.half+1;
   if(c===-1)this.full++;
   this.turn=-c;
 }
 unmake(m){
   const b=this.board;
   this.turn=-this.turn;
   const c=this.turn;
   b[m.from]=m.piece;
   if(m.flag===2){b[m.to]=0;b[m.to+8*c]=m.captured;}
   else b[m.to]=m.captured;
   if(m.flag===3){b[m.from+3]=b[m.from+1];b[m.from+1]=0;}
   else if(m.flag===4){b[m.from-4]=b[m.from-1];b[m.from-1]=0;}
   const st=this.stack.pop();
   this.castling=st[0];this.ep=st[1];this.half=st[2];this.full=st[3];
 }
 legal(capturesOnly=false){
   const out=[],c=this.turn;
   for(const m of this.pseudo(capturesOnly)){
     this.make(m);
     if(!this.inCheck(c))out.push(m);
     this.unmake(m);
   }
   return out;
 }
 key(){
   let ep='-';
   if(this.ep>=0&&this.legal().some(m=>m.flag===2))ep=sqName(this.ep);
   const f=this.fen().split(' ');
   return f[0]+' '+f[1]+' '+f[2]+' '+ep;
 }
 insufficient(){
   const minors=[];
   for(let s=0;s<64;s++){
     const t=Math.abs(this.board[s]);
     if(!t||t===K)continue;
     if(t===P||t===R||t===Q)return false;
     minors.push({t,s});
   }
   if(minors.length<=1)return true;
   if(minors.every(m=>m.t===B)){
     const shade=(minors[0].s%8+ (minors[0].s>>3))%2;
     return minors.every(m=>((m.s%8)+(m.s>>3))%2===shade);
   }
   return false;
 }
 status(keys=[]){
   const moves=this.legal(),check=this.inCheck();
   if(!moves.length){
     return check?{over:true,type:'checkmate',winner:-this.turn,check:true}:{over:true,type:'stalemate',winner:0,check:false};
   }
   if(this.insufficient())return {over:true,type:'insufficient',winner:0,check};
   if(keys.length){
     const k=this.key();
     if(keys.filter(x=>x===k).length>=3)return {over:true,type:'repetition',winner:0,check};
   }
   if(this.half>=100)return {over:true,type:'fifty',winner:0,check};
   return {over:false,type:check?'check':'playing',winner:0,check};
 }
 san(m,legal=this.legal()){
   const t=Math.abs(m.piece);
   let s='';
   if(m.flag===3)s='O-O';
   else if(m.flag===4)s='O-O-O';
   else{
     if(t===P){
       if(m.captured)s=sqName(m.from)[0]+'x';
     }else{
       s=LETTERS[t];
       const others=legal.filter(o=>o.to===m.to&&o.from!==m.from&&o.piece===m.piece);
       if(others.length){
         const from=sqName(m.from);
         if(!others.some(o=>(o.from&7)===(m.from&7)))s+=from[0];
         else if(!others.some(o=>(o.from>>3)===(m.from>>3)))s+=from[1];
         else s+=from;
       }
       if(m.captured)s+='x';
     }
     s+=sqName(m.to);
     if(m.promotion)s+='='+LETTERS[m.promotion];
   }
   this.make(m);
   if(this.inCheck())s+=this.legal().length?'+':'#';
   this.unmake(m);
   return s;
 }
 findSAN(san){
   const norm=x=>x.replace(/[+#?!]/g,'').replace(/0-0-0/g,'O-O-O').replace(/0-0/g,'O-O');
   const legal=this.legal(),n=norm(san);
   return legal.find(m=>norm(this.san(m,legal))===n)||null;
 }
}
export function perft(g,d){
 if(d===0)return 1;
 let n=0;
 for(const m of g.legal()){
   g.make(m);n+=d===1?1:perft(g,d-1);g.unmake(m);
 }
 return n;
}
