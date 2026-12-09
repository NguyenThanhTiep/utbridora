const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const compactKeys={orgId:'o',schoolId:'s',termId:'t'} as const;
export function compactId(id:string):string|null {
  if(!uuid.test(id))return null;
  return btoa(String.fromCharCode(...id.replaceAll('-','').match(/../g)!.map(x=>parseInt(x,16)))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export function expandId(value:string):string|null {
  if(!/^[\w-]{22}$/.test(value))return null;
  try{const bytes=atob(value.replaceAll('-','+').replaceAll('_','/')+'==');
    const hex=Array.from(bytes,c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');
    const id=[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
    return compactId(id)===value?id:null;
  }catch{return null;}
}
