const paths={
  back:'<path d="m15 5-7 7 7 7"/>',
  add:'<path d="M12 5v14M5 12h14"/>',
  list:'<path d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
  bookmark:'<path d="M6 4h12v16l-6-4-6 4z"/>',
  swap:'<path d="M4 8h15l-3-3M20 16H5l3 3"/>',
  settings:'<path d="M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>'
};
export function iconControl(el,icon,label){
  el.classList.add('ws-icon');
  el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[icon]+'</svg>';
  el.setAttribute('aria-label',label);
  el.title=label;
  return el;
}

// Scroll only the tab strip. A restored tab cannot move the chart down the page.
export function revealTab(strip){
  requestAnimationFrame(()=>{
    const button=strip.querySelector('[aria-selected=true]');
    if(!button||!strip.isConnected)return;
    const item=button.getBoundingClientRect(),bounds=strip.getBoundingClientRect();
    if(item.left<bounds.left)strip.scrollLeft+=item.left-bounds.left;
    else if(item.right>bounds.right)strip.scrollLeft+=item.right-bounds.right;
  });
}

// Fixed navigation and the software keyboard can both reduce the visible form area.
export function keepQueryVisible(){
  const viewport=window.visualViewport;
  function reveal(){
    const field=document.activeElement;
    if(!field?.matches('.pair-analysis-options input'))return;
    const height=viewport?.height??innerHeight;
    if(height>440)return;
    const top=viewport?.offsetTop??0;
    const bottom=Math.min(top+height,document.querySelector('.ml-nav').getBoundingClientRect().top)-8;
    const submit=field.closest('.pair-analysis-options').querySelector('button');
    const end=Math.max(field.getBoundingClientRect().bottom,submit?.getBoundingClientRect().bottom??0);
    if(end>bottom)window.scrollBy(0,Math.min(end-bottom,Math.max(0,field.getBoundingClientRect().top-top-8)));
  }
  const schedule=()=>requestAnimationFrame(reveal);
  window.addEventListener('resize',schedule);
  viewport?.addEventListener('resize',schedule);
  document.addEventListener('focusin',schedule);
}
