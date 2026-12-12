// Numeric classifications and score tables adapted from Saravali's Asta Koota documentation.
// Tables © Saravali, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).
// https://saravali.github.io/astrology/astakoota.html — rows are bride, columns groom.
import {getNakshatra} from '../vedic/nakshatra.js';
import {RASHI_RULERS} from '../vedic/metadata/rulers.js';
import {SIGNS} from '../vedic/zodiac.js';
const groups=['四足','人形','水生','狮','虫'];
const varnas=['Shudra','Vaishya','Kshatriya','Brahmin'];
const animals=['马','象','羊','蛇','犬','猫','鼠','牛','水牛','虎','鹿','猴','獴','狮'];
const ganas=['Deva','Manushya','Rakshasa'],nadis=['Adi','Madhya','Antya'];
const yoni=[0,1,2,3,3,4,5,2,5,6,6,7,8,9,8,9,10,10,4,11,12,11,13,0,13,7,1];
const gana=[0,1,2,1,0,1,0,0,2,2,1,1,0,2,0,2,0,2,2,1,1,0,2,2,1,1,0];
const vashyaPoints=[[2,0,0,.5,0],[1,2,1,.5,1],[.5,1,2,1,1],[0,0,0,2,0],[1,1,1,0,2]];
const ganaPoints=[[6,6,0],[5,6,0],[1,0,6]];
const yoniPoints=[
 [4,2,2,3,2,2,2,1,0,1,3,3,2,1],[2,4,3,3,2,2,2,2,3,1,2,3,2,0],
 [2,3,4,2,1,2,1,3,3,1,2,0,3,1],[3,3,2,4,2,1,1,1,1,2,2,2,0,2],
 [2,2,1,2,4,2,1,2,2,1,0,2,1,1],[2,2,2,1,2,4,0,2,2,1,3,3,2,1],
 [2,2,1,1,1,0,4,2,2,2,2,2,1,2],[1,2,3,1,2,2,2,4,3,0,3,2,2,1],
 [0,3,3,1,2,2,2,3,4,1,2,2,2,1],[1,1,1,2,1,1,2,0,1,4,1,1,2,1],
 [1,2,2,2,0,3,2,3,2,1,4,2,2,1],[3,3,0,2,2,3,2,2,2,1,2,4,3,2],
 [2,2,3,0,1,2,1,2,2,2,2,3,4,2],[1,0,1,2,1,1,2,1,2,1,1,2,2,4]
];
const natural={
 Sun:[['Moon','Jupiter','Mars'],['Venus','Saturn']],Moon:[['Sun','Mercury'],[]],
 Mars:[['Sun','Moon','Jupiter'],['Mercury']],Mercury:[['Sun','Venus'],['Moon']],
 Jupiter:[['Sun','Moon','Mars'],['Mercury','Venus']],Venus:[['Mercury','Saturn'],['Sun','Moon']],
 Saturn:[['Mercury','Venus'],['Sun','Moon','Mars']]
};
const attitude=(a,b)=>natural[a][0].includes(b)?2:natural[a][1].includes(b)?0:1;
export const countFrom=(from,to,cycle)=>(to-from+cycle)%cycle+1;
export function moonClass(lon){
 if(!Number.isFinite(lon)||lon<0||lon>=360)throw Error('月亮恒星黄经超出范围。');
 const sign=Math.floor(lon/30),star=getNakshatra(lon).index;
 let vashya=[0,0,1,2,3,1,1,4,1,0,1,2][sign];
 if(sign===8&&lon>=255)vashya=0;
 if(sign===9&&lon>=285)vashya=2;
 return {sign,star,lord:RASHI_RULERS[SIGNS[sign]],varna:[2,0,1,3][sign%4],vashya,yoni:yoni[star],gana:gana[star],nadi:[0,1,2,2,1,0][star%6]};
}
export function ashtakoota(brideLongitude,groomLongitude){
 const b=moonClass(brideLongitude),g=moonClass(groomLongitude);
 const counts=[countFrom(b.star,g.star,27),countFrom(g.star,b.star,27)],tara=counts.map(n=>[3,5,7].includes(n%9)?0:1.5);
 const signDistance=countFrom(b.sign,g.sign,12),back=countFrom(g.sign,b.sign,12);
 const ties=[attitude(b.lord,g.lord),attitude(g.lord,b.lord)],same=b.lord===g.lord;
 const tie=['敌','中','友'],friendPoints=[[0,1,2],[1,3,4],[2,4,5]];
 return [
  ['Varna',varnas[b.varna],varnas[g.varna],Number(g.varna>=b.varna),'月座元素分组，新郎组序等于或高于新娘得 1'],
  ['Vashya',groups[b.vashya],groups[g.vashya],vashyaPoints[b.vashya][g.vashya],'五组方向表，新娘行 × 新郎列'],
  ['Tara',counts[0]+' 宿，'+tara[0]+' 分',counts[1]+' 宿，'+tara[1]+' 分',tara[0]+tara[1],'双向含起宿，除九余 3、5、7 得 0，其余各得 1.5'],
  ['Yoni',animals[b.yoni],animals[g.yoni],yoniPoints[b.yoni][g.yoni],'月宿动物方向表，新娘行 × 新郎列'],
  ['Graha Maitri',b.lord+(same?' 同主':' → '+tie[ties[0]]),g.lord+(same?' 同主':' → '+tie[ties[1]]),same?5:friendPoints[ties[0]][ties[1]],'月座主星的天然关系，同主得 5'],
  ['Gana',ganas[b.gana],ganas[g.gana],ganaPoints[b.gana][g.gana],'月宿三组方向表，新娘行 × 新郎列'],
  ['Bhakoot',signDistance+' 宫',back+' 宫',[2,5,6,8,9,12].includes(signDistance)?0:7,'两月座相距 2/12、5/9、6/8 得 0，其余得 7'],
  ['Nadi',nadis[b.nadi],nadis[g.nadi],b.nadi===g.nadi?0:8,'月宿异组得 8，同组得 0']
 ].map(([name,bride,groom,score,rule],i)=>({name,bride,groom,score,rule,max:i+1}));
}
