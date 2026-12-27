import {chooseMove} from './ai.js';
self.onmessage=e=>{
 const {id,fen,level,history}=e.data;
 try{self.postMessage({id,result:chooseMove(fen,level,history)});}
 catch(err){self.postMessage({id,error:String(err&&err.message||err)});}
};
