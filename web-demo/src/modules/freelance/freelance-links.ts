import {api,ApiError} from '../../api';
import {root, type Application, type Page, type Project} from './types';

/** Reviewer projects are readable through the queue, not the enterprise draft API. */
export async function findAccessibleProject(id:string, current:()=>boolean, signal?:AbortSignal):Promise<Project|undefined>{
  for(const path of [root+'/me/projects',root+'/review-queue']){
    let cursor:string|null=null;const seen=new Set<string>();
    do{
      let page:Page<Project>;
      try{
        page=await api(path+(cursor?'?cursor='+encodeURIComponent(cursor):''),{signal});
      }catch(e){
        if(e instanceof ApiError&&[403,404].includes(e.status)&&e.errorCode!=='CSRF_INVALID')break;
        throw e;
      }
      if(!current())return;
      const match=page.content.find(project=>project.id===id);if(match)return match;
      cursor=page.nextCursor;if(cursor&&seen.has(cursor))break;if(cursor)seen.add(cursor);
    }while(cursor);
  }
  if(!current())return;
  const project=await api<Project>(root+'/projects/'+encodeURIComponent(id),{signal});
  return current()?project:undefined;
}

/** Only traverse lists the current subject is already permitted to read. */
export async function findAccessibleApplication(id:string, current:()=>boolean, signal?:AbortSignal):Promise<Application|undefined>{
  async function find(path:string):Promise<Application|undefined>{
    let cursor:string|null=null;const seen=new Set<string>();
    do{
      const page:Page<Application>=await api(path+(cursor?'?cursor='+encodeURIComponent(cursor):''),{signal});
      if(!current())return;
      const match=page.content.find(application=>application.id===id);if(match)return match;
      cursor=page.nextCursor;if(cursor&&seen.has(cursor))return;if(cursor)seen.add(cursor);
    }while(cursor);
  }
  const own=await find(root+'/me/applications');if(own||!current())return own;
  let cursor:string|null=null;const seen=new Set<string>();
  do{
    const page:Page<Project>=await api(root+'/me/projects'+(cursor?'?cursor='+encodeURIComponent(cursor):''),{signal});
    if(!current())return;
    for(const project of page.content){
      const match=await find(root+'/projects/'+encodeURIComponent(project.id)+'/applications');if(match||!current())return match;
    }
    cursor=page.nextCursor;if(cursor&&seen.has(cursor))return;if(cursor)seen.add(cursor);
  }while(cursor);
}
