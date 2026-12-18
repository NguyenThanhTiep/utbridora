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
  if(element.closest('[hidden],[data-draft-ignore],.password-form,.auth-form,.session-recovery'))return false;
  if(element instanceof HTMLInputElement&&!['text','number','date','datetime-local','url','email','tel'].includes(element.type))return false;
  return !/password|mật khẩu|token|secret|otp|csrf|idempotency|expected.?version|mã xác nhận/i.test([element.id,element.name,...Array.from(element.labels||[],l=>l.textContent)].join(' '));
}
function fieldIdentity(element:Control) {
  const form=element.closest('form');
  if(!form)return null;
  const labels=Array.from(element.labels||[],label=>{
    const copy=label.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('input,textarea,select,.field-hint,.field-error,[role="alert"]').forEach(node=>node.remove());
    return copy.textContent?.replace(/\s+/g,' ').trim();
  }).join('|');
  const legend=form.dataset.draftId||form.getAttribute('aria-label')||form.querySelector('legend,h3,h4')?.textContent?.trim()
    || Array.from(form.querySelectorAll('label')).map(label=>label.textContent?.replace(/\s+/g,' ').trim()).join('|');
  const scopes:string[]=[];
  for(let node:HTMLElement|null=element;node;node=node.parentElement){
    if(node.dataset.draftScope)scopes.push(node.dataset.draftScope);
    if(node.dataset.draftRow)scopes.push('row:'+node.dataset.draftRow);
  }
  const identity=element.dataset.draftField||element.name||labels||element.getAttribute('placeholder');
  return identity?JSON.stringify([scopes,legend,element.tagName,element instanceof HTMLInputElement?element.type:'',identity]):null;
}
function controls(){return Array.from(document.querySelectorAll('main form input,main form textarea,main form select')).filter(eligible);}
function fieldKey(element:Control){
 const id=fieldIdentity(element);
 return id&&controls().filter(field=>fieldIdentity(field)===id).length===1?id:null;
}
type Submission=Record<string,string>;
let submitted:Submission|null=null;
export function draftSubmission(){return submitted;}
function captureSubmission(event:Event){
  const target=event.target instanceof Element?event.target:null;
  const button=target?.closest('button');
  const form=event.type==='submit'&&target instanceof HTMLFormElement?target
    :button instanceof HTMLButtonElement&&button.type==='submit'?button.form:null;
  submitted=form?Object.fromEntries(controls().filter(field=>field.form===form).flatMap(field=>{
    const id=fieldKey(field);return id?[[id,field.value]]:[];
  })):null;
  // Native event listeners can run a microtask checkpoint before React's bubble handler.
  const snapshot=submitted;setTimeout(()=>{if(submitted===snapshot)submitted=null;},0);
}
function read(key:string):Draft|null {
  try{const value=JSON.parse(sessionStorage.getItem(key)||'null') as Draft|null;
    if(value&&Date.now()-value.savedAt<ttl&&value.savedAt<=Date.now()&&value.fields&&typeof value.fields==='object')return value;
    sessionStorage.removeItem(key);
  }catch{/* A corrupt or unavailable draft must not block a form. */}
  return null;
}
/** Drafts are per viewer/tab/business scope; restoring never submits or changes CAS/idempotency metadata. */
export function FormDraftRecovery({userId,scope}:{userId:string;scope:string}) {
  // Old positional drafts cannot safely be attributed to a resource.
  const key=prefix+userId+':v2:'+scope;
  const [recovery,setRecovery]=useState<{key:string;draft:Draft}|null>(null);
  const restoring=useRef(false);
  useEffect(()=>{
    let signature='';
    const available=()=>{
      const ids=controls().map(fieldKey).filter((id):id is string=>!!id),next=JSON.stringify(ids);
      if(next===signature)return;signature=next;
      const old=read(key),fields=Object.fromEntries(Object.entries(old?.fields||{}).filter(([id])=>ids.includes(id)));
      setRecovery(Object.keys(fields).length?{key,draft:{savedAt:old!.savedAt,fields}}:null);
    };
    available();
    const observer=new MutationObserver(available);
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-draft-scope','data-draft-row','data-draft-field']});
    const input=(event:Event)=>{
      if(restoring.current||!event.isTrusted||!(event.target instanceof Element)||!eligible(event.target)||event.target.matches(':disabled'))return;
      const id=fieldKey(event.target);if(!id)return;
      const draft=read(key)||{savedAt:Date.now(),fields:{}};
      if(event.target.value.length>12000)return;
      draft.fields[id]=event.target.value;draft.savedAt=Date.now();
      try{const json=JSON.stringify(draft);if(json.length<=200000)sessionStorage.setItem(key,json);}catch{/* The editor remains usable without browser storage. */}
    };
    const saved=(event:Event)=>{
      const snapshot=(event as CustomEvent<Submission>).detail;if(!snapshot)return;
      const draft=read(key);if(!draft)return;
      for(const [id,value] of Object.entries(snapshot))if(draft.fields[id]===value)delete draft.fields[id];
      try{if(Object.keys(draft.fields).length)sessionStorage.setItem(key,JSON.stringify(draft));else sessionStorage.removeItem(key);}catch{/* Best-effort cleanup. */}
      signature='';available();
    };
    document.addEventListener('click',captureSubmission,true);document.addEventListener('submit',captureSubmission,true);
    document.addEventListener('input',input);document.addEventListener('change',input);
    window.addEventListener('bridora:form-saved',saved);
    return()=>{observer.disconnect();document.removeEventListener('click',captureSubmission,true);document.removeEventListener('submit',captureSubmission,true);document.removeEventListener('input',input);document.removeEventListener('change',input);window.removeEventListener('bridora:form-saved',saved);};
  },[key]);
  if(!recovery||recovery.key!==key)return null;
  return <aside className="draft-recovery" aria-label="Bản nháp chưa gửi"><span>Có nội dung chưa gửi được giữ trong tab này.</span>
    <button type="button" onClick={()=>{
      restoring.current=true;
      let restored=0;
      for(const field of controls()){
        const id=fieldKey(field);if(field.matches(':disabled')||!id||!Object.hasOwn(recovery.draft.fields,id)||typeof recovery.draft.fields[id]!=='string'||!(field instanceof HTMLSelectElement)&&field.readOnly)continue;
        const prototype=field instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:field instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype,'value')?.set?.call(field,recovery.draft.fields[id]);
        field.dispatchEvent(new Event(field instanceof HTMLSelectElement?'change':'input',{bubbles:true}));restored++;
      }
      restoring.current=false;
      if(restored)setRecovery(null);
    }}>Khôi phục nội dung</button>
    <button type="button" className="secondary" onClick={()=>{const draft=read(key);if(draft){for(const id of Object.keys(recovery.draft.fields))delete draft.fields[id];try{if(Object.keys(draft.fields).length)sessionStorage.setItem(key,JSON.stringify(draft));else sessionStorage.removeItem(key);}catch{}}setRecovery(null);}}>Bỏ bản nháp</button>
  </aside>;
}
