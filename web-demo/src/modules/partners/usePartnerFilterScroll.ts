import {useEffect,useRef} from 'react';

/** Size the filter scroll area to the visible space below its current position. */
export function usePartnerFilterScroll(enabled:boolean) {
  const ref=useRef<HTMLElement|null>(null);
  useEffect(()=>{
    const rail=ref.current;
    if(!enabled||!rail)return;
    let frame=0;
    const measure=()=>{
      frame=0;
      const height=window.visualViewport?.height??window.innerHeight;
      const available=Math.max(120,Math.floor(height-Math.max(16,rail.getBoundingClientRect().top)-16));
      const value=available+'px';
      if(rail.style.getPropertyValue('--partner-filter-height')!==value)rail.style.setProperty('--partner-filter-height',value);
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
    // Keep the page still at either boundary, including when the filters fit without overflow.
    const containWheel=(event:WheelEvent)=>{
      if(event.ctrlKey||event.shiftKey||Math.abs(event.deltaY)<=Math.abs(event.deltaX))return;
      const end=rail.scrollHeight-rail.clientHeight;
      if(end<=1||event.deltaY<0&&rail.scrollTop<=0||event.deltaY>0&&rail.scrollTop>=end-1)event.preventDefault();
    };
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(schedule);
    observer?.observe(rail.closest('.partner-page')??rail);
    window.addEventListener('scroll',schedule,{passive:true});
    window.addEventListener('resize',schedule);
    window.visualViewport?.addEventListener('resize',schedule);
    rail.addEventListener('wheel',containWheel,{passive:false});
    measure();
    return()=>{
      if(frame)cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('scroll',schedule);
      window.removeEventListener('resize',schedule);
      window.visualViewport?.removeEventListener('resize',schedule);
      rail.removeEventListener('wheel',containWheel);
      rail.style.removeProperty('--partner-filter-height');
    };
  },[enabled]);
  return ref;
}
