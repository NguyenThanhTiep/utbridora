import type {DemandDraft} from '../../src/modules/cooperation/demand/aiDraft';
export const d01=`Công ty Cổ phần Tập đoàn Hóa chất Đức Giang cần tuyển 20 sinh viên thực tập vị trí Chuyên viên phân tích hóa chất và kiểm soát môi trường tại TP.HCM.

Ngành học áp dụng: Công nghệ sinh học và Kỹ thuật môi trường.
Thời gian thực tập: 12 tuần.
Ngày bắt đầu thực tập: 11/01/2027.
Ngày kết thúc thực tập: 04/04/2027.
Hạn tuyển: 05/01/2027 lúc 17:00.

Mô tả công việc:
- Thực hiện phân tích và kiểm tra chất lượng mẫu hóa chất.
- Tham gia lấy mẫu và đánh giá các chỉ tiêu môi trường.
- Thực hiện chuẩn độ và xử lý số liệu thí nghiệm.
- Sử dụng Python để phân tích dữ liệu và lập báo cáo.
- Hỗ trợ kiểm soát chất lượng và lập kế hoạch sản xuất.

Kỹ năng bắt buộc: Chuẩn độ, Python.
Kỹ năng ưu tiên: Giao tiếp tiếng Anh, Lập kế hoạch sản xuất.

Quyền lợi:
- Hỗ trợ thực tập 3.000.000 đồng/tháng.
- Hỗ trợ ăn trưa và chi phí gửi xe.
- Được Mentor hướng dẫn trực tiếp.
- Được cấp giấy xác nhận hoàn thành thực tập.
- Có cơ hội trở thành nhân viên chính thức sau thực tập.`;
export const majors=[{code:'BIO',name:'Công nghệ sinh học',status:'ACTIVE'},{code:'ENV',name:'Kỹ thuật môi trường',status:'ACTIVE'},{code:'FOOD',name:'Công nghệ thực phẩm',status:'ACTIVE'},{code:'AQUA',name:'Nuôi trồng thủy sản',status:'ACTIVE'}];
export const catalog=Array.from({length:54},(_,i)=>({skillCode:'FIXTURE_'+i,name:'Kỹ năng thử nghiệm '+i}));
catalog.splice(1,0,{skillCode:'CHEM_2',name:'Chuẩn độ'});catalog.splice(20,0,{skillCode:'SEC_4',name:'Python'});catalog.splice(40,0,{skillCode:'ENG_4',name:'Giao tiếp tiếng Anh'});catalog.push({skillCode:'IND_2',name:'Lập kế hoạch sản xuất'});
export const proposal:DemandDraft={mode:'local-java',status:'DISABLED',contextVersion:'synthetic-context',fields:{title:'Thực tập Chuyên viên phân tích hóa chất và kiểm soát môi trường',quantity:'20',location:'TP.HCM',startDate:'2027-01-11',endDate:'2027-04-04',deadline:'2027-01-05T17:00:00',description:'Vị trí: Chuyên viên phân tích hóa chất và kiểm soát môi trường.\n\n'+d01.split('Mô tả công việc:\n')[1].split('\n\nKỹ năng')[0],benefits:d01.split('Quyền lợi:\n')[1].replace('đồng/tháng','VNĐ/tháng')},required:[{skillCode:'CHEM_2',minLevel:null,minYearsPractice:null},{skillCode:'SEC_4',minLevel:null,minYearsPractice:null}],preferred:[{skillCode:'ENG_4',minLevel:null,minYearsPractice:null},{skillCode:'IND_2',minLevel:null,minYearsPractice:null}],majorCodes:['BIO','ENV'],durationWeeks:12,supportVndPerMonth:3000000,missing:[],conflicts:[],notices:[]};
