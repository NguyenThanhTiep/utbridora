import { useEffect,useState } from 'react';
import { api } from '../../api';
import { Icon } from '../../components';
export function ScreeningNavigation({userId,active,navigate}:{userId:string;active:boolean;navigate:()=>void}){
  const [available,setAvailable]=useState(false);
  useEffect(()=>{let live=true;const c=new AbortController();setAvailable(false);const check=async()=>{try{const r=await api<{enabled:boolean;available:boolean}>('/screening/status',{signal:c.signal});if(live)setAvailable(r.enabled&&r.available);}catch{if(live)setAvailable(false);}};void check();const timer=window.setInterval(()=>void check(),10000);return()=>{live=false;c.abort();window.clearInterval(timer);};},[userId]);
  return available?<button className={'nav'+(active?' active':'')} title="Tuyển chọn" aria-current={active?'page':undefined} onClick={navigate}><Icon name="users"/><span>Tuyển chọn</span></button>:null;
}
