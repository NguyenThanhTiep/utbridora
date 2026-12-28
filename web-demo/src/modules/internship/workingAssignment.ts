import {useCallback,useEffect,useState} from 'react';
import {useWorkspacePageVisible} from '../../routing/BrowserRouting';
import {canLeaveDemand} from '../cooperation/navigation';
import type {ContextAssignment} from './types';

export type WorkingAssignmentChange=(id:string)=>boolean|void;
export const workingAssignmentKey=(viewer:string)=>'utbridora-internship:'+viewer;

/** Stored IDs are preferences only; every consumer revalidates ownership and authority. */
export function readWorkingAssignment(viewer:string):string|undefined {
  if(!viewer)return undefined;
  try{return sessionStorage.getItem(workingAssignmentKey(viewer))??undefined;}catch{return undefined;}
}
export function rememberWorkingAssignment(viewer:string,id:string):void {
  if(!viewer)return;
  try{sessionStorage.setItem(workingAssignmentKey(viewer),id);}catch{/* Memory selection still works. */}
}

/** Synchronize only a selection accepted by the module's unchanged authority filter. */
export function useWorkingAssignmentSelection(usable:ContextAssignment[],initialId?:string,onChange?:WorkingAssignmentChange) {
  const visible=useWorkspacePageVisible();
  const [choice,setChoice]=useState({source:initialId,id:initialId??''});
  const [syncError,setSyncError]=useState('');
  // An external change takes effect during render; do not render the previous scope for one frame.
  const selected=choice.source===initialId?choice.id:initialId??'';
  useEffect(()=>{setChoice(previous=>previous.source===initialId?previous:{source:initialId,id:initialId??''});setSyncError('');},[initialId]);
  const assignment=usable.find(item=>item.id===selected);
  const setSelected=useCallback((id:string)=>setChoice({source:initialId,id}),[initialId]);
  useEffect(()=>{
    if(visible&&assignment&&assignment.id!==initialId&&onChange?.(assignment.id)===false&&assignment.scope.caseId===null){
      setSelected(initialId??'');
      setSyncError('Phân công đã thay đổi. Hãy tải lại phạm vi rồi chọn lại; chưa chuyển phân công làm việc.');
    }
  },[visible,assignment?.id,initialId,onChange,setSelected]);
  const choose=(id:string)=>{
    if(id&&!usable.some(item=>item.id===id)||!canLeaveDemand())return;
    if(visible&&onChange?.(id)===false&&usable.find(item=>item.id===id)?.scope.caseId===null){
      setSyncError('Phân công đã thay đổi. Hãy tải lại phạm vi rồi chọn lại; chưa chuyển phân công làm việc.');return;
    }
    setSyncError('');setSelected(id);
  };
  return {selected,assignment,setSelected,choose,syncError};
}
