import {GeoMoonState,RotateState,Rotation_EQJ_ECT,MassProduct} from '../../node_modules/astronomy-engine/esm/astronomy.js';
import {normalizeLongitude as norm} from '../vedic/zodiac.js';
import {lunarNodeLongitude} from '../vedic/nodes.js';

const rad=Math.PI/180;
export function meanApogee(jde){
  const t=(jde-2451545)/36525,node=lunarNodeLongitude(jde,'mean');
  const apogee=263.3532465+4069.0137287*t-.01032*t*t-t**3/80053+t**4/18999000;
  const u=(apogee-node)*rad;
  return norm(node+Math.atan2(Math.cos(5.145396*rad)*Math.sin(u),Math.cos(u))/rad);
}

// Instantaneous geocentric two-body ellipse. Rotate both inertial vectors
// into the same true ecliptic frame. The eccentricity vector points to perigee.
export function lunarOrbit(date){
  const {x,y,z,vx,vy,vz}=RotateState(Rotation_EQJ_ECT(date),GeoMoonState(date));
  const mu=MassProduct('EMB');
  const a=(vx*vx+vy*vy+vz*vz)/mu-1/Math.hypot(x,y,z);
  const b=(x*vx+y*vy+z*vz)/mu;
  return {
    node:norm(Math.atan2(y*vz-z*vy,x*vz-z*vx)/rad),
    apogee:norm(Math.atan2(b*vy-a*y,b*vx-a*x)/rad)
  };
}
