import {useEffect} from 'react';
import {api, ApiError, pauseSession} from '../api';

type Activity={idleTimeoutSeconds:number;lastActivityAt:string};
/** Only trusted user input extends idle time; polling never counts as interaction. */
export function useSessionActivity(userId:string|undefined) {
  useEffect(()=>{
    if(!userId)return;
    const key='utbridora:activity:'+userId;
    let last=Date.now(),sent=0,timeout=30*60*1000,pending=false,checking=false,alive=true,expired=false;
    const readShared=()=>{try {const n=Number(localStorage.getItem(key));return Number.isFinite(n)&&n<=Date.now()?n:0;}catch{return 0;}};
    const pulse=async()=>{
      if(pending||!alive||expired)return;pending=true;
      const observed=last;
      try {const data=await api<Activity>('/auth/activity',{method:'POST'});
        if(!alive)return;
        if(data.idleTimeoutSeconds>0)timeout=data.idleTimeoutSeconds*1000;
        sent=observed;
      }catch(error){if(error instanceof ApiError&&error.status===401)pauseSession();}
      finally{pending=false;}
    };
    // Read-only session check (GET does not extend idle timeout) so a second login kicks out the old browser within seconds.
    const verifySession=async()=>{
      if(checking||pending||!alive||expired||document.hidden)return;
      checking=true;
      try {await api<Activity>('/auth/activity',{method:'GET'});}
      catch(error){if(error instanceof ApiError&&error.status===401)pauseSession();}
      finally{checking=false;}
    };
    const share=()=>{try{localStorage.setItem(key,String(last));}catch{/* In-memory idle tracking remains available. */}};
    const touch=(event:Event)=>{
      if(expired||!event.isTrusted||document.hidden)return;
      last=Date.now();share();
      if(last-sent>=30000)void pulse();
    };
    const onFocus=()=>{if(!document.hidden)void verifySession();};
    const events=['pointerdown','pointermove','keydown','input','change','wheel','touchstart'];
    events.forEach(name=>document.addEventListener(name,touch,{passive:true}));
    window.addEventListener('focus',onFocus);
    document.addEventListener('visibilitychange',onFocus);
    const timer=window.setInterval(()=>{
      if(expired)return;
      last=Math.max(last,readShared());
      if(Date.now()-last>=timeout){
        expired=true;
        // Invalidating the server session also closes streams tied to that session.
        void api('/auth/logout',{method:'POST'}).catch(()=>{});
        pauseSession();return;
      }
      if(last>sent&&Date.now()-sent>=30000)void pulse();
      else void verifySession();
    },4000);
    // A discarded effect must not send an activity mutation (including StrictMode's setup/cleanup probe).
    // Trusted input can still pulse immediately; pending prevents a duplicate from this scheduled start.
    share();const startup=window.setTimeout(()=>{if(alive)void pulse();},0);
    return()=>{alive=false;clearTimeout(startup);clearInterval(timer);events.forEach(name=>document.removeEventListener(name,touch));window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onFocus);};
  },[userId]);
}
