export const DEFAULT_ASPECT_ORBS={0:8,60:4,90:6,120:6,180:8};
export function aspectOrbs(input={}){
  const result={...DEFAULT_ASPECT_ORBS};
  if(input.aspectOrbs!==undefined){
    if(!input.aspectOrbs||typeof input.aspectOrbs!=='object'||Array.isArray(input.aspectOrbs))throw Error('容许度设置无效。');
    for(const [angle,value] of Object.entries(input.aspectOrbs)){
      if(!Object.hasOwn(result,angle)||typeof value!=='number'||!Number.isFinite(value)||value<0||value>15)throw Error('容许度应在 0–15° 之间。');
      result[angle]=value;
    }
  }
  // Even an exact aspect must be skipped when the type is disabled.
  for(const angle of input.disabledAspects||[])if(Object.hasOwn(result,angle))result[angle]=-1;
  return result;
}

export function transitAspectOrbs(input){
  const limits=aspectOrbs(input);
  for(const angle of Object.keys(limits)){
    if(limits[angle]>=0)limits[angle]=input.transitOrb??3;
  }
  return limits;
}
