export type NextAction={code:string;label:string;href:string|null;targetId:string};
export type NextAdvice={source:'java';summary:string;actions:NextAction[]};
const codes=new Set(['EDIT_DEMAND','OPEN_COOPERATION','REVIEW_COOPERATION','OPEN_SCREENING']);
/** A failed or incompatible read must never take down the surrounding unsaved editor. */
export function nextAdvice(value:unknown):NextAdvice {
  if(!value||typeof value!=='object')throw new Error('Invalid next-step response');
  const a=value as NextAdvice;
  if(a.source!=='java'||typeof a.summary!=='string'||!Array.isArray(a.actions)||a.actions.length>5
    ||a.actions.some(x=>!x||!codes.has(x.code)||typeof x.label!=='string'||typeof x.targetId!=='string'
      ||!(x.href===null||typeof x.href==='string'&&x.href.startsWith('/')&&!x.href.startsWith('//'))))throw new Error('Invalid next-step response');
  return a;
}
