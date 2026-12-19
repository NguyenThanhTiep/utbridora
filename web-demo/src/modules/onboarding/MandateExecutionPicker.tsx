import {useState} from 'react';
import {PermissionPicker} from '../../components/PermissionPicker';
import {SCHOOL_MANDATE_PERMISSION_GROUPS,ENTERPRISE_MANDATE_PERMISSION_GROUPS,labelForPermission} from '../../permissions/catalog';
import './mandate-execution.css';

export type DirectPlan={directPermissionCodes:string[];directProfileReadFields:string[];directScope:'NONE'|'ACTIVE_TERMS'|'ORGANIZATION'};
export const emptyDirectPlan=():DirectPlan=>({directPermissionCodes:[],directProfileReadFields:[],directScope:'NONE'});
const fieldNames:Record<string,string>={displayName:'Họ tên',studentCode:'Mã sinh viên',majorCode:'Ngành học',skills:'Kỹ năng',projects:'Dự án',certificates:'Chứng chỉ',cv:'CV',evidence:'Minh chứng',email:'Email',phone:'Điện thoại'};
const enterpriseDirect=new Set(['SCREENING_MANAGE','SCREENING_TEMPLATE_MANAGE','FREELANCE_PROJECT_MANAGE']);

export function MandateExecutionPicker({school,value,onChange}:{school:boolean;value:DirectPlan;onChange:(plan:DirectPlan)=>void}) {
  const [search,setSearch]=useState('');
  const normalize=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d');
  const groups=(school?SCHOOL_MANDATE_PERMISSION_GROUPS:ENTERPRISE_MANDATE_PERMISSION_GROUPS)
    .map(group=>({...group,description:group.id==='school-people'?'Đại diện trực tiếp làm việc trong kỳ; đọc hồ sơ chỉ theo những trường thông tin được chọn riêng bên dưới.':group.description,
      options:group.options.filter(option=>(school?option.code!=='school:delegation:manage':enterpriseDirect.has(option.code))&&normalize(group.label+' '+option.label+' '+option.code).includes(normalize(search.trim())))})).filter(group=>group.options.length);
  const profile=value.directPermissionCodes.includes('student_profile:school:read');
  return <section className="mandate-execution" aria-label="Quyền đại diện được trực tiếp thực hiện">
    <div className="mandate-execution-heading"><span>01 · TRỰC TIẾP THỰC HIỆN</span><h4>Đại diện được tự làm những công việc nào?</h4>
      <p>Các quyền này do Admin phê duyệt cho chính người đại diện. Giao việc cho cán bộ không làm mất quyền trực tiếp; quyền giao tiếp được chọn riêng ở phần bên dưới.</p></div>
    {!school&&<p>Phần này chọn quyền trực tiếp trong tuyển chọn và dự án. Các thao tác vận hành tổ chức cơ bản vẫn kiểm tra ủy nhiệm hiện hành; quyền đối tác được chọn riêng.</p>}
    <label>Tìm quyền trực tiếp<input type="search" value={search} maxLength={100} placeholder="Tìm theo công việc, nhóm hoặc mã quyền…" onChange={event=>setSearch(event.target.value)}/></label>
    <p className="mandate-execution-count" role="status">Đã chọn {value.directPermissionCodes.length} quyền trực tiếp{search.trim()?' · Lọc chỉ thay danh sách hiển thị, không bỏ các quyền đã chọn. Nút chọn nhóm chỉ chọn các quyền đang hiển thị.':''}.</p>
    <PermissionPicker groups={groups} value={value.directPermissionCodes} label="Quyền được trực tiếp thực hiện" onChange={codes=>onChange({...value,directPermissionCodes:codes,directProfileReadFields:codes.includes('student_profile:school:read')?value.directProfileReadFields:[],directScope:codes.length?value.directScope:'NONE'})}/>
    {!groups.length&&<p>Không có quyền phù hợp. Thử từ khóa khác hoặc xóa bộ lọc.</p>}
    {profile&&<fieldset className="mandate-execution-fields"><legend>Thông tin sinh viên đại diện được trực tiếp đọc</legend><p>Chỉ chọn các trường phục vụ công việc; độc lập với giới hạn được giao cho cán bộ.</p>
      {Object.entries(fieldNames).map(([code,name])=><label key={code}><input type="checkbox" required={value.directProfileReadFields.length===0&&code==='displayName'} checked={value.directProfileReadFields.includes(code)} onChange={event=>onChange({...value,directProfileReadFields:event.target.checked?[...value.directProfileReadFields,code]:value.directProfileReadFields.filter(field=>field!==code)})}/>{name}</label>)}
      {!value.directProfileReadFields.length&&<p role="status">Cần chọn ít nhất một trường thông tin khi cấp quyền đọc hồ sơ.</p>}</fieldset>}
    {value.directPermissionCodes.length>0&&<label className="mandate-execution-scope"><input type="checkbox" required checked={value.directScope!=='NONE'} onChange={event=>onChange({...value,directScope:event.target.checked?(school?'ACTIVE_TERMS':'ORGANIZATION'):'NONE'})}/>
      <span><strong>Xác nhận phạm vi quyền trực tiếp</strong><small>{school?'Áp dụng cho các kỳ đang hoạt động và kỳ được kích hoạt sau của đúng trường này, trong thời hạn ủy nhiệm và không quá ngày kết thúc từng kỳ.':'Chỉ áp dụng trong doanh nghiệp này. Tuyển chọn/dự án vẫn cần hợp tác hợp lệ; người phỏng vấn và người chấm vẫn phải được phân công theo kế hoạch.'}</small></span></label>}
    {!value.directPermissionCodes.length&&<p className="mandate-execution-empty">Chưa chọn quyền trực tiếp. Phê duyệt đại diện sẽ không tự cấp các công việc này.</p>}
  </section>;
}
export function MandateExecutionSummary({plan}:{plan:Partial<DirectPlan>}) {
  return <section className="mandate-execution-summary"><h4>Quyền đại diện trực tiếp thực hiện</h4>
    <p>{plan.directPermissionCodes?.map(labelForPermission).join(', ')||'Không cấp quyền trực tiếp mới.'}</p>
    {!!plan.directPermissionCodes?.length&&<p>Phạm vi: {plan.directScope==='ACTIVE_TERMS'?'Các kỳ đang hoạt động và được kích hoạt sau của trường, trong thời hạn ủy nhiệm.':'Trong doanh nghiệp; vẫn kiểm điều kiện của từng kế hoạch/dự án.'}</p>}
    {!!plan.directProfileReadFields?.length&&<p>Thông tin sinh viên được đọc: {plan.directProfileReadFields.map(field=>fieldNames[field]||field).join(', ')}.</p>}
  </section>;
}
