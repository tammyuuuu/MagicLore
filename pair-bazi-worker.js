importScripts('bazi_app.js');
self.onmessage=({data:{id,input,queryMs}})=>{
  try{self.postMessage({id,chart:queryMs===undefined?self.MagicLoreBaziSnapshot(input):self.MagicLoreAnnualTime(queryMs)});}
  catch(error){self.postMessage({id,error:error.message});}
};
