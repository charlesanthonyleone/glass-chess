// Hand-cut crystal chess pieces. Shared SVG definitions keep every instance crisp.
const base='<path d="M27 77 Q50 70 73 77 L76 84 Q77 88 72 90 L28 90 Q23 88 24 84 Z"/><path d="M23 90 H77 L80 95 Q80 97 76 97 H24 Q20 97 20 95 Z"/>';

const shapes={
1:{
 body:'<path d="M43 43 C43 53 39 60 34 69 L30 77 Q50 83 70 77 L66 69 C61 60 57 53 57 43 Z"/><path d="M35 39 Q50 34 65 39 L66 45 Q50 51 34 45 Z"/><path d="M50 17 C59 17 65 24 65 31 C65 38 58 42 50 42 C42 42 35 38 35 31 C35 24 41 17 50 17 Z"/>',
 facets:'<path d="M50 18 L50 41 L64 32 L59 22 Z M50 46 L50 78 L68 76 L57 57 Z" class="facet"/><path d="M50 18 L36 31 L50 41 Z" class="facet2"/><path d="M48 47 L33 76 L48 78 Z" class="facet2"/>',
 lines:'<path d="M36 31 Q50 35 64 31 M35 44 Q50 48 65 44 M31 76 Q50 81 69 76"/><path d="M42 24 Q39 28 40 32 M45 51 Q43 63 37 72" class="spec"/>'
},
2:{
 body:'<path d="M29 77 C29 62 35 55 43 47 C36 50 31 53 26 51 L20 43 L23 35 L35 23 L38 12 L47 20 L52 15 C67 18 75 32 75 49 C75 61 71 69 72 77 Z"/>',
 facets:'<path d="M52 16 L51 34 L64 43 L75 49 C75 32 67 18 52 16Z M51 34 L43 47 L29 77 L49 78 L57 55 L64 43Z" class="facet"/><path d="M38 13 L39 27 L23 36 L21 43 L28 40 L43 30Z M64 43 L57 55 L49 78 L71 76 L75 49Z" class="facet2"/>',
 lines:'<path d="M23 36 L39 28 L47 22 M28 49 L43 39 L51 34 M57 25 Q68 35 68 49 Q68 61 64 73 M30 76 Q50 80 71 76"/><circle cx="39" cy="32" r="2.4" class="eye"/><path d="M25 40 L29 39" class="spec"/><path d="M53 22 Q61 25 65 33 M39 57 Q34 65 33 72" class="spec"/>'
},
3:{
 body:'<path d="M50 10 C54 10 56 13 55 17 C54 19 53 20 53 21 C65 28 72 37 69 47 C67 54 61 58 58 60 C59 67 64 71 70 77 Q50 83 30 77 C36 71 41 67 42 60 C39 58 33 54 31 47 C28 37 35 28 47 21 C47 20 46 19 45 17 C44 13 46 10 50 10 Z"/>',
 facets:'<path d="M50 21 L50 59 L69 46 C71 36 63 28 50 21Z M50 60 L50 79 L69 76 C62 69 58 65 58 60Z" class="facet"/><path d="M49 22 L32 45 L49 59Z M47 61 L32 76 L47 79Z" class="facet2"/>',
 lines:'<path d="M58 27 L47 42 L53 45 L63 32" class="cut"/><path d="M32 47 Q50 53 69 46 M42 60 Q50 63 58 60 M31 76 Q50 81 69 76"/><path d="M39 32 Q34 39 35 44 M46 64 L39 73" class="spec"/>'
},
4:{
 body:'<path d="M27 18 H38 V28 H45 V18 H55 V28 H62 V18 H73 L72 39 L65 45 L66 66 L73 77 Q50 83 27 77 L34 66 L35 45 L28 39 Z"/>',
 facets:'<path d="M50 18 H55 V28 H62 V18 H73 L72 39 L65 45 L66 66 L73 77 L50 79Z" class="facet"/><path d="M28 39 L50 43 L35 46 L34 66 L28 77 L49 79 L49 43Z" class="facet2"/>',
 lines:'<path d="M28 38 Q50 43 72 38 M35 45 Q50 49 65 45 M34 66 Q50 70 66 66 M28 76 Q50 81 72 76 M50 45 V66"/><path d="M31 22 V35 M39 49 L38 63 M31 73" class="spec"/>'
},
5:{
 body:'<path d="M22 29 L36 43 L35 20 L46 37 L50 13 L55 37 L66 20 L64 43 L79 29 L70 61 L64 66 C64 70 69 73 72 77 Q50 83 28 77 C31 73 36 70 36 66 L30 61 Z"/><circle cx="21" cy="26" r="4"/><circle cx="34" cy="17" r="4"/><circle cx="50" cy="10" r="4.3"/><circle cx="66" cy="17" r="4"/><circle cx="79" cy="26" r="4"/>',
 facets:'<path d="M50 14 L50 61 L70 60 L78 30 L64 44 L65 21 L55 38Z M50 66 L50 79 L71 76 L64 66Z" class="facet"/><path d="M22 30 L30 60 L39 60 L36 44Z M35 21 L39 60 L50 61 L46 38Z M36 66 L29 76 L48 79 L48 66Z" class="facet2"/>',
 lines:'<path d="M30 60 Q50 65 70 60 M36 66 Q50 70 64 66 M29 76 Q50 81 71 76"/><path d="M50 47 L55 53 L50 58 L45 53Z"/><path d="M27 36 L33 55 M39 69 L34 74" class="spec"/>'
},
6:{
 body:'<path d="M46 8 H54 V15 H61 V23 H54 V31 C62 25 73 27 76 35 C80 45 72 55 64 61 L64 66 C65 70 70 73 73 77 Q50 83 27 77 C30 73 35 70 36 66 L36 61 C28 55 20 45 24 35 C27 27 38 25 46 31 V23 H39 V15 H46 Z"/>',
 facets:'<path d="M50 8 H54 V15 H61 V23 H54 V31 C62 25 73 27 76 35 C80 45 72 55 64 61 H50Z M50 66 H64 C65 70 70 73 73 77 L50 79Z" class="facet"/><path d="M49 32 C38 26 28 28 25 36 L36 40 L49 60Z M36 66 L28 76 L48 79 L48 66Z" class="facet2"/>',
 lines:'<path d="M25 36 Q36 34 50 43 Q64 34 75 36 M50 32 V60 M36 61 Q50 65 64 61 M36 66 Q50 70 64 66 M28 76 Q50 81 72 76"/><path d="M28 40 Q30 48 38 55 M39 69 L33 74 M49 11 V19" class="spec"/>'
}
};

export function installPieceDefs(){
 const el=document.createElementNS('http://www.w3.org/2000/svg','svg');
 el.setAttribute('width','0');el.setAttribute('height','0');
 el.setAttribute('aria-hidden','true');
 el.style.position='absolute';el.style.overflow='hidden';
 let defs='<defs>';
 for(const side of ['w','b']){
   if(side==='w'){
    defs+= '<linearGradient id="gc-w" x1="0" y1="0" x2="1" y2=".25"><stop offset="0" stop-color="#f4fdff"/><stop offset=".28" stop-color="#bceeff"/><stop offset=".49" stop-color="#e0f7ff"/><stop offset=".72" stop-color="#62c9f5"/><stop offset="1" stop-color="#d8f7ff"/></linearGradient>';
   }else{
    defs+='<linearGradient id="gc-b" x1="0" y1="0" x2="1" y2=".25"><stop offset="0" stop-color="#ff8b9e"/><stop offset=".18" stop-color="#a3133b"/><stop offset=".48" stop-color="#4c0925"/><stop offset=".76" stop-color="#b91c49"/><stop offset="1" stop-color="#ffb3c1"/></linearGradient>';
   }
 }
 defs+='</defs>';
 let symbols='';
 for(const side of ['w','b']){
  for(const [t,s] of Object.entries(shapes)){
   const w=side==='w';
   const edge=w?'#f0fcff':'#ffe4e6';
   const outer=w?'#06283b':'#16030e';
   const inner=w?'#087eae':'#fb7185';
   symbols+='<symbol id="piece-'+side+t+'" viewBox="0 0 100 100">'+
    '<ellipse cx="50" cy="95" rx="31" ry="4" fill="#000" opacity=".48"/>'+
    '<g fill="none" stroke="'+outer+'" stroke-width="7" stroke-linejoin="round">'+s.body+base+'</g>'+
    '<g fill="url(#gc-'+side+')" stroke="'+edge+'" stroke-width="1.8" stroke-linejoin="round">'+s.body+base+'</g>'+
    '<g class="facets-'+side+'">'+s.facets+'</g>'+
    '<path d="M28 79 Q50 84 72 79 L74 85 Q50 90 26 85Z" fill="'+(w?'#38bdf8':'#f43f5e')+'" opacity=".48"/>'+
    '<path d="M25 91 H75" stroke="'+edge+'" stroke-width="1.3" opacity=".85"/>'+
    '<g fill="none" stroke="'+inner+'" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lines-'+side+'">'+s.lines+'</g>'+
    '</symbol>';
  }
 }
 el.innerHTML=defs+symbols;
 document.body.prepend(el);
}
export function pieceSVG(p,cls=''){
 if(!p)return '';
 return '<svg class="crystal '+cls+'" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><use href="#piece-'+(p>0?'w':'b')+Math.abs(p)+'"/></svg>';
}
