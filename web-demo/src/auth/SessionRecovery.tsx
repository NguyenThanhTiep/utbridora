import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {login,type Me} from '../api';
import {Field,Notice} from '../components';
import './sessionRecovery.css';

export function SessionRecovery({user,restored,discard}:{user:Me;restored:(me:Me)=>Promise<void>;discard:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{dialog.current?.showModal();},[]);
  return createPortal(<dialog ref={dialog} className="session-recovery" aria-labelledby="session-recovery-title" onCancel={e=>e.preventDefault()}>
    <h2 id="session-recovery-title">Đăng nhập lại để tiếp tục</h2>
    <p>Phiên đã hết hạn hoặc bị thu hồi. Nội dung bạn đang nhập được giữ trong màn hình này.</p>
    <p><strong>{user.email}</strong></p>
    <form onSubmit={e=>{e.preventDefault();if(busy)return;setBusy(true);setError('');
      void login(user.email,password).then(async me=>{
        if(me.userId!==user.userId)throw Error('Vui lòng dùng đúng tài khoản để tiếp tục bản nháp.');
        await restored(me);setPassword('');
      }).catch(e=>setError(e instanceof Error?e.message:'Chưa đăng nhập lại được.')).finally(()=>setBusy(false));
    }}>
      <Field label="Mật khẩu để tiếp tục" type="password" autoComplete="current-password" value={password} onChange={setPassword} disabled={busy}/>
      <Notice message={error} tone="error"/>
      <button disabled={busy||!password}>Đăng nhập và tiếp tục</button>
      <button type="button" className="secondary" disabled={busy} onClick={discard}>Đăng xuất và bỏ nội dung đang nhập</button>
    </form>
  </dialog>,document.body);
}
