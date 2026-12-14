import {useEffect} from 'react';

/** Shared route guard; changing an operation tab preserves mounted form state. */
export function useOperationDraft(dirty:boolean) {
  useEffect(()=>{
    if(!dirty)return;
    const leave=(e:Event)=>{if(!window.confirm('Bạn có nội dung chưa lưu. Bỏ thay đổi để chuyển hồ sơ hoặc màn hình?'))e.preventDefault();};
    const unload=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};
    window.addEventListener('demand-before-leave',leave);window.addEventListener('beforeunload',unload);
    return()=>{window.removeEventListener('demand-before-leave',leave);window.removeEventListener('beforeunload',unload);};
  },[dirty]);
}
