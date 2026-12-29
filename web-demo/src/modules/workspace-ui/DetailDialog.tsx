import {useEffect,useRef,type ReactNode} from 'react';
import {Icon} from '../../components';
import './detail-dialog.css';

/** A selected record (project, application, screening case...) opens over its card list instead of beside it.
 * Closing goes through onClose so callers keep their unsaved-work guard; page notices are passed in so they stay visible. */
export function DetailDialog({label,open,locked,onClose,notices,className='',children}:{label:string;open:boolean;locked:boolean;onClose:()=>void;notices?:ReactNode;className?:string;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=ref.current;if(!dialog)return;if(open&&!dialog.open)dialog.showModal();else if(!open&&dialog.open)dialog.close();},[open]);
  useEffect(()=>()=>{if(ref.current?.open)ref.current.close();},[]);
  return <dialog ref={ref} className={('ws-detail-dialog '+className).trim()} aria-label={label} onCancel={event=>{if(event.target!==event.currentTarget)return;/* Escape in a nested confirm dialog closes only that dialog. */event.preventDefault();if(!locked)onClose();}}
    onClick={event=>{if(event.target===event.currentTarget&&!locked)onClose();}}>
    {open&&<div className="ws-detail-dialog-frame">
      <header className="ws-detail-dialog-head"><span>{label}</span><button type="button" className="secondary" aria-label={'Đóng '+label.toLowerCase()} title="Đóng" disabled={locked} onClick={onClose}><Icon name="close" size={18}/></button></header>
      <div className="ws-detail-dialog-body">{notices}{children}</div>
    </div>}
  </dialog>;
}
