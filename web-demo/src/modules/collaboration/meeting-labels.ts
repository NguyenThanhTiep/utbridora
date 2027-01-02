const MEETING_STATES:Record<string,string>={SCHEDULED:'Đã lên lịch',OPEN:'Đang diễn ra',ENDING:'Đang kết thúc',ENDED:'Đã kết thúc',CANCELLED:'Đã hủy'};
const ADMISSION_STATES:Record<string,string>={WAITING:'Đang chờ duyệt',APPROVED:'Được phép vào',CONSUMED:'Đã tham gia',EXPIRED:'Hết hạn',DENIED:'Bị từ chối',REVOKED:'Đã thu hồi'};
export function meetingStateLabel(state:string){return Object.prototype.hasOwnProperty.call(MEETING_STATES,state)?MEETING_STATES[state]:'Đang cập nhật';}
export function admissionLabel(state:string){return Object.prototype.hasOwnProperty.call(ADMISSION_STATES,state)?ADMISSION_STATES[state]:'Đang cập nhật';}
