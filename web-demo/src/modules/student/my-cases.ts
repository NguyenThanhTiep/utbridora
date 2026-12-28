import {academicTermScopeLabel} from '../../ui/academicTerms';
import {caseStateLabel,formatEntityShort} from '../internship/displayLabels';
import {useEffect,useState} from 'react';
import {workflowError,workflowPages} from '../internship/workflow-api';

export type MyInternshipCase={caseId:string;studentUserId:string;schoolOrgId:string;schoolName:string;
  enterpriseOrgId:string;enterpriseName:string;termId:string;termCode:string;state:string;version:number};
export function useMyInternshipCases(userId:string) {
  const [items,setItems]=useState<MyInternshipCase[]|null>(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    const c=new AbortController();setItems(null);setError('');
    const close=()=>{c.abort();setItems(null);setError('Phiên hoặc quyền truy cập đã thay đổi. Vui lòng xác nhận lại.');};
    window.addEventListener('session-expired',close);
    void workflowPages<MyInternshipCase>('/t3/me/cases',undefined,c.signal).then(rows=>{
      if(c.signal.aborted)return;
      if(rows.some(row=>row.studentUserId!==userId))throw Error('Unexpected case owner');
      setItems(rows);
    }).catch(failure=>{if(!c.signal.aborted){setItems(null);setError(workflowError(failure));}});
    return()=>{c.abort();window.removeEventListener('session-expired',close);};
  },[userId,attempt]);
  return {items,error,retry:()=>setAttempt(n=>n+1)};
}

/** Uses only the current student's authorized case directory; no identity expansion. */
export function myInternshipCaseLabel(item:MyInternshipCase|undefined,id:string) {
  if(!item)return 'Hồ sơ đã xác minh '+formatEntityShort(id);
  return [item.enterpriseName?.trim()||'Doanh nghiệp tiếp nhận',academicTermScopeLabel(item.termCode),caseStateLabel(item.state),'Hồ sơ '+formatEntityShort(item.caseId)].filter(Boolean).join(' · ');
}
