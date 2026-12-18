import {useId,useState} from 'react';
import {Icon} from '../../components';

type Option={value:string;label:string};
const searchText=(value:string)=>value.normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLocaleLowerCase('vi');

/** Presentation only; values remain the reference identifiers supplied by the API. */
export function PartnerReferencePicker({label,options,selected,onChange}:{label:string;options:Option[];selected:string[];onChange:(values:string[])=>void}){
  const [query,setQuery]=useState(''),id=useId();
  const unique=[...new Map(options.map(option=>[option.value,option])).values()];
  const visible=unique.filter(option=>searchText(option.label).includes(searchText(query.trim())));
  return <fieldset className="partner-choice-picker">
    <legend>{label}</legend>
    <label className="partner-choice-search"><Icon name="search" size={16}/><input type="search" aria-label={'Tìm '+label.toLocaleLowerCase('vi')} placeholder="Tìm nhanh…" value={query} onChange={event=>setQuery(event.target.value)}/></label>
    <div className="partner-choice-count"><span id={id}>Có thể chọn nhiều mục</span><b>{selected.length} đã chọn</b></div>
    {!!selected.length&&<div className="partner-selected-chips" aria-label={label+' đã chọn'}>{selected.map(value=><button type="button" key={value} aria-label={'Bỏ chọn '+(unique.find(option=>option.value===value)?.label||value)} onClick={()=>onChange(selected.filter(item=>item!==value))}>{unique.find(option=>option.value===value)?.label||value}<Icon name="close" size={12}/></button>)}</div>}
    <div className="partner-choice-options" aria-describedby={id}>{visible.map(option=><label className="partner-choice-option" key={option.value}><input type="checkbox" checked={selected.includes(option.value)} onChange={event=>onChange(event.target.checked?[...selected,option.value]:selected.filter(item=>item!==option.value))}/><span>{option.label}</span><Icon name="check" size={14}/></label>)}{!visible.length&&<p className="partner-muted">{unique.length?'Không có mục phù hợp với từ khóa.':'Chưa có danh mục được cung cấp.'}</p>}</div>
  </fieldset>;
}

export function PartnerDraftNotice({dirty,saved,published}:{dirty:boolean;saved:boolean;published:boolean}){
  const savedOnly=saved&&!dirty;
  return <div className="partner-draft-notice" data-state={dirty?'dirty':savedOnly?'saved':'guidance'} role="note">
    <span className="partner-draft-notice-icon" aria-hidden="true"><Icon name={dirty?'edit':savedOnly?'clock':'info'} size={20}/></span>
    <div><strong>{dirty?'Thay đổi chưa được lưu':savedOnly?'Đã lưu nháp, chờ công bố':published?'Bản nháp và bản công bố được quản lý riêng':'Hoàn thiện hồ sơ trước khi công bố'}</strong><p>{dirty?'Bạn vừa thay đổi ảnh/nội dung trong bản nháp — nhớ bấm ':savedOnly?'Ảnh và nội dung mới đang ở bản nháp. Bấm ':<>Để cập nhật nội dung hiển thị ra ngoài, bấm </>}{!savedOnly&&<><b>Lưu nháp</b> rồi </>}<b>Xem trước nháp để công bố</b>{savedOnly?' và xác nhận đúng nội dung, nhóm người xem.':' để hiển thị ra ngoài sau khi xác nhận.'}</p></div>
  </div>;
}
