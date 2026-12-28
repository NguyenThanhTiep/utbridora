import {useEffect,useRef,useState} from 'react';
import {api,ApiError,type Grant} from '../../api';
import type {Scope} from './types';
import {screeningContext,screeningPeriod,type ScreeningReference} from './screeningLabels';

/** One selected-scope read, cached only in this actor/authority snapshot. Never an authority source. */
export function useScreeningReferences(userId:string,scopes:Scope[],grants:Grant[],revision:number,selectedCooperationId:string) {
  const targets=scopes.flatMap(scope=>{
    const enterprise=grants.some(g=>g.role==='ENTERPRISE'&&g.organizationId===scope.enterpriseOrgId&&g.permissions.includes('enterprise:cooperation:submit'));
    const school=grants.some(g=>g.role==='SCHOOL_STAFF'&&g.organizationId===scope.schoolOrgId&&g.permissions.includes('cooperation:school:review'));
    return enterprise||school ? [{scope,side:enterprise?'enterprise':'school',org:enterprise?scope.enterpriseOrgId:scope.schoolOrgId}] : [];
  }).sort((a,b)=>a.scope.cooperationId.localeCompare(b.scope.cooperationId));
  const key=userId+':'+revision+':'+JSON.stringify(targets),target=targets.find(t=>t.scope.cooperationId===selectedCooperationId);
  const cache=useRef<{key:string;names:Record<string,ScreeningReference>;attempted:Set<string>}>({key:'',names:{},attempted:new Set()});
  const [state,setState]=useState<{key:string;names:Record<string,ScreeningReference>}>({key:'',names:{}});
  useEffect(()=>{
    if(cache.current.key!==key)cache.current={key,names:{},attempted:new Set()};
    setState({key,names:{...cache.current.names}});
    if(!target||cache.current.attempted.has(target.scope.cooperationId))return;
    const controller=new AbortController(),scope=target.scope;let finished=false;
    cache.current.attempted.add(scope.cooperationId);
    void (async()=>{
      try{
        const value=await api<{cooperation:{cooperationId:string;enterpriseOrgId:string;schoolOrgId:string};demand:{data:{title:string;schoolOrgId:string;required?:{dateRange?:{startDate:string;endDate:string}}}}}>(
          '/'+target.side+'/cooperations/'+encodeURIComponent(scope.cooperationId),{signal:controller.signal,headers:{'X-Organization-Id':target.org}});
        if(controller.signal.aborted||cache.current.key!==key)return;
        if(value.cooperation.cooperationId!==scope.cooperationId||value.cooperation.enterpriseOrgId!==scope.enterpriseOrgId||value.cooperation.schoolOrgId!==scope.schoolOrgId||value.demand.data.schoolOrgId!==scope.schoolOrgId)return;
        const title=value.demand.data.title?.trim();if(!title)return;
        const context=screeningContext(scope.label),range=value.demand.data.required?.dateRange;
        cache.current.names[scope.cooperationId]={title,school:context.school,enterprise:context.enterprise,period:screeningPeriod(range?.startDate,range?.endDate)};
        setState({key,names:{...cache.current.names}});
      }catch(error){if(!controller.signal.aborted&&cache.current.key===key&&error instanceof ApiError&&[401,403,404].includes(error.status)){cache.current.names={};setState({key,names:{}});}/* Denied display access clears cached names; an explicit refresh retries. */}
      finally{finished=true;}
    })();
    return()=>{controller.abort();if(!finished&&cache.current.key===key)cache.current.attempted.delete(scope.cooperationId);};
  },[key,selectedCooperationId]);
  return state.key===key?state.names:{};
}
