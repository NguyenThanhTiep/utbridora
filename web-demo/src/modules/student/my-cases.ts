import {academicTermScopeLabel} from '../../ui/academicTerms';
import {caseStateLabel,formatEntityShort} from '../internship/displayLabels';
import {useEffect,useState} from 'react';
import {workflowError,workflowPages} from '../internship/workflow-api';

export type MyInternshipCase={caseId:string;studentUserId:string;schoolOrgId:string;schoolName:string;
  enterpriseOrgId:string;enterpriseName:string;termId:string;termCode:string;state:string;version:number};
export function useMyInternshipCases(userId:string) {
  const [loaded,setLoaded]=useState<{owner:string;items:MyInternshipCase[]|null;error:string}>({owner:'',items:null,error:''}),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    const c=new AbortController();setLoaded({owner:userId,items:null,error:''});
    const close=()=>{c.abort();setLoaded({owner:userId,items:null,error:'Phiên hoặc quyền truy cập đã thay đổi. Vui lòng xác nhận lại.'});};
    window.addEventListener('session-expired',close);
    void workflowPages<MyInternshipCase>('/t3/me/cases',undefined,c.signal).then(rows=>{
      if(c.signal.aborted)return;
      if(rows.some(row=>row.studentUserId!==userId))throw Error('Unexpected case owner');
      setLoaded({owner:userId,items:rows,error:''});
    }).catch(failure=>{if(!c.signal.aborted)setLoaded({owner:userId,items:null,error:workflowError(failure)});});
    return()=>{c.abort();window.removeEventListener('session-expired',close);};
  },[userId,attempt]);
  return {items:loaded.owner===userId?loaded.items:null,error:loaded.owner===userId?loaded.error:'',retry:()=>setAttempt(n=>n+1)};
}

/** Uses only the current student's authorized case directory; no identity expansion. */
export function myInternshipCaseLabel(item:MyInternshipCase|undefined,id:string) {
  if(!item)return 'Hồ sơ đã xác minh '+formatEntityShort(id);
  return [item.enterpriseName?.trim()||'Doanh nghiệp tiếp nhận',academicTermScopeLabel(item.termCode),caseStateLabel(item.state),'Hồ sơ '+formatEntityShort(item.caseId)].filter(Boolean).join(' · ');
}
