import {assert,hash,fs,path,root} from './common.mjs';
export function ownedPath(value){const result=path.resolve(value);assert(result.startsWith(root+path.sep));let current=result;while(current!==root){if(fs.existsSync(current)){assert(!fs.lstatSync(current).isSymbolicLink(),'Reparse point rejected');assert.equal(fs.realpathSync(current),current);}current=path.dirname(current);}return result;}
// docker cp stdout is a tar stream. Hash the opaque file payload, not volatile tar metadata.
// No extraction or decryption; no key/flow bytes are persisted or printed.
export function opaqueFileDigest(tar,expected){
 assert(Buffer.isBuffer(tar)&&tar.length<=16*1024*1024&&tar.length%512===0);let result;
 for(let at=0;at+512<=tar.length;){const header=tar.subarray(at,at+512);if(header.every(v=>v===0))break;
  const octal=b=>{const value=b.toString('ascii').replace(/\0.*$/,'').trim();assert(/^[0-7]+$/.test(value));return Number.parseInt(value,8);};
  const checksum=octal(header.subarray(148,156));let sum=0;for(let i=0;i<512;i++)sum+=i>=148&&i<156?32:header[i];assert.equal(checksum,sum,'Invalid storage archive header');
  const size=octal(header.subarray(124,136));assert(Number.isSafeInteger(size)&&size>=0&&at+512+size<=tar.length);
  const type=header[156],name=header.subarray(0,100).toString('utf8').replace(/\0.*$/,'');
  if(type===0||type===48){assert(!result,'Only one owned regular file expected');assert.equal(name.split('/').at(-1),expected);assert(!name.split('/').includes('..'));assert(size>0);result={sha256:hash(tar.subarray(at+512,at+512+size)),bytes:size};}
  else assert([120,103,53].includes(type),'Unsupported archive entry');
  at+=512+Math.ceil(size/512)*512;
 }
 assert(result,'Owned file missing from archive');return result;
}
