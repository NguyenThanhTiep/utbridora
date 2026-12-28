import {createContext,useContext,useEffect,useId,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {ConfirmAction,Icon,Notice} from '../workspace-ui';
import type {Commands} from './ScreeningWorkspace';

type Session={commands:Commands;busy:boolean;dirty:boolean;dirtyIds:ReadonlySet<string>;context:string};
const SessionContext=createContext<Session|null>(null),InsideEditor=createContext(false);
const openEditors=new Set<HTMLDialogElement>();
let scrollStyle:{overflow:string;gutter:string}|undefined;
export const ScreeningEditorSession=SessionContext.Provider;

/** The closed native dialog stays mounted: collapsing never destroys a draft or retries a command. */
export function ScreeningEditorSurface({open,onClose,title,compact=false,draftId,readonly=false,children}:{open:boolean;onClose:()=>void;title:string;compact?:boolean;draftId?:string;readonly?:boolean;children:ReactNode}){
  const session=useContext(SessionContext),inside=useContext(InsideEditor),ref=useRef<HTMLDialogElement>(null),backdrop=useRef(false),heading=useId();
  const blocked=!!session&&(session.busy||session.commands.busy);
  const close=()=>{if(!blocked)onClose();};
  const dirty=!!draftId&&!!session?.dirtyIds.has(draftId),closeText=readonly?'Đóng':'Thu gọn, giữ bản soạn';
  useLayoutEffect(()=>{
    const node=ref.current;if(inside||!node||!open)return;
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    node.showModal();
    if(!openEditors.size){const style=document.documentElement.style;scrollStyle={overflow:style.overflow,gutter:style.scrollbarGutter};style.overflow='hidden';style.scrollbarGutter='stable';}
    openEditors.add(node);
    return()=>{if(node.open)node.close();openEditors.delete(node);if(!openEditors.size&&scrollStyle){document.documentElement.style.overflow=scrollStyle.overflow;document.documentElement.style.scrollbarGutter=scrollStyle.gutter;scrollStyle=undefined;}if(previous?.isConnected)previous.focus({preventScroll:true});};
  },[open,inside]);
  if(inside)return open?<>{children}</>:<div hidden>{children}</div>;
  const outside=(x:number,y:number)=>{const b=ref.current?.getBoundingClientRect();return !!b&&(x<b.left||x>b.right||y<b.top||y>b.bottom);};
  return <dialog ref={ref} className={'screening-editor-dialog'+(compact?' is-compact':'')} aria-labelledby={heading} aria-modal="true" tabIndex={-1}
    onCancel={event=>{if(event.target!==event.currentTarget)return;event.preventDefault();event.stopPropagation();close();}}
    onPointerDown={event=>{backdrop.current=event.target===event.currentTarget&&outside(event.clientX,event.clientY);}}
    onClick={event=>{if(backdrop.current&&event.target===event.currentTarget&&outside(event.clientX,event.clientY))close();backdrop.current=false;}}
    onKeyDown={event=>{
      const node=ref.current;if(!node||event.key!=='Tab'||node.querySelector('dialog[open]'))return;
      const controls=[...node.querySelectorAll<HTMLElement>('button,a[href],input,select,textarea,summary,[tabindex]')].filter(c=>c.tabIndex>=0&&!c.matches(':disabled')&&c.getClientRects().length>0&&getComputedStyle(c).visibility!=='hidden');
      const first=controls[0],last=controls.at(-1);
      if(!first||!last){event.preventDefault();node.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus({preventScroll:true});}
      else if(event.shiftKey&&(document.activeElement===first||document.activeElement===node)){event.preventDefault();last.focus({preventScroll:true});}
    }}>
    <header className="screening-editor-heading"><div><p className="screening-kicker">TUYỂN CHỌN · BIỂU MẪU</p><h3 id={heading}>{title}</h3>{session?.context&&<p className="screening-editor-context">{session.context}</p>}</div><button type="button" className="secondary screening-editor-close" aria-label={readonly?'Đóng biểu mẫu chỉ đọc':'Thu gọn biểu mẫu, giữ bản soạn'} disabled={blocked} onClick={close}><Icon name="close" size={19}/></button></header>
    <div className="screening-editor-body"><InsideEditor.Provider value={true}>{children}</InsideEditor.Provider></div>
    <footer className="screening-editor-footer">
      {open&&session?.commands.error&&<Notice tone="danger">{session.commands.error}</Notice>}
      
      {open&&session?.commands.pending&&<Notice tone="warning" title="Thao tác đang chờ xác nhận"><p>Giữ nguyên lần gửi. Chỉ thử lại bằng nút bên dưới.</p><button type="button" disabled={session.commands.busy} onClick={()=>void session.commands.retry()}>Thử lại thao tác tuyển chọn</button></Notice>}
      <div className="screening-editor-footer-row"><p>{blocked?'Đang xử lý; chờ phản hồi trước khi đóng biểu mẫu.':session?.commands.pending?'Kết quả chưa rõ. Thu gọn vẫn giữ thao tác đang chờ; dùng Thử lại trên trang để đối chiếu cùng lần gửi.':readonly?'Đang xem nội dung đã phát hành.':dirty?'Có thay đổi chưa lưu · chỉ giữ trong phiên.':'Thu gọn giữ nội dung trong phiên. Lưu hoặc gửi bằng nút của từng biểu mẫu.'}</p><button type="button" className="secondary" disabled={blocked} onClick={close}>{closeText}</button></div>
      {dirty&&!readonly&&!blocked&&!session?.commands.pending&&<ConfirmAction className="screening-editor-discard secondary" danger title="Bỏ bản soạn này?" description="Chỉ bỏ các thay đổi chưa lưu của biểu mẫu/đối tượng này trong phiên. Các bản soạn khác và dữ liệu đã lưu được giữ nguyên." confirmText="Bỏ bản soạn này" onConfirm={()=>window.dispatchEvent(new CustomEvent('screening-discard-drafts',{detail:{id:draftId}}))}>Bỏ bản soạn này</ConfirmAction>}
    </footer>
  </dialog>;
}

export function ScreeningEditor({title,trigger,disabled=false,compact=false,defaultOpen=false,openRequest,draftId,readonly=false,children}:{title:string;trigger?:string;disabled?:boolean;compact?:boolean;defaultOpen?:boolean;openRequest?:string;draftId?:string;readonly?:boolean;children:ReactNode}){
  const [open,setOpen]=useState(defaultOpen);
  useEffect(()=>{if(openRequest)setOpen(true);},[openRequest]);
  return <div className="screening-editor-entry"><button type="button" className="secondary screening-editor-trigger" disabled={disabled} aria-haspopup="dialog" onClick={()=>setOpen(true)}><span>{trigger||title}</span><Icon name="arrow-right" size={17}/></button><ScreeningEditorSurface draftId={draftId} readonly={readonly} title={title} compact={compact} open={open} onClose={()=>setOpen(false)}>{children}</ScreeningEditorSurface></div>;
}
