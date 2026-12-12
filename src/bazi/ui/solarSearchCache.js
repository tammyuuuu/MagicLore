import {SearchSunLongitude as search, MakeTime} from 'astronomy-engine';

// The protected solarTerms module only reads result.date. Keep immutable epoch
// milliseconds for its 12 searches per year and return a fresh AstroTime on hits.
export function annualSearch(source,capacity=16){
  const years=new Map();
  return (longitude,start,days)=>{
    const year=start.getUTCFullYear(),key=longitude+':'+start.getTime()+':'+days;
    let terms=years.get(year);
    if(terms)years.delete(year);
    else terms=new Map();
    years.set(year,terms);
    if(years.size>capacity)years.delete(years.keys().next().value);
    if(terms.has(key))return MakeTime(new Date(terms.get(key)));
    const result=source(longitude,start,days);
    if(result&&terms.size<12)terms.set(key,result.date.getTime());
    return result;
  };
}
export const SearchSunLongitude=annualSearch(search);
