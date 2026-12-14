// G3.2 Swiss comparison, 1900, Jan 2024–Mar 2025 and 2050. Expand a category only with
// independent timing samples; fixed reference positions have no motion gate.
const full=['aspect','ingress','station'];
export const available={
  Sun:['aspect','ingress'],Moon:['aspect','ingress'],Mercury:full,Venus:full,Mars:full,
  Jupiter:['station'],Saturn:['station']
};

// Independent, same-instant training outside the validation years. Round
// 1.25 × the largest sampled discrepancy outward. Degrees and degrees/day.
export const slowBands={
  Jupiter:[.00348,.000025,.000025],Saturn:[.00408,.000028,.000027],
  Uranus:[.00425,.000024,.000024],Neptune:[.00729,.000023,.000023],
  Pluto:[.00406,.000030,.000023]
};
export const candidateKinds=['aspect','ingress','station'];
export const candidateStart=Date.UTC(2000,0,1),candidateEnd=Date.UTC(2050,0,1);
// Frozen minor/v1 versus Swiss asteroid positions in 1950–99 and 2050–99.
export const minorIngressBands={Chiron:.000250,Ceres:.000139,Pallas:.000166,Juno:.000171,Vesta:.000206};
export function eventKinds(mode,body){
  if(mode==='candidate')return body==='group'||Object.hasOwn(slowBands,body)?candidateKinds:[];
  if(mode==='minor')return Object.hasOwn(minorIngressBands,body)?['ingress']:[];
  return Object.hasOwn(available,body)?available[body]:[];
}
