import type {DemandDraft} from '../../src/modules/cooperation/demand/aiDraft';

// Deterministic HTTP mock for the preview UI. Native Java extraction has separate tests.
// Keep CI independent of optional capture files produced on a developer's machine.
const natural:DemandDraft={
  mode:'local-java',status:'DISABLED',contextVersion:'synthetic-context',
  fields:{title:'Thực tập Backend Java',description:'Vị trí Backend Java: phát triển API với Spring Boot, MySQL; ưu tiên Docker.',
    quantity:'20',location:'TP.HCM',benefits:'Hỗ trợ 3.000.000 VND/tháng',
    startDate:'2027-01-10',endDate:'2027-04-04',deadline:'2027-01-05T09:00:00'},
  required:[],preferred:[],majorCodes:[],durationWeeks:12,supportVndPerMonth:3000000,
  missing:[],conflicts:[],notices:['Chưa tìm thấy Spring Boot trong danh mục kỹ năng hiện hành.',
    'Mốc thực tập có giờ; trường ngày bắt đầu và kết thúc chỉ lưu ngày dân sự.'],
  suggestions:[{kind:'SKILL',code:'JAVA',name:'Java',reason:'Đề xuất mô phỏng; cần tự chọn bắt buộc hoặc ưu tiên trước khi áp dụng.'}],
};
export const naturalSamples:Record<string,DemandDraft>={natural,both:{...natural,suggestions:[...natural.suggestions!,
  {kind:'MAJOR',code:'IT',name:'Công nghệ thông tin',reason:'Đề xuất mô phỏng; cần xác nhận ngành trước khi áp dụng.'}]}};
