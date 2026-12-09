import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../../api';
export type FreelanceIntent = { method: string; path: string; key: string; body: string };
export type Outcome = { serial: number; path: string; data: Record<string, unknown> };
/** One frozen command across uncertainty. No answer or operation is stored in browser storage. */
export function useFreelanceCommands(userId: string, lost: () => void) {
  const [failure,setFailure]=useState<{serial:number;path:string;status:number}|null>(null);
  const [pending, setPending] = useState<FreelanceIntent | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState(''), [outcome, setOutcome] = useState<Outcome | null>(null);
  const live = useRef(true), epoch = useRef(0), locked = useRef(false), serial = useRef(0), onLost = useRef(lost); onLost.current = lost;
  useEffect(() => { live.current = true; epoch.current++; return () => { live.current = false; epoch.current++; }; }, [userId]);
  function denied(e: unknown) { if (!(e instanceof ApiError) || ![401, 403, 404].includes(e.status) || e.errorCode === 'CSRF_INVALID') return false; epoch.current++;locked.current=false;setPending(null);setBusy(false);setOutcome(null);setError('Quyền truy cập dữ liệu đã thay đổi. Hãy tải lại dữ liệu hiện tại.');onLost.current();return true; }
  async function run(intent: FreelanceIntent) {
    if (locked.current) return; locked.current = true;const generation=epoch.current;setBusy(true);setPending(intent);setError('');setNotice('');
    try { const data = await api<Record<string,unknown>>(intent.path, { method: intent.method, headers: { 'Idempotency-Key': intent.key }, body: intent.body }); if (!live.current || generation !== epoch.current) return;setFailure(null);setPending(null);setOutcome({serial:++serial.current,path:intent.path,data});setNotice('Đã lưu thay đổi.');return data; }
    catch(e) { if(!live.current||generation!==epoch.current||denied(e))return;if(e instanceof ApiError&&[400,409,422].includes(e.status)){setFailure({serial:++serial.current,path:intent.path,status:e.status});setPending(null);setError(e.status===409?'Dữ liệu hoặc thời hạn đã thay đổi. Tải lại trước khi thực hiện lần mới; nội dung bạn nhập vẫn được giữ.':'Kiểm tra nội dung, phạm vi và thời gian đã chọn.');}else setError('Chưa xác nhận kết quả. Thử lại cùng thao tác để giữ nguyên lần gửi.'); }
    finally { if(live.current&&generation===epoch.current){locked.current=false;setBusy(false);} }
  }
  function command(path: string, body: object, method='POST') { if(pending||locked.current)return Promise.resolve(undefined);return run({ path,method,key:crypto.randomUUID(),body:JSON.stringify(body) }); }
  return {pending,busy,error,notice,outcome,failure,command,denied,retry:()=>pending?run(pending):Promise.resolve(undefined),setError};
}
