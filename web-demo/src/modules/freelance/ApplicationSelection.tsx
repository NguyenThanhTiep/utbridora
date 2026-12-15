import {useEffect,useState} from 'react';
import {api} from '../../api';
import {ConfirmAction,Notice} from '../workspace-ui';
import {GroupChat} from '../collaboration/GroupChat';
import {SelectionTerms} from './QualityFields';
import {root,type Application,type Command,type SelectionPolicy} from './types';

type Result={id:string;resultNo:number;total100:number;outcome:string;feedback:string;scores:Record<string,number>};
type Selection={id:string;applicationVersion:number;policy:SelectionPolicy|null;attempt:{version:number;submitBy:string;submittedAt:string|null;answer:string|null}|null;results:Result[];interviews?:Meeting[];capabilities:string[]};
type Meeting={id:string;title:string;state:string;scheduleVersion:number};
export function ApplicationSelection({refreshKey,commandLocked,userId,application:a,manage,locked,command,denied,dirty,onBusyChange}:{refreshKey:number;commandLocked:boolean;userId:string;application:Application;manage:boolean;locked:boolean;command:Command;denied:(e:unknown)=>boolean;dirty:(v:boolean)=>void;onBusyChange?:(v:boolean)=>void}){
 const [value,setValue]=useState<Selection|null>(null),[error,setError]=useState(''),[answer,setAnswer]=useState(''),[scores,setScores]=useState<Record<string,string>>({}),[feedback,setFeedback]=useState(''),[meeting,setMeeting]=useState(''),[interviewOpen,setInterviewOpen]=useState(false),[clock,setClock]=useState(Date.now());
 const [until,setUntil]=useState(()=>{const d=new Date(Date.now()+24*3600000);return new Date(d.valueOf()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);});
 useEffect(()=>{const c=new AbortController();void api<Selection>(`${root}/applications/${a.id}/selection`,{signal:c.signal}).then(v=>{if(!c.signal.aborted){if(v.id!==a.id)throw Error('Invalid application');setValue(v);}}).catch(e=>{if(!c.signal.aborted&&!denied(e))setError('Chưa tải được nội dung tuyển chọn.');});return()=>c.abort();},[a.id,a.version,refreshKey,interviewOpen]);
 useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer);},[]);
 const interview=value?.policy&&['INTERVIEW','BOTH'].includes(value.policy.mode);
 if(!value?.policy)return error?<Notice tone="danger">{error}</Notice>:null;
 const meetings=value.interviews||[],rule=value.policy,caps=value.capabilities,expired=!!value.attempt&&clock>=Date.parse(value.attempt.submitBy);
 const valid=rule.criteria.every(c=>scores[c.code]?.trim()!==''&&Number.isFinite(Number(scores[c.code]))&&Number(scores[c.code])>=0&&Number(scores[c.code])<=5)&&!!feedback.trim()&&(!interview||!!meeting)&&(!['WRITTEN','BOTH'].includes(rule.mode)||!!value.attempt?.submittedAt);
 const total=rule.criteria.reduce((sum,c)=>sum+Number(scores[c.code]||0)*c.weight/5,0),passed=valid&&total>=rule.passMark;
 async function run(action:string,body:object){const result=await command(`${root}/applications/${a.id}/selection/${action}`,body);if(result){setValue(result as unknown as Selection);dirty(false);}}
 return <section className="fl-selection-panel" aria-label="Kiểm tra năng lực ứng viên"><SelectionTerms value={rule}/>{error&&<Notice tone="danger">{error}</Notice>}
 {!manage&&caps.includes('START')&&<ConfirmAction disabled={locked} title="Bắt đầu bài kiểm tra?" description={`Bạn có ${rule.durationMinutes} phút trong hạn nhận đơn. Chỉ bắt đầu khi sẵn sàng; mỗi đơn có một bài làm.`} onConfirm={()=>void run('start',{expectedVersion:value.applicationVersion})}>Bắt đầu bài kiểm tra</ConfirmAction>}
 {value.attempt&&<p>{value.attempt.submittedAt?'Đã nộp bài kiểm tra':`Hạn nộp bài: ${new Date(value.attempt.submitBy).toLocaleString('vi-VN')}`}</p>}
 {!manage&&caps.includes('SUBMIT')&&!expired&&<fieldset disabled={locked}><label>Bài làm kiểm tra<textarea aria-label="Bài làm kiểm tra" rows={8} maxLength={20000} value={answer} onChange={e=>{setAnswer(e.target.value);dirty(true);}}/></label><ConfirmAction disabled={!answer.trim()} title="Nộp bài kiểm tra?" description="Bài làm đã nộp được giữ nguyên để doanh nghiệp đánh giá." onConfirm={()=>void run('submit',{expectedVersion:value.attempt!.version,answer})}>Nộp bài kiểm tra</ConfirmAction></fieldset>}
 {expired&&!value.attempt?.submittedAt&&<Notice tone="warning">Đã hết hạn làm bài. Nội dung chưa nộp không được tính là bài hoàn thành.</Notice>}
 {value.attempt?.answer&&<details open={manage}><summary>Bài làm đã nộp</summary><p className="fl-preserve">{value.attempt.answer}</p></details>}
 {interview&&<><button type="button" className="secondary" disabled={locked} onClick={()=>setInterviewOpen(v=>!v)}>{interviewOpen?'Đóng lịch phỏng vấn':'Mở lịch phỏng vấn'}</button>{interviewOpen&&<GroupChat userId={userId} groupId={a.id} ownerType="FREELANCE_APPLICATION" embedded view="meetings" disabled={commandLocked} onBusyChange={onBusyChange}/>}</>}
 {manage&&caps.includes('EVALUATE')&&<fieldset disabled={locked}><legend>Đánh giá và quyết định tuyển</legend><p>Điểm và nhận xét được công bố cùng lúc. Thang điểm 0–5; tổng quy đổi {total.toFixed(2)}/100.</p>{rule.criteria.map(c=><label key={c.code}>{c.label} ({c.weight}%)<input type="number" min={0} max={5} step="0.5" required value={scores[c.code]??''} onChange={e=>{setScores(v=>({...v,[c.code]:e.target.value}));dirty(true);}}/></label>)}
 {interview&&<label>Buổi phỏng vấn đã kết thúc<select aria-label="Buổi phỏng vấn đã kết thúc" value={meeting} onChange={e=>{setMeeting(e.target.value);dirty(true);}}><option value="">Chọn buổi đã phỏng vấn</option>{meetings.map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select></label>}
 <label>Nhận xét tuyển chọn<textarea maxLength={2000} required value={feedback} onChange={e=>{setFeedback(e.target.value);dirty(true);}}/></label><label>Hạn xác nhận nhận việc<input type="datetime-local" value={until} onChange={e=>{setUntil(e.target.value);dirty(true);}}/></label>
 <div className="fl-actions">{[false,true].map(send=><ConfirmAction key={String(send)} disabled={!valid||send&&(!passed||!until)} className={send?'':'secondary'} title={send?'Công bố đạt và gửi lời mời?':'Công bố kết quả tuyển chọn?'} description="Kết quả được lưu theo đơn và tiêu chí đã công bố. Sinh viên vẫn tự xác nhận nhận việc." onConfirm={()=>{const chosen=meetings.find(m=>m.id===meeting);void run('evaluate',{expectedVersion:value.applicationVersion,scores:Object.fromEntries(Object.entries(scores).map(([k,v])=>[k,Number(v)])),feedback,meetingId:chosen?.id??null,meetingScheduleVersion:chosen?.scheduleVersion??null,offerConfirmBy:send?new Date(until).toISOString():null});}}>{send?'Đạt và gửi lời mời':'Công bố kết quả'}</ConfirmAction>)}</div></fieldset>}
 {!!value.results.length&&<section><h4>Kết quả tuyển chọn</h4>{value.results.map(r=><Notice key={r.id} tone={r.outcome==='PASS'?'success':'warning'} title={`${r.outcome==='PASS'?'Đạt':'Chưa đạt'} · ${Number(r.total100).toFixed(2)}/100 · lần ${r.resultNo}`}><p>{r.feedback}</p></Notice>)}</section>}
 </section>;
}
