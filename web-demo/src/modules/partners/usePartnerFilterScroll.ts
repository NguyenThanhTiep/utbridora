import {useEffect,useRef} from 'react';

/** Keep the filter and result navigation clear of the shared sticky header. */
export function usePartnerFilterScroll(enabled:boolean) {
  const ref=useRef<HTMLElement|null>(null);
  useEffect(()=>{
    const rail=ref.current;
    if(!enabled||!rail)return;
    const layout=rail.closest<HTMLElement>('.partner-directory-layout');
    const main=rail.closest('.workspace-main');
    const headerElements=main?.querySelectorAll('.workspace-topbar, .portal-aux-context');
    let frame=0;
    const measure=()=>{
      frame=0;
      const height=window.visualViewport?.height??window.innerHeight;
      let top=16;
      for(const header of headerElements??[]){
        const style=getComputedStyle(header);
        if(style.position!=='sticky'&&style.position!=='fixed')continue;
        const inset=parseFloat(style.top);
        if(Number.isFinite(inset))top=Math.max(top,inset+header.getBoundingClientRect().height+12);
      }
      const offset=Math.ceil(top)+'px';
      if(layout&&layout.style.getPropertyValue('--partner-scroll-top')!==offset)layout.style.setProperty('--partner-scroll-top',offset);
      const available=Math.max(120,Math.floor(height-Math.max(top,rail.getBoundingClientRect().top)-16));
      const value=available+'px';
      if(rail.style.getPropertyValue('--partner-filter-height')!==value)rail.style.setProperty('--partner-filter-height',value);
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(schedule);
    observer?.observe(rail.closest('.partner-page')??rail);
    for(const header of headerElements??[])observer?.observe(header);
    window.addEventListener('scroll',schedule,{passive:true});
    window.addEventListener('resize',schedule);
    window.visualViewport?.addEventListener('resize',schedule);
    measure();
    return()=>{
      if(frame)cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('scroll',schedule);
      window.removeEventListener('resize',schedule);
      window.visualViewport?.removeEventListener('resize',schedule);
      rail.style.removeProperty('--partner-filter-height');
      layout?.style.removeProperty('--partner-scroll-top');
    };
  },[enabled]);
  return ref;
}
