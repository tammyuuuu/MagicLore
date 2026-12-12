importScripts('bazi_app.js');
self.onmessage=({data:{id,input}})=>{
  try{self.postMessage({id,chart:self.MagicLoreBaziSnapshot(input)});}
  catch(error){self.postMessage({id,error:error.message});}
};
