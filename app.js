import {Chess,START,P,N,B,R,Q,K,VALUES,NAMES,LETTERS,sqName,parseSq} from './engine.js';
import {analyze} from './analysis.js';
import {Renderer} from './render.js';
import {installPieceDefs,pieceSVG} from './pieces.js';
import {GAMES} from './games.js';
import {chooseMove} from './ai.js';
import {computeBoardHorizons} from './horizons.js';
import {Cognition,STAGES,PIECE_TYPES,evaluateMove,geometryLabel} from './cognition.js';

const $=id=>document.getElementById(id);
installPieceDefs();

const prefs=(()=>{try{return JSON.parse(localStorage.getItem('glass-chess-prefs')||'{}')||{};}catch{return {};}})();
const S={
 mode:'ai',level:['casual','club','ruthless'].includes(prefs.level)?prefs.level:'club',
 human:1,game:new Chess(),records:[],keys:[],flipped:false,tilt:false,
 lens:'battlefield',selected:null,preview:null,previewMode:false,
 legal:[],status:null,thinking:false,sound:prefs.sound!==false,
 replayIndex:0,replay:[],playing:false,autoFlip:false,pendingPromotion:null
};
S.keys=[S.game.key()];
let aiToken=0,aiTimer=null,replayTimer=null,worker=null,drag=null,toastTimer=null;
let audio=null;
const sessions={};
const renderer=new Renderer($('lasers'));

function savePrefs(){try{localStorage.setItem('glass-chess-prefs',JSON.stringify({level:S.level,sound:S.sound}));}catch{}}
const colorName=c=>c===1?'White':'Black';
const levelName=l=>({casual:'Casual',club:'Club',ruthless:'Ruthless'})[l];

/* Sound */
function unlockAudio(){
 if(!S.sound)return;
 try{
  if(!audio){const AC=window.AudioContext||window.webkitAudioContext;if(AC)audio=new AC();}
  if(audio&&audio.state==='suspended')audio.resume().catch(()=>{});
 }catch{}
}
document.addEventListener('pointerdown',unlockAudio,{capture:true});
document.addEventListener('keydown',unlockAudio,{capture:true});
function tone(freq,delay=0,duration=.5,volume=.035,type='sine'){
 if(!audio||!S.sound)return;
 const t=audio.currentTime+delay;
 const o=audio.createOscillator(),g=audio.createGain();
 o.type=type;o.frequency.setValueAtTime(freq,t);
 g.gain.setValueAtTime(.0001,t);
 g.gain.exponentialRampToValueAtTime(volume,t+.006);
 g.gain.exponentialRampToValueAtTime(.0001,t+duration);
 o.connect(g);g.connect(audio.destination);
 o.start(t);o.stop(t+duration+.03);
}
function sound(kind){
 if(!S.sound||!audio||audio.state!=='running')return;
 if(kind==='select'){tone(1250,0,.12,.012);return;}
 if(kind==='move'){tone(880,0,.38,.028);tone(1320,.025,.48,.018);tone(1760,.04,.3,.009);}
 if(kind==='capture'){
   [1568,2093,2637,1175,3136].forEach((f,i)=>tone(f,i*.025,.3+i*.07,.018,'triangle'));
   const len=Math.floor(audio.sampleRate*.18),buf=audio.createBuffer(1,len,audio.sampleRate),d=buf.getChannelData(0);
   for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3);
   const src=audio.createBufferSource(),filter=audio.createBiquadFilter(),g=audio.createGain();
   src.buffer=buf;filter.type='highpass';filter.frequency.value=2800;g.gain.value=.045;
   src.connect(filter);filter.connect(g);g.connect(audio.destination);src.start();
 }
 if(kind==='check'||kind==='checkmate'){
   const notes=kind==='checkmate'?[523.25,659.25,783.99,1046.5,1318.5]:[659.25,830.61,987.77];
   notes.forEach((f,i)=>tone(f,.08+i*.065,kind==='checkmate'?1.5:.8,.027));
 }
}
function updateSound(){
 $('soundBtn').setAttribute('aria-pressed',String(S.sound));
 $('soundBtn').setAttribute('aria-label',S.sound?'Mute sound':'Enable sound');
 $('soundBtn').title=S.sound?'Mute sound':'Enable sound';
 $('soundBtn').innerHTML='<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/>'+(S.sound?'<path d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/>':'<path d="m16 9 5 6m0-6-5 6"/>')+'</svg>';
}

/* Board construction */
const tiles=[],markers=[],hits=[];
for(let v=0;v<64;v++){
 const tile=document.createElement('div');
 tile.className='tile '+((((v&7)+(v>>3))%2===0)?'light':'dark');
 $('tiles').appendChild(tile);tiles.push(tile);
 const mark=document.createElement('div');mark.className='marker';
 $('markers').appendChild(mark);markers.push(mark);
}
for(let v=0;v<64;v++){
 const hit=document.createElement('button');
 hit.type='button';hit.className='square';hit.setAttribute('role','gridcell');
 hit.dataset.view=String(v);hit.tabIndex=v===0?0:-1;
 $('hitgrid').appendChild(hit);hits.push(hit);
}
const actual=v=>S.flipped?63-v:v;
const view=s=>S.flipped?63-s:s;
function place(el,s){const v=view(s);el.style.left=((v&7)*12.5)+'%';el.style.top=((v>>3)*12.5)+'%';}

function canMove(){
 return !S.status?.over&&S.mode!=='replay'&&S.mode!=='lab'&&!S.thinking&&!S.pendingPromotion&&
 (S.mode==='local'||S.game.turn===S.human);
}
function selectedMoves(){return S.selected===null?[]:S.legal.filter(m=>m.from===S.selected);}
function moveTo(to){
 const ms=selectedMoves().filter(m=>m.to===to);
 return ms.find(m=>m.promotion===Q)||ms[0]||null;
}

function refreshLogic(){
 S.legal=S.game.legal();
 S.status=S.game.status(S.keys);
 if(S.status.over)S.legal=[];
}

function renderCoords(){
 const files=[...'abcdefgh'],ranks=['8','7','6','5','4','3','2','1'];
 if(S.flipped){files.reverse();ranks.reverse();}
 for(const id of ['coordsTop','coordsBottom'])$(id).innerHTML=files.map(f=>'<span>'+f+'</span>').join('');
 for(const id of ['coordsLeft','coordsRight'])$(id).innerHTML=ranks.map(f=>'<span>'+f+'</span>').join('');
}

function renderBoard(animation=null){
 const g=S.game,last=S.records[S.records.length-1]?.move;
 const moves=selectedMoves();
 const dest=new Set(moves.map(m=>m.to));
 renderCoords();
 let html='';
 for(let s=0;s<64;s++){
   const p=g.board[s];if(!p)continue;
   const v=view(s);
   let cls='piece '+(p>0?'white':'black');
   if(S.selected===s)cls+=' selected';
   if(S.preview&&S.preview.from===s)cls+=' origin-ghost';
   if(drag?.active&&drag.from===s)cls+=' dragging-origin';
   html+='<div class="'+cls+'" data-piece="'+s+'" style="left:'+((v&7)*12.5)+'%;top:'+((v>>3)*12.5)+'%">'+pieceSVG(p)+'</div>';
 }
 if(S.preview){
   const m=S.preview,v=view(m.to),p=m.promotion?m.promotion*Math.sign(m.piece):m.piece;
   html+='<div class="piece ghost '+(p>0?'white':'black')+'" style="left:'+((v&7)*12.5)+'%;top:'+((v>>3)*12.5)+'%">'+pieceSVG(p)+'</div>';
 }
 $('pieces').innerHTML=html;
 for(let v=0;v<64;v++){
   const s=actual(v),p=g.board[s];
   let cls='marker';
   if(last&&(last.from===s||last.to===s))cls+=' last';
   if(S.selected===s)cls+=' chosen';
   if(dest.has(s))cls+=p||moves.some(m=>m.to===s&&m.flag===2)?' capture-target':' move-target';
   if(S.preview&&S.preview.to===s)cls+=' preview-target';
   markers[v].className=cls;
   const h=hits[v];
   h.dataset.square=sqName(s);
   h.setAttribute('aria-label',sqName(s)+(p?', '+colorName(Math.sign(p))+' '+NAMES[Math.abs(p)]:', empty')+(dest.has(s)?', legal move':''));
   h.setAttribute('aria-selected',String(S.selected===s));
 }
 decorateTrainingBoard();
 if(animation){
   const animate=(from,to)=>{
     const el=$('pieces').querySelector('[data-piece="'+to+'"]');
     if(!el||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
     const a=view(from),b=view(to);
     const dx=((a&7)-(b&7))*100,dy=((a>>3)-(b>>3))*100;
     el.classList.add('moving');
     const frames=[{transform:'translate('+dx+'%,'+dy+'%) scale(1.04)'},{transform:'translate(0,0) scale(1)'}];
     if(S.lens==='bands'&&Math.abs(animation.piece)===N)frames.splice(1,0,{transform:'translate('+(dx*.5)+'%,'+(dy*.5-18)+'%) scale(1.1)',offset:.5});
     el.animate(frames,
       {duration:260,easing:'cubic-bezier(.2,.75,.25,1)'}).finished.then(()=>el.classList.remove('moving')).catch(()=>{});
   };
   animate(animation.from,animation.to);
   if(animation.flag===3)animate(animation.from+3,animation.from+1);
   if(animation.flag===4)animate(animation.from-4,animation.from-1);
 }
 renderLight();
}

function renderLight(){
 let display=S.game;
 if(S.preview){
   display=S.game.clone();
   display.make(S.preview);
 }
 const a=analyze(display);
 let beamLens=S.lens;
 if(S.mode==='lab')beamLens='crystal';
 else if(S.lens==='bands')beamLens=cognition.settings.stage===1?'battlefield':'crystal';
 const bands=bandState(display);
 $('board').classList.toggle('has-bands',!!bands||(S.mode==='lab')||(S.lens==='bands'&&cognition.settings.stage!==4));
 renderer.set({analysis:a,board:display.board,lens:S.lens,beamLens,flipped:S.flipped,selected:S.selected,preview:!!S.preview,bands});
 renderTraining();
 const total=64;
 const bar=$('territoryBar');
 bar.querySelector('.tw').style.width=(a.w/total*100)+'%';
 bar.querySelector('.tc').style.width=(a.contested/total*100)+'%';
 bar.querySelector('.tb').style.width=(a.b/total*100)+'%';
 bar.querySelector('.tn').style.width=(a.neutral/total*100)+'%';
 $('twCount').textContent=a.w;$('tcCount').textContent=a.contested;$('tbCount').textContent=a.b;
 $('neutralCount').textContent=S.preview?'Preview · '+sqName(S.preview.from)+' → '+sqName(S.preview.to):a.neutral+' neutral';
 bar.setAttribute('aria-label','White '+a.w+' squares, '+a.contested+' contested, Black '+a.b+' squares, '+a.neutral+' neutral');
 const balance=(a.w-a.b)/32;
 document.documentElement.style.setProperty('--cyan-ambient',String(.16+Math.max(-.07,Math.min(.09,balance*.12))));
 document.documentElement.style.setProperty('--red-ambient',String(.13+Math.max(-.06,Math.min(.09,-balance*.12))));
 document.body.classList.toggle('is-previewing',!!S.preview);
 return a;
}

function resultInfo(){
 const st=S.status;
 if(!st?.over)return null;
 switch(st.type){
  case 'checkmate':return {title:'Checkmate',text:colorName(st.winner)+' wins the game'};
  case 'stalemate':return {title:'Stalemate',text:'Draw — no legal moves remain'};
  case 'insufficient':return {title:'Draw',text:'Insufficient material to checkmate'};
  case 'repetition':return {title:'Draw',text:'Threefold repetition'};
  case 'fifty':return {title:'Draw',text:'Fifty-move rule'};
 }
}

function renderUI(){
 const g=S.game;
 document.body.dataset.mode=S.mode;
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.mode===S.mode)));
 document.querySelectorAll('[data-level]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.level===S.level)));
 document.querySelectorAll('[data-side]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.side)===S.human)));
 $('aiPanel').hidden=S.mode!=='ai';
 $('localPanel').hidden=S.mode!=='local';
 $('replayPanel').hidden=S.mode!=='replay';

 const bottom=S.flipped?-1:1;
 let material=0;
 for(const p of g.board)if(p&&Math.abs(p)!==K)material+=Math.sign(p)*VALUES[Math.abs(p)];
 for(const [prefix,c] of [['top',-bottom],['bottom',bottom]]){
   let name,sub;
   if(S.mode==='ai'){
     name=c===S.human?'You':levelName(S.level)+' opponent';
     sub=colorName(c)+(c===S.human?'':' · Computer');
   }else if(S.mode==='local'){
     name=colorName(c)+' player';sub=c===1?'Ice crystal':'Ruby crystal';
   }else{
     const game=GAMES[S.replayIndex];
     name=c===1?game.white:game.black;sub=colorName(c)+' · '+game.year;
   }
   $(prefix+'Name').textContent=name;
   $(prefix+'Sub').textContent=sub;
   $(prefix+'Avatar').innerHTML=pieceSVG(K*c);
   $(prefix+'Avatar').className='avatar '+(c===1?'white':'black');
   $(prefix+'Player').classList.toggle('active',!S.status.over&&g.turn===c);
   const captured=S.records.map(r=>r.move).filter(m=>m.captured&&Math.sign(m.piece)===c).map(m=>m.captured);
   captured.sort((a,b)=>VALUES[Math.abs(b)]-VALUES[Math.abs(a)]);
   const adv=Math.round(c*material/100);
   $(prefix+'Captured').innerHTML=captured.map(p=>'<span class="captured-piece">'+pieceSVG(p)+'</span>').join('')+(adv>0?'<b class="advantage">+'+adv+'</b>':'');
   $(prefix+'Captured').setAttribute('aria-label',colorName(c)+' captured: '+(captured.length?captured.map(p=>NAMES[Math.abs(p)]).join(', '):'none')+(adv>0?'; advantage '+adv:''));
 }

 const result=resultInfo();
 let status;
 if(result)status=result.title+' · '+result.text;
 else if(S.preview)status='Previewing '+S.game.san(S.preview)+(S.previewMode?' · Tap again to move':'');
 else if(S.thinking)status='Computer is thinking…';
 else if(S.mode==='replay'){
   const n=S.records.length;
   status=n?'Replay · '+Math.ceil(n/2)+(n%2?'. ':'… ')+S.records[n-1].san:'Replay · Starting position';
   if(S.status.check)status+=' · Check';
 }else{
   const who=S.mode==='ai'&&g.turn===S.human?'Your move':colorName(g.turn)+' to move';
   status=(S.status.check?'Check · ':'')+who;
 }
 $('statusText').textContent=status;
 $('turnStatus').className='turn-status '+(g.turn===1?'white-turn':'black-turn')+(S.status.check?' in-check':'')+(S.thinking?' thinking':'');

 $('resultBanner').hidden=!result;
 if(result){
   $('resultTitle').textContent=result.title;$('resultText').textContent=result.text;
   $('resultBtn').textContent=S.mode==='replay'?'Watch again':'New game';
 }
 $('undoBtn').disabled=!canUndo();
 $('previewBtn').setAttribute('aria-pressed',String(S.previewMode));
 $('previewBtn').disabled=S.mode==='replay'||!!S.status.over;
 $('tiltBtn').setAttribute('aria-pressed',String(S.tilt));
 $('tiltLabel').textContent=S.tilt?'2D':'3D';
 $('tiltBtn').setAttribute('aria-label',S.tilt?'Switch to 2D view':'Switch to 3D view');
 $('boardStage').classList.toggle('tilted',S.tilt);

 if(S.mode==='replay'){
   const game=GAMES[S.replayIndex];
   $('deckEyebrow').textContent=game.place.toUpperCase()+' · '+game.year;
   $('deckTitle').innerHTML='The art of<br><em>the brilliant move.</em>';
 }else{
   $('deckEyebrow').textContent='THE OBSIDIAN TABLE';
   $('deckTitle').innerHTML='Every move<br><em>changes the light.</em>';
 }
 renderHistory();
 renderReplay();
 renderTrainingUI();
}

function renderHistory(){
 const el=$('history');
 const n=S.records.length;
 $('moveCount').textContent=n?Math.ceil(n/2)+' '+(Math.ceil(n/2)===1?'move':'moves'):'0 moves';
 const list=S.mode==='replay'?S.replay.map(r=>r.san):S.records.map(r=>r.san);
 if(!list.length){
   el.innerHTML='<div class="history-empty"><span class="empty-crystal">◇</span><p>The board is set.<br><span>Make your first move to begin.</span></p></div>';
   return;
 }
 let html='<div class="history-grid">';
 for(let i=0;i<list.length;i+=2){
   html+='<span class="move-number">'+(i/2+1)+'.</span>';
   for(let j=i;j<i+2;j++){
     if(j>=list.length){html+='<span></span>';continue;}
     const current=j===n-1;
     if(S.mode==='replay')html+='<button class="history-move '+(current?'current ':'')+(j>=n?'future':'')+'" data-ply="'+(j+1)+'">'+list[j]+'</button>';
     else html+='<span class="history-move '+(current?'current':'')+'">'+list[j]+'</span>';
   }
 }
 el.innerHTML=html+'</div>';
 const cur=el.querySelector('.current');
 if(cur){
   const row=Math.floor((Array.from(el.querySelectorAll('.history-grid > *')).indexOf(cur))/3);
   const rows=el.querySelector('.history-grid');
   const first=rows.children[0];
   const step=cur.getBoundingClientRect().height+2;
   const visible=Math.max(1,Math.floor((el.clientHeight-12)/step));
   const start=Math.max(0,row-visible+1);
   el.scrollTop=start*step;
 }else el.scrollTop=0;
}

const lensText={
 battlefield:'Every piece casts light across the squares it controls.',
 tension:'Contested squares, threatened pieces, and checks stand out.',
 xray:'Dashed rays reveal hidden pins and skewers. Gold rings mark pinned pieces.',
 crystal:'Pure crystal. All attack beams and territory light are hidden.',
 bands:'Correlating bands show which enemy pieces can be captured in one to three moves.'
};
function setLens(lens){
 const changed=S.lens!==lens;
 S.lens=lens;
 if(changed){clearPrediction();T.hover=null;T.inspect=null;T.pulseAt=0;T.postUntil=0;armHesitation();}
 document.querySelectorAll('[data-lens]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lens===lens)));
 const a=renderLight();
 let text=lens==='bands'?STAGES[cognition.settings.stage].description:lensText[lens];
 if(lens==='xray')text+=' '+a.pins.size+' '+(a.pins.size===1?'pin':'pins')+', '+a.skewers.size+' '+(a.skewers.size===1?'skewer':'skewers')+'.';
 $('lensDescription').textContent=text;
}

function renderAll(animation=null){renderBoard(animation);renderUI();if(S.lens==='xray')setLens('xray');}

/* Game flow */
function cancelAI(){
 aiToken++;clearTimeout(aiTimer);aiTimer=null;S.thinking=false;
}
function clearSelection(){S.selected=null;S.preview=null;if(typeof T!=='undefined'){clearPrediction();T.inspect=null;}}
function cancelDrag(){
 if(drag?.floating)drag.floating.remove();
 drag=null;
}
function closePromotion(){
 S.pendingPromotion=null;
 if($('promotionDialog').open)$('promotionDialog').close();
}
function stopReplay(){
 S.playing=false;clearTimeout(replayTimer);replayTimer=null;
}
function resetGame(){
 if(S.mode==='lab'){newDrill();return;}
 resetTrainingTurn();
 cancelAI();stopReplay();cancelDrag();closePromotion();clearSelection();
 S.game=new Chess();S.records=[];S.keys=[S.game.key()];S.previewMode=false;
 S.flipped=S.mode==='ai'&&S.human===-1;
 $('effects').innerHTML='';
 if(S.mode==='replay')prepareReplay();
 refreshLogic();renderAll();scheduleAI();
}

function snapshot(){
 return {game:S.game.fen(),records:S.records.slice(),keys:S.keys.slice(),flipped:S.flipped,replayIndex:S.replayIndex};
}
function switchMode(mode){
 if(mode===S.mode)return;
 stopLabTimer();resetTrainingTurn();
 cancelAI();stopReplay();cancelDrag();closePromotion();clearSelection();
 if(S.mode!=='lab')sessions[S.mode]=snapshot();
 S.mode=mode;
 if(mode==='lab'){newDrill();return;}
 const saved=sessions[mode];
 if(saved){
   S.game=new Chess(saved.game);S.records=saved.records;S.keys=saved.keys;S.flipped=saved.flipped;
   S.replayIndex=saved.replayIndex;S.previewMode=false;
   if(mode==='replay')prepareReplay();
   $('effects').innerHTML='';
   refreshLogic();renderAll();scheduleAI();
 }else resetGame();
}

function applyMove(m,animate=true,audible=true){
 const before=S.game.fen();
 const trainingRecord=trainingBeforeMove(m);
 const san=S.game.san(m,S.game.legal());
 S.game.make(m);
 S.records.push({move:{...m},san,before,after:S.game.fen()});
 S.keys.push(S.game.key());
 clearSelection();
 refreshLogic();
 trainingAfterMove(m,trainingRecord);
 if(S.mode==='local'&&S.autoFlip){S.flipped=S.game.turn===-1;}
 renderAll(animate?m:null);
 if(audible){
   sound(m.captured?'capture':'move');
   if(m.captured&&S.lens==='bands'&&cognition.settings.stage!==4)horizonSound([1]);
   if(S.status.type==='checkmate')sound('checkmate');
   else if(S.status.check)sound('check');
 }
 if(animate&&m.captured)shatter(m.to,Math.sign(m.captured),false);
 if(S.status.type==='checkmate'&&animate)shatter(S.game.king(-S.status.winner),S.status.winner,true);
}

function commit(m){
 if(!canMove())return;
 if(m.promotion){
   S.pendingPromotion={from:m.from,to:m.to};
   S.preview=null;renderBoard();
   const c=S.game.turn;
   $('promotionOptions').innerHTML=[Q,R,B,N].map(t=>'<button data-promote="'+t+'" aria-label="Promote to '+NAMES[t]+'"><span class="promo-piece '+(c===1?'white':'black')+'">'+pieceSVG(c*t)+'</span><span>'+NAMES[t]+'</span></button>').join('');
   $('promotionDialog').showModal();
   return;
 }
 applyMove(m);
 scheduleAI();
}

function scheduleAI(){
 if(S.mode!=='ai'||S.status.over||S.game.turn===S.human)return;
 cancelAI();
 S.thinking=true;renderUI();
 const token=aiToken,started=performance.now();
 const fen=S.game.fen(),level=S.level,history=S.keys.slice();
 const finish=result=>{
   if(token!==aiToken)return;
   const wait=Math.max(0,180-(performance.now()-started));
   aiTimer=setTimeout(()=>{
     if(token!==aiToken)return;
     S.thinking=false;
     const m=result&&S.game.legal().find(x=>x.from===result.from&&x.to===result.to&&x.promotion===(result.promotion||0));
     if(m){applyMove(m);}
     else{renderAll();toast('The computer could not move. Start a new game or undo.');}
   },wait);
 };
 const fallback=()=>{
   if(token!==aiToken)return;
   aiTimer=setTimeout(()=>{if(token===aiToken)finish(chooseMove(fen,level,history));},0);
 };
 aiTimer=setTimeout(()=>{
   if(token!==aiToken)return;
   try{
     if(!worker)worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
     worker.onmessage=e=>{
       if(e.data.id!==aiToken)return;
       if(e.data.error)fallback();else finish(e.data.result);
     };
     worker.onerror=e=>{
       e.preventDefault();
       if(worker)worker.terminate();worker=null;
       fallback();
     };
     worker.postMessage({id:token,fen,level,history});
   }catch{fallback();}
 },0);
}

function canUndo(){
 if(S.mode==='replay')return S.records.length>0;
 if(S.mode==='local')return S.records.length>0;
 return S.records.some(r=>Math.sign(r.move.piece)===S.human);
}
function restore(count){
 resetTrainingTurn();
 S.records=S.records.slice(0,count);
 S.keys=S.keys.slice(0,count+1);
 S.game=new Chess(count?S.records[count-1].after:START);
 clearSelection();
 refreshLogic();
}
function undo(){
 if(S.mode==='replay'){stopReplay();seekReplay(S.records.length-1);return;}
 if(!canUndo())return;
 cancelAI();cancelDrag();closePromotion();
 let count=S.records.length-1;
 if(S.mode==='ai'){
   while(count>0&&Math.sign(S.records[count].move.piece)!==S.human)count--;
 }
 restore(count);
 if(S.mode==='local'&&S.autoFlip)S.flipped=S.game.turn===-1;
 $('effects').innerHTML='';
 renderAll();scheduleAI();
}

/* Replays */
function prepareReplay(){
 const game=GAMES[S.replayIndex],c=new Chess();
 S.replay=[];
 for(const san of game.list){
   const m=c.findSAN(san);
   if(!m)throw new Error('Invalid replay move: '+san);
   const before=c.fen();c.make(m);
   S.replay.push({move:{...m},san,before,after:c.fen(),key:c.key()});
 }
}
function loadReplay(index){
 stopLabTimer();resetTrainingTurn();
 cancelAI();stopReplay();cancelDrag();closePromotion();clearSelection();
 S.mode='replay';S.replayIndex=index;S.flipped=false;S.previewMode=false;
 prepareReplay();
 S.game=new Chess();S.records=[];S.keys=[S.game.key()];
 $('effects').innerHTML='';
 refreshLogic();renderAll();
}
function seekReplay(n,animate=false){
 if(S.mode!=='replay')return;
 resetTrainingTurn();
 n=Math.max(0,Math.min(S.replay.length,n));
 const prev=S.records.length;
 cancelDrag();clearSelection();
 if(animate&&n===prev+1){
   const m=S.game.legal().find(x=>{
     const r=S.replay[n-1].move;
     return x.from===r.from&&x.to===r.to&&x.promotion===r.promotion;
   });
   if(!m)throw new Error('Replay move is no longer legal');
   applyMove(m,true,true);
 }else{
   S.records=S.replay.slice(0,n).map(r=>({move:r.move,san:r.san,before:r.before,after:r.after}));
   S.keys=[new Chess().key(),...S.replay.slice(0,n).map(r=>r.key)];
   S.game=new Chess(n?S.replay[n-1].after:START);
   $('effects').innerHTML='';
   refreshLogic();renderAll();
 }
}
function replayTick(){
 if(!S.playing||S.mode!=='replay')return;
 if(S.records.length>=S.replay.length){stopReplay();renderReplay();return;}
 seekReplay(S.records.length+1,true);
 if(S.records.length>=S.replay.length){stopReplay();renderReplay();return;}
 replayTimer=setTimeout(replayTick,1100);
}
function renderReplay(){
 if(S.mode!=='replay')return;
 $('gameList').innerHTML=GAMES.map((g,i)=>'<button data-game="'+i+'" aria-pressed="'+(i===S.replayIndex)+'"><b>'+g.title.replace('The ','')+'</b><span>'+g.year+'</span></button>').join('');
 const g=GAMES[S.replayIndex],n=S.records.length;
 $('replayDescription').innerHTML='<b>'+g.opening+'</b><p>'+(n&&g.notes[n-1]?g.notes[n-1]:g.description)+'</p>';
 $('scrubber').max=String(S.replay.length);$('scrubber').value=String(n);
 $('scrubOutput').textContent=n+' / '+S.replay.length;
 $('replayFirst').disabled=n===0;$('replayPrev').disabled=n===0;
 $('replayNext').disabled=n===S.replay.length;$('replayLast').disabled=n===S.replay.length;
 $('replayPlay').setAttribute('aria-label',S.playing?'Pause replay':'Play replay');
 $('replayPlay').title=S.playing?'Pause replay':'Play replay';
 $('replayPlay').innerHTML=S.playing?
 '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h3v14H7zm7 0h3v14h-3z"/></svg>':
 '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m8 5 11 7-11 7V5Z"/></svg>';
}

/* Effects */
function shatter(s,color,big=false){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const layer=$('effects'),v=view(s);
 const burst=document.createElement('div');burst.className='burst'+(big?' big':'');
 burst.style.left=((v&7)+.5)*12.5+'%';burst.style.top=((v>>3)+.5)*12.5+'%';
 const count=big?28:12;
 for(let i=0;i<count;i++){
   const shard=document.createElement('i');
   const angle=Math.random()*Math.PI*2,dist=(big?45:18)+Math.random()*(big?150:45);
   shard.style.setProperty('--dx',Math.cos(angle)*dist+'px');
   shard.style.setProperty('--dy',Math.sin(angle)*dist+'px');
   shard.style.setProperty('--rot',Math.random()*360+'deg');
   shard.style.background=big?(i%2?'#ffe8ad':'#c4f3ff'):(color===1?'#a5edff':'#ff8fa6');
   burst.appendChild(shard);
 }
 layer.appendChild(burst);
 if(big){const flash=document.createElement('div');flash.className='flash';layer.appendChild(flash);setTimeout(()=>flash.remove(),1000);}
 setTimeout(()=>burst.remove(),1100);
}

/* Input */
function squareFromEvent(e){
 const el=document.elementFromPoint(e.clientX,e.clientY)?.closest('.square');
 return el&&$('hitgrid').contains(el)?actual(Number(el.dataset.view)):null;
}
function setPreview(m){
 if(S.preview===m)return;
 if(S.preview&&m&&S.preview.from===m.from&&S.preview.to===m.to)return;
 S.preview=m||null;
 if(S.preview&&S.lens==='bands'&&cognition.settings.stage!==4&&!T.pending){
   const g=S.game.clone();g.make(S.preview);
   const h=getHorizons(g).pieces[S.preview.to];
   if(h)horizonSound(h.targets.length?[h.targets[0].depth]:[]);
 }
 renderBoard();renderUI();
}
function select(s){
 S.selected=s;S.preview=null;
 beginPrediction(s);
 if(!(S.lens==='bands'&&cognition.settings.stage!==4))sound('select');
 if(S.lens==='bands'&&cognition.settings.stage!==4){
   const turn=S.game.fen();
   if(T.peripheralTurn!==turn){
     T.peripheralTurn=turn;
     const c=Math.sign(S.game.board[s]);
     let peripheral=null;
     const checks=analyze(S.game).checks;
     const ownCheck=checks.find(x=>Math.sign(S.game.board[x.king])===c);
     if(ownCheck)peripheral=ownCheck.king;
     else{
       for(const r of analyze(S.game).rays){
         if(r.color===-c&&[B,R,Q].includes(r.type)&&S.game.board[r.to]*c>0&&r.to!==s&&
            ((r.to&7)<=1||(r.to&7)>=6)){peripheral=r.to;break;}
       }
     }
     T.peripheral=peripheral;T.peripheralAt=performance.now();
   }
 }
 renderBoard();renderUI();
}
function inspectBands(s){
 if(S.lens!=='bands'||S.mode==='lab'||cognition.settings.stage===4)return false;
 if(S.game.board[s]){
   // Cycle through attackers when tapping an enemy piece that cannot be captured now.
   const threats=getHorizons().threats[s];
   if(threats.length){
     const i=threats.findIndex(t=>t.from===T.inspect);
     T.inspect=threats[(i+1)%threats.length].from;
   }else T.inspect=T.inspect===s?null:s;
   S.selected=null;S.preview=null;clearPrediction();
   if(cognition.settings.predict&&S.mode!=='replay'){
     const inspected=T.inspect;
     T.pending=true;
     T.predictTimer=setTimeout(()=>{
       clearPrediction();T.flashAt=performance.now();
       soundForPiece(inspected);renderLight();renderTraining();
     },1200);
   }else soundForPiece(T.inspect);
   renderBoard();renderUI();return true;
 }
 if(T.inspect!==null){T.inspect=null;renderBoard();renderUI();return true;}
 return false;
}
function activate(s,wasSelected=false){
 if(!canMove()){inspectBands(s);return;}
 const p=S.game.board[s];
 const m=moveTo(s);
 if(m){
   if(S.previewMode&&!(S.preview&&S.preview.to===s)){setPreview(m);return;}
   commit(m);return;
 }
 if(p*S.game.turn>0){
   if(S.selected===s&&wasSelected){clearSelection();renderBoard();renderUI();}
   else select(s);
 }else{
   if(inspectBands(s))return;
   clearSelection();renderBoard();renderUI();
 }
}

$('hitgrid').addEventListener('pointerdown',e=>{
 if(e.button!==0||!canMove())return;
 const h=e.target.closest('.square');if(!h)return;
 const s=actual(Number(h.dataset.view));
 hits.forEach(x=>x.tabIndex=-1);h.tabIndex=0;
 const p=S.game.board[s];
 drag={from:s,pointer:e.pointerId,x:e.clientX,y:e.clientY,active:false,floating:null,
   own:p*S.game.turn>0,wasSelected:S.selected===s,type:e.pointerType};
 $('hitgrid').setPointerCapture(e.pointerId);
 if(drag.own&&S.selected!==s)select(s);
});
$('hitgrid').addEventListener('pointermove',e=>{
 if(drag&&e.pointerId===drag.pointer){
   if(drag.own&&!drag.active&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>7){
     drag.active=true;
     const f=document.createElement('div');
     const p=S.game.board[drag.from];
     f.className='drag-piece '+(p>0?'white':'black');
     const size=$('board').clientWidth/8;
     f.style.width=size+'px';f.style.height=size+'px';
     f.innerHTML=pieceSVG(p);document.body.appendChild(f);drag.floating=f;
     renderBoard();
   }
   if(drag.active){
     drag.floating.style.left=e.clientX+'px';drag.floating.style.top=e.clientY+'px';
     const s=squareFromEvent(e);
     setPreview(s===null?null:moveTo(s));
   }
   return;
 }
 if(e.pointerType==='mouse'&&canMove()&&S.selected!==null){
   const h=e.target.closest('.square');
   const s=h?actual(Number(h.dataset.view)):null;
   const m=s===null?null:moveTo(s);
   if(!S.previewMode||m)setPreview(m);
 }
});
$('hitgrid').addEventListener('pointerup',e=>{
 if(!drag||e.pointerId!==drag.pointer)return;
 const d=drag,s=squareFromEvent(e);
 cancelDrag();
 if($('hitgrid').hasPointerCapture(e.pointerId))$('hitgrid').releasePointerCapture(e.pointerId);
 if(d.active){
   const m=s===null?null:moveTo(s);
   S.preview=null;
   if(m)commit(m);
   else{renderBoard();renderUI();}
   return;
 }
 if(s!==d.from){renderBoard();return;}
 activate(s,d.wasSelected);
});
function abortPointer(){
 if(!drag)return;
 cancelDrag();S.preview=null;renderBoard();renderUI();
}
$('hitgrid').addEventListener('pointercancel',abortPointer);
$('hitgrid').addEventListener('lostpointercapture',()=>{if(drag)abortPointer();});
$('hitgrid').addEventListener('pointerleave',e=>{
 if(!drag&&e.pointerType==='mouse'&&!S.previewMode&&S.preview)setPreview(null);
});
$('hitgrid').addEventListener('click',e=>{
 if(e.detail!==0)return;
 const h=e.target.closest('.square');if(!h)return;
 const s=actual(Number(h.dataset.view));
 activate(s,S.selected===s);
});

/* Controls */
document.querySelectorAll('[data-lens]').forEach(b=>b.addEventListener('click',()=>setLens(b.dataset.lens)));
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>switchMode(b.dataset.mode)));
document.querySelectorAll('[data-level]').forEach(b=>b.addEventListener('click',()=>{
 S.level=b.dataset.level;savePrefs();renderUI();
}));
document.querySelectorAll('[data-side]').forEach(b=>b.addEventListener('click',()=>{
 const side=Number(b.dataset.side);
 if(side===S.human)return;
 S.human=side;resetGame();
}));
$('autoFlip').addEventListener('change',e=>{
 S.autoFlip=e.target.checked;
 if(S.autoFlip&&S.mode==='local'){S.flipped=S.game.turn===-1;renderAll();}
});
$('undoBtn').addEventListener('click',undo);
$('flipBtn').addEventListener('click',()=>{cancelDrag();S.flipped=!S.flipped;renderAll();});
$('tiltBtn').addEventListener('click',()=>{S.tilt=!S.tilt;renderUI();});
$('previewBtn').addEventListener('click',()=>{
 S.previewMode=!S.previewMode;S.preview=null;renderBoard();renderUI();
 if(S.previewMode)toast('Preview on: choose a destination to inspect it, then choose it again to move.');
});
$('soundBtn').addEventListener('click',()=>{S.sound=!S.sound;savePrefs();unlockAudio();updateSound();if(S.sound)sound('select');});
$('helpBtn').addEventListener('click',()=>{stopReplay();renderReplay();$('helpDialog').showModal();});

let setup={mode:'ai',level:'club',human:1};
function renderSetup(){
 document.querySelectorAll('[data-setup-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.setupMode===setup.mode)));
 document.querySelectorAll('[data-setup-level]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.setupLevel===setup.level)));
 document.querySelectorAll('[data-setup-side]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.setupSide)===setup.human)));
 $('setupAI').hidden=setup.mode!=='ai';
 $('startBtn').textContent=setup.mode==='replay'?'Start replay':setup.mode==='lab'?'Start drill':'Start game';
}
function openNew(){
 stopReplay();renderReplay();
 setup={mode:S.mode,level:S.level,human:S.human};renderSetup();$('newDialog').showModal();
}
$('newBtn').addEventListener('click',openNew);
$('resultBtn').addEventListener('click',()=>{if(S.mode==='replay')loadReplay(S.replayIndex);else openNew();});
document.querySelectorAll('[data-setup-mode]').forEach(b=>b.addEventListener('click',()=>{setup.mode=b.dataset.setupMode;renderSetup();}));
document.querySelectorAll('[data-setup-level]').forEach(b=>b.addEventListener('click',()=>{setup.level=b.dataset.setupLevel;renderSetup();}));
document.querySelectorAll('[data-setup-side]').forEach(b=>b.addEventListener('click',()=>{setup.human=Number(b.dataset.setupSide);renderSetup();}));
$('startBtn').addEventListener('click',()=>{
 stopLabTimer();
 S.mode=setup.mode;S.level=setup.level;S.human=setup.human;savePrefs();
 delete sessions[S.mode];
 $('newDialog').close();resetGame();
});
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$(b.dataset.close).close()));
document.querySelectorAll('dialog').forEach(d=>{
 let backdropPressed=false;
 d.addEventListener('pointerdown',e=>{backdropPressed=e.target===d;});
 d.addEventListener('click',e=>{
 if(e.target!==d||!backdropPressed)return;
 backdropPressed=false;
 const r=d.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){
   if(d.id==='promotionDialog')closePromotion();else d.close();
 }
 });
});
$('promotionOptions').addEventListener('click',e=>{
 const b=e.target.closest('[data-promote]');if(!b||!S.pendingPromotion)return;
 const pending=S.pendingPromotion;
 const m=S.game.legal().find(x=>x.from===pending.from&&x.to===pending.to&&x.promotion===Number(b.dataset.promote));
 closePromotion();
 if(m){applyMove(m);scheduleAI();}
});
$('promotionCancel').addEventListener('click',closePromotion);
$('promotionDialog').addEventListener('cancel',()=>{S.pendingPromotion=null;});

$('gameList').addEventListener('click',e=>{const b=e.target.closest('[data-game]');if(b)loadReplay(Number(b.dataset.game));});
$('history').addEventListener('click',e=>{const b=e.target.closest('[data-ply]');if(b){stopReplay();seekReplay(Number(b.dataset.ply));}});
const replayAction=(id,fn)=>$(id).addEventListener('click',()=>{stopReplay();fn();renderReplay();});
replayAction('replayFirst',()=>seekReplay(0));
replayAction('replayPrev',()=>seekReplay(S.records.length-1));
replayAction('replayNext',()=>seekReplay(S.records.length+1,true));
replayAction('replayLast',()=>seekReplay(S.replay.length));
$('replayPlay').addEventListener('click',()=>{
 if(S.playing){stopReplay();renderReplay();return;}
 if(S.records.length>=S.replay.length)seekReplay(0);
 S.playing=true;renderReplay();replayTimer=setTimeout(replayTick,250);
});
$('scrubber').addEventListener('input',e=>{stopReplay();seekReplay(Number(e.target.value));});

document.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.target.matches('input,select,textarea'))return;
 if(['1','2','3','4','5'].includes(e.key)){setLens(['battlefield','tension','xray','crystal','bands'][Number(e.key)-1]);return;}
 if(e.key==='Escape'){clearSelection();clearPrediction();T.inspect=null;renderBoard();renderUI();return;}
 const focused=e.target.closest?.('.square');
 if(S.mode==='replay'&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){
   e.preventDefault();stopReplay();seekReplay(S.records.length+(e.key==='ArrowRight'?1:-1),e.key==='ArrowRight');return;
 }
 if(focused&&e.key.startsWith('Arrow')){
   e.preventDefault();
   let v=Number(focused.dataset.view),f=v&7,r=v>>3;
   if(e.key==='ArrowLeft')f=Math.max(0,f-1);
   if(e.key==='ArrowRight')f=Math.min(7,f+1);
   if(e.key==='ArrowUp')r=Math.max(0,r-1);
   if(e.key==='ArrowDown')r=Math.min(7,r+1);
   v=r*8+f;hits.forEach(h=>h.tabIndex=-1);hits[v].tabIndex=0;hits[v].focus();
   if(canMove())setPreview(moveTo(actual(v)));
 }
});

function toast(message){
 const el=$('toast');el.textContent=message;el.hidden=false;
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,2400);
}


/* Glass Chess v2 — cognitive training */
let trainingStorage=null;
try{trainingStorage=window.localStorage;}catch{}
const cognition=new Cognition(trainingStorage);
const T={
 hover:null,inspect:null,pending:false,predictTimer:null,flashAt:0,
 pulseAt:0,pulseTimer:null,hesitationTimer:null,turnStarted:performance.now(),
 postUntil:0,postTimer:null,lab:null,labTimer:null,labChoice:'2',labPace:0,
 peripheral:null,peripheralAt:0,peripheralTurn:'',lastSound:0,cache:new Map()
};

function bandActive(){return S.mode==='lab'||S.lens==='bands';}
function getHorizons(g=S.game){
 const key=g.fen();
 if(T.cache.has(key))return T.cache.get(key);
 const data=computeBoardHorizons(g);
 T.cache.set(key,data);
 if(T.cache.size>40)T.cache.delete(T.cache.keys().next().value);
 return data;
}
function horizonSound(depths){
 if(!S.sound||!audio||audio.state!=='running')return;
 const unique=[...new Set(depths)].filter(d=>d>=1&&d<=3).sort();
 const now=performance.now();
 if(now-T.lastSound<90)return;
 T.lastSound=now;
 unique.forEach((d,i)=>{
   const delay=i*.075;
   if(d===1){
     tone(1046.5,delay,.32,.025);
     tone(2093,delay,.16,.009);
   }else if(d===2){
     tone(523.25,delay,.48,.022,'triangle');
     tone(783.99,delay+.015,.52,.018);
   }else{
     tone(130.81,delay,.65,.045);
     tone(261.63,delay+.015,.55,.02);
   }
 });
}
function soundForPiece(s){
 if(!bandActive()||s===null||s===undefined)return;
 const h=getHorizons().pieces[s];
 if(h)horizonSound(h.targets.map(t=>t.depth));
}

function clearPrediction(){
 clearTimeout(T.predictTimer);T.predictTimer=null;T.pending=false;
}
function beginPrediction(s){
 clearPrediction();
 T.inspect=null;
 if(S.mode==='lab'||S.lens!=='bands'||cognition.settings.stage===4)return;
 if(cognition.settings.predict){
   T.pending=true;
   T.predictTimer=setTimeout(()=>revealPrediction(),1200);
 }else soundForPiece(s);
}
function revealPrediction(playSound=true){
 if(!T.pending)return;
 clearPrediction();
 T.flashAt=performance.now();
 if(playSound)soundForPiece(S.selected!==null?S.selected:T.inspect);
 renderLight();renderTraining();
}
function pulseBands(){
 if(S.lens!=='bands'||cognition.settings.stage!==3||S.mode==='lab')return;
 T.pulseAt=performance.now();
 clearTimeout(T.pulseTimer);
 renderLight();renderTraining();
 T.pulseTimer=setTimeout(()=>{T.pulseAt=0;renderLight();renderTraining();},3250);
}
function armHesitation(){
 clearTimeout(T.hesitationTimer);T.hesitationTimer=null;
 T.turnStarted=performance.now();
 if(S.lens!=='bands'||cognition.settings.stage!==3||!canMove())return;
 T.hesitationTimer=setTimeout(()=>{
   if(canMove()&&S.lens==='bands'&&cognition.settings.stage===3)pulseBands();
 },4000);
}
function resetTrainingTurn(){
 clearPrediction();
 T.hover=null;T.inspect=null;T.pulseAt=0;
 clearTimeout(T.pulseTimer);
 clearTimeout(T.postTimer);T.postUntil=0;
 armHesitation();
}
function showPostCheck(){
 if(S.mode==='lab')return;
 T.postUntil=performance.now()+2600;
 T.flashAt=performance.now();
 clearTimeout(T.postTimer);
 T.postTimer=setTimeout(()=>{T.postUntil=0;renderLight();renderTraining();},2650);
 renderLight();renderTraining();
}
function trainingBeforeMove(m){
 if(S.mode==='lab'||S.mode==='replay')return null;
 const human=S.mode==='local'||(S.mode==='ai'&&Math.sign(m.piece)===S.human);
 if(!human)return null;
 const data=S.lens==='bands'?getHorizons():null;
 return {evaluation:evaluateMove(S.game,m,data),elapsed:performance.now()-T.turnStarted};
}
function trainingAfterMove(m,record){
 resetTrainingTurn();
 if(!record||S.lens!=='bands')return;
 const stage=cognition.settings.stage;
 if(stage===3){
   cognition.recordMove(record.evaluation);
   if(!record.evaluation.accurate){
     pulseBands();
     const key=record.evaluation.geometry;
     if(key&&cognition.settings.adaptive){cognition.recordGeometry(key,false);cognition.save();}
   }
 }
 if(stage===4&&cognition.settings.postCheck)showPostCheck();
}

function bandState(display){
 if(!bandActive())return null;
 if(S.mode==='lab'){
   const l=T.lab;
   if(!l||!l.result)return null;
   return {data:getHorizons(display),focus:l.drill.start,only:l.drill.start,opacity:1,
     flashAt:T.flashAt,contrast:cognition.settings.contrast,feedback:l.result};
 }
 const stage=cognition.settings.stage;
 const checking=stage===4&&performance.now()<T.postUntil;
 if(stage===4&&!checking)return null;
 const predicting=cognition.settings.predict&&S.mode!=='replay';
 if(T.pending)return null;
 // In prediction mode the overview stays hidden until a piece is selected and revealed.
 if(predicting&&S.selected===null&&!checking)return null;

 const data=getHorizons(display);
 let focus=null;
 if(S.preview)focus=S.preview.to;
 else if(T.inspect!==null)focus=T.inspect;
 else if(S.selected!==null)focus=S.selected;
 else if(T.hover!==null)focus=T.hover;

 let opacity=stage===3?cognition.shadowOpacity():1;
 return {data,focus,opacity,flashAt:T.flashAt,pulseAt:stage===3?T.pulseAt:0,
   contrast:cognition.settings.contrast,peripheral:T.peripheral,peripheralAt:T.peripheralAt};
}

function setStage(stage){
 stage=Number(stage);
 cognition.set('stage',stage);
 clearPrediction();
 T.pulseAt=0;T.postUntil=0;
 setLens('bands');
 if(S.selected!==null&&cognition.settings.predict)beginPrediction(S.selected);
 armHesitation();
 renderBoard();renderUI();
}

function renderTraining(){
 if(!$('trainingSection'))return;
 const active=S.lens==='bands'&&S.mode!=='lab';
 const stage=cognition.settings.stage;
 document.querySelectorAll('[data-stage]').forEach(b=>b.setAttribute('aria-pressed',String(active&&Number(b.dataset.stage)===stage)));
 $('trainingSection').hidden=S.mode==='lab';
 $('bandGuide').hidden=!active;
 $('predictToggle').checked=cognition.settings.predict;
 $('postCheckToggle').checked=cognition.settings.postCheck;
 $('contrastToggle').checked=cognition.settings.contrast;
 $('adaptiveToggle').checked=cognition.settings.adaptive;
 $('revealBands').hidden=!(active&&T.pending);
 $('checkMoveBtn').hidden=!(active&&stage===4&&S.records.length);
 const status=$('trainingStatus');
 status.hidden=!(active&&(stage===3||T.pending));
 if(active&&T.pending)status.textContent='Predict the captures… bands appear in a moment. Tap again to reveal.';
 else if(active&&stage===3){
   const pulsing=T.pulseAt&&performance.now()-T.pulseAt<3200;
   status.textContent='Assistance '+Math.round(cognition.shadowOpacity()*100)+'%'+(pulsing?' · Guidance returning':' · Fades with accurate moves');
 }
 const detail=$('bandDetail');
 let html='';
 if(active&&stage!==4&&!T.pending){
   let display=S.game,focus=T.inspect!==null?T.inspect:S.selected!==null?S.selected:T.hover;
   if(S.preview){display=S.game.clone();display.make(S.preview);focus=S.preview.to;}
   if(focus!==null&&display.board[focus]){
     const h=getHorizons(display).pieces[focus];
     html='<b>'+(S.preview?'Preview · ':'')+colorName(Math.sign(h.piece))+' '+NAMES[Math.abs(h.piece)]+' '+sqName(focus)+'</b>'+
       '<div class="detail-counts">'+h.counts.map((n,i)=>'<span class="h'+(i+1)+'"><b>'+n+'</b> in '+(i+1)+(i?' moves':' move')+'</span>').join('')+'</div>';
   }
 }
 detail.innerHTML=html;detail.hidden=!html;
}

function decorateTrainingBoard(){
 const active=bandActive();
 const visible=active&&(S.mode==='lab'||cognition.settings.stage!==4||performance.now()<T.postUntil);
 $('board').classList.toggle('has-bands',!!visible);
 $('board').classList.toggle('lab-board',S.mode==='lab');
 if(S.mode==='lab'&&T.lab){
   const l=T.lab;
   for(let v=0;v<64;v++){
     const s=actual(v),p=S.game.board[s];
     let cls='marker';
     if(s===l.drill.start)cls+=' chosen lab-origin';
     if(!l.result&&l.selected.has(s))cls+=' lab-picked';
     if(l.result){
       if(l.result.hits.includes(s))cls+=' lab-hit';
       if(l.result.missed.includes(s))cls+=' lab-missed';
       if(l.result.wrong.includes(s))cls+=' lab-wrong';
     }
     markers[v].className=cls;
     const h=hits[v];
     let label=sqName(s)+(p?', '+colorName(Math.sign(p))+' '+NAMES[Math.abs(p)]:', empty');
     if(s===l.drill.start)label+=', training piece';
     if(l.selected.has(s))label+=', marked';
     if(l.result){
       const target=l.result.horizon.targets.find(x=>x.square===s);
       if(target)label+=', capture in '+target.depth+(target.depth===1?' move':' moves');
       if(l.result.missed.includes(s))label+=', missed';
       if(l.result.wrong.includes(s))label+=', incorrect selection';
     }
     h.setAttribute('aria-label',label);
     h.setAttribute('aria-selected',String(l.selected.has(s)||s===l.drill.start));
   }
 }else if(active&&S.lens==='bands'&&cognition.settings.stage!==4&&!T.pending&&
          !(cognition.settings.predict&&S.selected===null&&S.mode!=='replay')){
   const data=getHorizons();
   for(let v=0;v<64;v++){
     const s=actual(v),h=data.pieces[s];
     if(!h)continue;
     const extra=h.targets.length?', possible captures: '+h.counts.map((n,i)=>n+' in '+(i+1)+(i?' moves':' move')).join(', '):'';
     if(extra)hits[v].setAttribute('aria-label',hits[v].getAttribute('aria-label')+extra);
   }
 }
}

/* Brain Lab */
function stopLabTimer(){clearInterval(T.labTimer);T.labTimer=null;}
function newDrill(){
 stopLabTimer();cancelAI();cancelDrag();clearSelection();clearPrediction();
 const drill=cognition.generateDrill(T.labChoice==='mixed'?'mixed':Number(T.labChoice));
 T.lab={drill,selected:new Set(),result:null,started:performance.now(),pace:T.labPace};
 S.game=new Chess(drill.fen);S.records=[];S.keys=[S.game.key()];
 S.flipped=drill.flipped;S.previewMode=false;S.legal=[];
 S.status={over:false,type:'playing',winner:0,check:false};
 $('effects').innerHTML='';
 T.hover=null;T.inspect=null;T.flashAt=0;
 if(T.labPace){
   T.labTimer=setInterval(()=>{
     if(S.mode!=='lab'||!T.lab||T.lab.result){stopLabTimer();return;}
     updateLabTimer();
     if(performance.now()-T.lab.started>=T.lab.pace*1000)submitLab(true);
   },100);
 }
 renderAll();
}
function toggleLabTarget(s){
 const l=T.lab;
 if(!l||l.result||s===null)return;
 if(S.game.board[s]*l.drill.color>=0)return;
 if(l.selected.has(s))l.selected.delete(s);else l.selected.add(s);
 sound('select');
 renderBoard();renderLab();
}
function submitLab(timedOut=false){
 const l=T.lab;
 if(S.mode!=='lab'||!l||l.result)return;
 stopLabTimer();
 l.result=cognition.submitDrill(l.drill,[...l.selected],performance.now()-l.started,timedOut);
 T.flashAt=performance.now();
 horizonSound(l.result.horizon.targets.map(t=>t.depth));
 renderAll();
}
function updateLabTimer(){
 const l=T.lab;if(!l)return;
 const timer=$('labTimer'),track=$('labTimerTrack');
 if(!l.pace){timer.textContent='Untimed';track.hidden=true;timer.classList.remove('urgent');return;}
 const remaining=l.result?0:Math.max(0,l.pace*1000-(performance.now()-l.started));
 timer.textContent=l.result?'Complete':Math.ceil(remaining/1000)+' sec';
 timer.classList.toggle('urgent',!l.result&&remaining<=2000);
 track.hidden=!!l.result;
 $('labTimerFill').style.width=(remaining/(l.pace*1000)*100)+'%';
}
function renderLab(){
 $('labPanel').hidden=S.mode!=='lab';
 if(S.mode!=='lab'||!T.lab)return;
 const l=T.lab,d=l.drill,name=NAMES[d.type];
 $('labPieces').innerHTML=[...PIECE_TYPES.map(String),'mixed'].map(k=>{
   const t=Number(k);
   return '<button data-drill="'+k+'" aria-pressed="'+(T.labChoice===k)+'" aria-label="'+(k==='mixed'?'Mixed pieces':NAMES[t])+'">'+
    (k==='mixed'?'<span class="mixed-symbol">◇</span>':pieceSVG(t))+'<span>'+(k==='mixed'?'Mixed':NAMES[t])+'</span></button>';
 }).join('');
 document.querySelectorAll('[data-pace]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.pace)===T.labPace)));
 $('labPrompt').innerHTML='Tap every enemy piece this <b>'+name+'</b> on <b>'+sqName(d.start)+'</b> can capture within 1–3 moves.';
 $('labSubmit').hidden=!!l.result;
 $('labNext').hidden=!l.result;
 $('labSubmit').textContent='Reveal answer'+(l.selected.size?' · '+l.selected.size+' selected':'');
 const fb=$('labFeedback');fb.hidden=!l.result;
 if(l.result){
   const r=l.result;
   const title=r.perfect?'Perfect reading':r.timedOut?'Time is up':Math.round(r.accuracy*100)+'% accurate';
   const routes=r.horizon.targets.map(t=>'<li><i class="h'+t.depth+'"></i><span>'+t.path.map(sqName).join(' → ')+'</span><b>'+t.depth+(t.depth===1?' move':' moves')+'</b></li>').join('');
   fb.innerHTML='<strong>'+title+'</strong><div class="feedback-counts"><span>✓ '+r.hits.length+' found</span><span>! '+r.missed.length+' missed</span><span>× '+r.wrong.length+' incorrect</span></div><ul>'+routes+'</ul>';
 }
 $('cortexSummary').textContent=cognition.data.drills+' '+(cognition.data.drills===1?'drill':'drills')+(cognition.data.streak?' · '+cognition.data.streak+' streak':'');
 $('cortexProfile').innerHTML=PIECE_TYPES.map(t=>{
   const m=cognition.mastery(t);
   return '<div class="cortex-row" data-mastery="'+LETTERS[t]+'"><span>'+NAMES[t]+'</span><div class="cortex-bar" role="meter" aria-label="'+NAMES[t]+' mastery" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+(m??0)+'"><i style="width:'+(m??0)+'%"></i></div><b>'+(m===null?'—':m+'%')+'</b></div>';
 }).join('');
 const weak=cognition.weakest();
 $('cortexFocus').textContent=!cognition.settings.adaptive?'Adaptive tracking is paused.':
   weak.length?'Reviewing: '+weak.slice(0,2).map(geometryLabel).join(' · '):
   cognition.data.drills?'New boards will adapt to your results.':'Your results shape the next boards. Every board is new.';
 updateLabTimer();
}

function renderTrainingUI(){
 renderTraining();renderLab();
 if(S.mode!=='lab'||!T.lab)return;
 const d=T.lab.drill;
 for(const [prefix,c] of [['top',S.flipped?1:-1],['bottom',S.flipped?-1:1]]){
   $(prefix+'Name').textContent=c===d.color?'Training piece':'Enemy pieces';
   $(prefix+'Sub').textContent=colorName(c)+(c===d.color?' · '+NAMES[d.type]:' · Brain Lab');
   $(prefix+'Player').classList.toggle('active',c===d.color&&!T.lab.result);
   $(prefix+'Captured').innerHTML='';
   $(prefix+'Captured').setAttribute('aria-label','No captured pieces');
 }
 $('statusText').textContent=T.lab.result?'Brain Lab · Answer revealed':'Brain Lab · Select all reachable enemy pieces';
 $('resultBanner').hidden=true;
 $('undoBtn').disabled=true;$('previewBtn').disabled=true;
 $('deckEyebrow').textContent='BRAIN LAB';
 $('deckTitle').innerHTML='See further.<br><em>Play from instinct.</em>';
}

function initTrainingControls(){
 document.querySelectorAll('[data-stage]').forEach(b=>b.addEventListener('click',()=>setStage(b.dataset.stage)));
 $('trainingSettingsBtn').addEventListener('click',()=>{
   const el=$('trainingSettings');el.hidden=!el.hidden;
   $('trainingSettingsBtn').setAttribute('aria-expanded',String(!el.hidden));
 });
 for(const [id,key] of [['predictToggle','predict'],['postCheckToggle','postCheck'],['contrastToggle','contrast'],['adaptiveToggle','adaptive']]){
   $(id).addEventListener('change',e=>{
     cognition.set(key,e.target.checked);
     clearPrediction();
     if(key==='predict'&&e.target.checked&&S.selected!==null)beginPrediction(S.selected);
     renderBoard();renderUI();
   });
 }
 $('revealBands').addEventListener('click',()=>revealPrediction());
 $('checkMoveBtn').addEventListener('click',showPostCheck);
 $('resetFadeBtn').addEventListener('click',()=>{
   cognition.data.shadow={level:0,streak:0};cognition.save();
   T.pulseAt=0;armHesitation();renderLight();renderTraining();
 });
 $('exportProfileBtn').addEventListener('click',()=>{
   const blob=new Blob([JSON.stringify(cognition.data,null,2)],{type:'application/json'});
   const url=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=url;a.download='glass-chess-training.json';a.click();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 $('resetProfileBtn').addEventListener('click',()=>{
   if(!window.confirm('Reset your Brain Lab mastery and training history?'))return;
   cognition.reset();renderAll();
 });
 $('labPieces').addEventListener('click',e=>{
   const b=e.target.closest('[data-drill]');if(!b)return;
   T.labChoice=b.dataset.drill;newDrill();
 });
 document.querySelectorAll('[data-pace]').forEach(b=>b.addEventListener('click',()=>{
   T.labPace=Number(b.dataset.pace);newDrill();
 }));
 $('labSubmit').addEventListener('click',()=>submitLab(false));
 $('labNext').addEventListener('click',newDrill);

 const grid=$('hitgrid');
 for(const type of ['pointerdown','pointerup','pointermove','pointercancel','click']){
   grid.addEventListener(type,e=>{
     if(S.mode!=='lab')return;
     e.stopImmediatePropagation();
     if(type==='pointerup'&&e.button===0){
       const h=e.target.closest('.square');
       if(h)toggleLabTarget(actual(Number(h.dataset.view)));
     }else if(type==='click'&&e.detail===0){
       const h=e.target.closest('.square');
       if(h)toggleLabTarget(actual(Number(h.dataset.view)));
     }
   },{capture:true});
 }
 // A second tap on the selected piece reveals a pending prediction.
 grid.addEventListener('pointerdown',e=>{
   if(S.mode==='lab'||!T.pending)return;
   const h=e.target.closest('.square');
   if(h&&actual(Number(h.dataset.view))===S.selected){
     e.stopImmediatePropagation();
     T.suppressRevealClick=true;
     revealPrediction();
   }
 },{capture:true});
 grid.addEventListener('pointerup',e=>{
   if(T.suppressRevealClick){T.suppressRevealClick=false;e.stopImmediatePropagation();}
 },{capture:true});

 grid.addEventListener('pointermove',e=>{
   if(e.pointerType!=='mouse'||S.mode==='lab'||S.lens!=='bands'||drag?.active)return;
   const h=e.target.closest('.square');
   const s=h?actual(Number(h.dataset.view)):null;
   const next=s!==null&&S.game.board[s]?s:null;
   if(next===T.hover)return;
   T.hover=next;
   if(S.selected===null&&T.inspect===null){
     renderLight();renderTraining();
     if(next!==null&&!cognition.settings.predict&&cognition.settings.stage!==4)soundForPiece(next);
   }
 });
 grid.addEventListener('pointerleave',()=>{
   if(T.hover!==null){T.hover=null;if(S.mode!=='lab'){renderLight();renderTraining();}}
 });
}
initTrainingControls();


/* Move the primary visual controls beneath the board on small screens. */
const mobile=matchMedia('(max-width: 900px)');
function arrange(){
 if(mobile.matches){
   const area=document.querySelector('.play-area');
   area.append($('territorySection'),$('lensSection'));
   const deck=document.querySelector('.deck');
   deck.insertBefore($('trainingSection'),$('resultBanner'));
 }else{
   const deck=document.querySelector('.deck');
   deck.insertBefore($('territorySection'),$('resultBanner'));
   deck.insertBefore($('lensSection'),$('resultBanner'));
   $('lensSection').append($('trainingSection'));
 }
}
mobile.addEventListener('change',arrange);
arrange();updateSound();refreshLogic();renderAll();

// Read-only inspection and deterministic setup hooks for automated verification.
window.glassChess={
 get state(){return {
   mode:S.mode,fen:S.game.fen(),turn:S.game.turn,level:S.level,human:S.human,
   flipped:S.flipped,tilt:S.tilt,lens:S.lens,thinking:S.thinking,
   selected:S.selected===null?null:sqName(S.selected),
   preview:S.preview?{from:sqName(S.preview.from),to:sqName(S.preview.to)}:null,
   status:{...S.status},history:S.records.map(r=>r.san),
   legal:S.legal.map(m=>({from:sqName(m.from),to:sqName(m.to),promotion:m.promotion})),
   training:{
     stage:cognition.settings.stage,pending:T.pending,shadowOpacity:cognition.shadowOpacity(),
     renderedOpacity:renderer.bandOpacity??0,
     beams:renderer.state?.beamLens||S.lens,
     bands:renderer.state?.bands?{
       focus:renderer.state.bands.focus===null?null:sqName(renderer.state.bands.focus),
       pieces:renderer.state.bands.data.pieces.map((h,i)=>h?{square:sqName(i),counts:h.counts,targets:h.targets.map(t=>({square:sqName(t.square),depth:t.depth,defended:t.defended}))}:null).filter(Boolean),
       rendered:(renderer.bandDebug||[]).map(d=>({...d,square:sqName(d.square)}))
     }:null,
     profile:JSON.parse(JSON.stringify(cognition.data))
   },
   lab:S.mode==='lab'&&T.lab?{
     piece:NAMES[T.lab.drill.type],start:sqName(T.lab.drill.start),fen:T.lab.drill.fen,
     selected:[...T.lab.selected].map(sqName),revealed:!!T.lab.result,
     targets:computeBoardHorizons(S.game).pieces[T.lab.drill.start].targets.map(t=>({square:sqName(t.square),depth:t.depth})),
     result:T.lab.result?{hits:T.lab.result.hits.map(sqName),missed:T.lab.result.missed.map(sqName),wrong:T.lab.result.wrong.map(sqName),accuracy:T.lab.result.accuracy}:null
   }:null,
   analysis:(()=>{const a=analyze(S.game);return {white:a.w,black:a.b,contested:a.contested,pins:[...a.pins].map(sqName),skewers:[...a.skewers].map(sqName),danger:[...a.danger].map(sqName)};})()
 };},
 loadPosition(fen){
   stopLabTimer();resetTrainingTurn();
   cancelAI();stopReplay();cancelDrag();closePromotion();clearSelection();
   S.mode='local';S.game=new Chess(fen);S.records=[];S.keys=[S.game.key()];S.flipped=false;
   refreshLogic();armHesitation();renderAll();
 }
};

if('serviceWorker' in navigator&&location.protocol==='https:'){
 window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
}
