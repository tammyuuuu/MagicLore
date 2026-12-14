// G3.2 Swiss comparison, 1900, Jan 2024–Mar 2025 and 2050. Expand a category only with
// independent timing samples; fixed reference positions have no motion gate.
const full=['aspect','ingress','station'];
export const available={
  Sun:['aspect','ingress'],Moon:['aspect','ingress'],Mercury:full,Venus:full,Mars:full,
  Jupiter:['station'],Saturn:['station']
};
