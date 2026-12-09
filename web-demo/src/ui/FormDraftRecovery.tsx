import {useEffect,useRef,useState} from 'react';

const prefix='utbridora:form-draft:';
type Control=HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement;
type Draft={savedAt:number;fields:Record<string,string>};
const ttl=8*60*60*1000;
export function clearFormDrafts(userId:string) {
  try{for(const key of Object.keys(sessionStorage))if(key.startsWith(prefix+userId+':'))sessionStorage.removeItem(key);}catch{/* Storage may be unavailable. */}
}
function eligible(element:Element):element is Control {
  if(!(element instanceof HTMLInputElement||element instanceof HTMLTextAreaElement||element instanceof HTMLSelectElement))return false;
  if(element.disabled||element.closest('[hidden],[data-draft-ignore],.password-form,.auth-form,.session-recovery'))return false;
  if(element instanceof HTMLInputElement&&!['text','number','date','datetime-local','url','email','tel'].includes(element.type))return false;
  return !/password|mật khẩu|token|secret|otp|csrf|idempotency|expected.?version|mã xác nhận/i.test([element.id,element.name,...Array.from(element.labels||[],l=>l.textContent)].join(' '));
}
function fieldKey(element:Control) {
  const form=element.closest('form');
  if(!form)return null;
  const forms=Array.from(document.querySelectorAll('main form'));
  const labels=Array.from(element.labels||[],label=>{
    const copy=label.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('input,textarea,select,.field-hint,.field-error,[role="alert"]').forEach(node=>node.remove());
    return copy.textContent?.replace(/\s+/g,' ').trim();
  }).join('|');
  const legend=form.querySelector('legend')?.textContent?.trim()||form.getAttribute('aria-label')||'';
  const identity=element.name||labels||element.getAttribute('placeholder');
  return identity?JSON.stringify([forms.indexOf(form),legend,element.tagName,element instanceof HTMLInputElement?element.type:'',identity]):null;
}
function controls(){return Array.from(document.querySelectorAll('main form input,main form textarea,main form select')).filter(eligible);}
function read(key:string):Draft|null {
  try{const value=JSON.parse(sessionStorage.getItem(key)||'null') as Draft|null;
    if(value&&Date.now()-value.savedAt<ttl&&value.savedAt<=Date.now()&&value.fields&&typeof value.fields==='object')return value;
    sessionStorage.removeItem(key);
  }catch{/* A corrupt or unavailable draft must not block a form. */}
  return null;
}
/** Drafts are per viewer/tab/business scope; restoring never submits or changes CAS/idempotency metadata. */
export function FormDraftRecovery({userId,scope}:{userId:string;scope:string}) {
  const key=prefix+userId+':'+scope;
  const [recovery,setRecovery]=useState<{key:string;draft:Draft}|null>(null);
  const restoring=useRef(false);
  useEffect(()=>{
    const old=read(key);setRecovery(old?{key,draft:old}:null);
    const input=(event:Event)=>{
      if(restoring.current||!event.isTrusted||!(event.target instanceof Element)||!eligible(event.target))return;
      const id=fieldKey(event.target);if(!id)return;
      const draft=read(key)||{savedAt:Date.now(),fields:{}};
      if(event.target.value.length>12000)return;
      draft.fields[id]=event.target.value;draft.savedAt=Date.now();
      try{const json=JSON.stringify(draft);if(json.length<=200000)sessionStorage.setItem(key,json);}catch{/* The editor remains usable without browser storage. */}
    };
    const saved=(event:Event)=>{
      const form=(event as CustomEvent<HTMLFormElement>).detail;if(!form)return;
      const draft=read(key);if(!draft)return;
      for(const field of controls().filter(e=>e.closest('form')===form)){const id=fieldKey(field);if(id&&draft.fields[id]===field.value)delete draft.fields[id];}
      try{if(Object.keys(draft.fields).length)sessionStorage.setItem(key,JSON.stringify(draft));else sessionStorage.removeItem(key);}catch{/* Best-effort cleanup. */}
      setRecovery(null);
    };
    document.addEventListener('input',input);document.addEventListener('change',input);
    window.addEventListener('bridora:form-saved',saved);
    return()=>{document.removeEventListener('input',input);document.removeEventListener('change',input);window.removeEventListener('bridora:form-saved',saved);};
  },[key]);
  if(!recovery||recovery.key!==key)return null;
  return <aside className="draft-recovery" aria-label="Bản nháp chưa gửi"><span>Có nội dung chưa gửi được giữ trong tab này.</span>
    <button type="button" onClick={()=>{
      restoring.current=true;
      let restored=0;
      for(const field of controls()){
        const id=fieldKey(field);if(!id||!Object.hasOwn(recovery.draft.fields,id)||!(field instanceof HTMLSelectElement)&&field.readOnly)continue;
        const prototype=field instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:field instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype,'value')?.set?.call(field,recovery.draft.fields[id]);
        field.dispatchEvent(new Event(field instanceof HTMLSelectElement?'change':'input',{bubbles:true}));restored++;
      }
      restoring.current=false;
      if(restored)setRecovery(null);
    }}>Khôi phục nội dung</button>
    <button type="button" className="secondary" onClick={()=>{try{sessionStorage.removeItem(key);}catch{}setRecovery(null);}}>Bỏ bản nháp</button>
  </aside>;
}
