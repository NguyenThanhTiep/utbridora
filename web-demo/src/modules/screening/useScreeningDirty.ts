import { useEffect,useRef,useState } from 'react';
export function useScreeningDirty(id:string,notify:(id:string,value:boolean)=>void,discard:()=>void){
  const [dirty,setDirty]=useState(false);const reset=useRef(discard);reset.current=discard;
  useEffect(()=>{notify(id,dirty);},[id,dirty,notify]);
  useEffect(()=>{const clear=(event:Event)=>{const target=event instanceof CustomEvent?event.detail?.id:undefined;if(target!==undefined&&target!==id)return;reset.current();setDirty(false);};window.addEventListener('screening-discard-drafts',clear);return()=>{window.removeEventListener('screening-discard-drafts',clear);notify(id,false);};},[id,notify]);
  return {dirty,setDirty};
}
