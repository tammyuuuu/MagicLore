import test from 'node:test';
import assert from 'node:assert/strict';
import {planetDetails} from '../../src/western/planetDetails.js';
import {markOverlayBoundaries} from '../../src/western/minorEngine.js';

test('personal transit limits include both minor directions, enabled types and exact edges',()=>{
  for(const [outer,inner] of [['Sun','Ceres'],['Vesta','Sun'],['Vesta','Ceres']]){
    for(const angle of [0,60,90,120,180]){
      const point=(name,lon)=>({name,longitude:lon,minor:name!=='Sun',minorAspects:true,tolerance:.01,formula:''});
      const natal={planets:[point(inner,32)],cusps:[]};
      const transit={input:{},planets:[point(outer,32+angle+(angle===180?-5:5))],cusps:[]};
      const hits=()=>planetDetails(transit,outer,{natal}).aspects.filter(a=>a.other===inner);
      for(const limit of [0,15,0,4.999,5]){
        transit.input.transitOrb=limit;
        assert.equal(hits().length,Number(limit>=5));
      }
      markOverlayBoundaries([transit,natal],true);
      assert.match((transit.planets[0].minor?transit:natal).planets[0].formula,/接近分界/);
      transit.input.disabledAspects=[angle];
      transit.planets[0].longitude=32+angle;
      assert.equal(hits().length,0);
      transit.input.disabledAspects=[];
      transit.planets[0].minorAspects=natal.planets[0].minorAspects=false;
      assert.equal(hits().length,0);
    }
  }
});
