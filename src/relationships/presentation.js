export function element(tag,text){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;}
export function table(headings,rows){
  const wrap=element('div'),table=element('table');wrap.className='pair-scroll';wrap.tabIndex=0;wrap.append(table);
  const head=table.createTHead().insertRow();for(const title of headings)head.append(element('th',title));
  const body=table.createTBody();for(const row of rows){const tr=body.insertRow();for(const value of row){const cell=tr.insertCell();if(value?.nodeType===1)cell.append(value);else cell.textContent=value;}}
  return wrap;
}
export function convention(host,text){
  let details=host.querySelector('.ws-convention');
  if(!details){
    details=element('details');
    details.className='ws-convention';
    details.append(element('summary','计算说明'));
  }
  details.append(element('p',text));
  host.append(details);
}
export const info=(host,text)=>host.append(element('p',text));
export function section(host,title,headers,rows){host.append(element('h3',title),table(headers,rows));}
export function cached(calculate){
  const values=new Map();
  return input=>{
    const key=JSON.stringify(input);
    if(!values.has(key)){
      const result=calculate(input);
      if(values.size>=6)values.delete(values.keys().next().value);
      values.set(key,result);
      if(result instanceof Promise)result.catch(()=>{if(values.get(key)===result)values.delete(key);});
    }
    return values.get(key);
  };
}
