import { useId, useRef } from 'react';
import { Field, Icon } from '../../../components';
import type { DateRange } from '../types';

// availabilityDeclared=false thì availablePeriods phải là []; declared=true với [] là khai báo rỗng có chủ ý (BC11 v1.0 dòng 784).
export function AvailabilityEditor({ declared, periods, errors, groupError, disabled, setDeclared, setPeriods }: {
  declared: boolean; periods: DateRange[]; errors: Record<number, string>; groupError: string; disabled: boolean;
  setDeclared: (value: boolean) => void; setPeriods: (value: DateRange[]) => void;
}) {
  const id = useId();
  // Row IDs stay stable when a sibling is edited or removed, even for identical date ranges.
  const occurrences = new Map<string, number>();
  const rows = useRef(periods.map(period => {
    const key = 'availability:' + JSON.stringify([period.startDate, period.endDate]);
    const occurrence = occurrences.get(key) ?? 0;
    occurrences.set(key, occurrence + 1);
    return occurrence ? key + ':' + occurrence : key;
  }));
  const nextRow = useRef(periods.length);
  const update = (index: number, key: keyof DateRange, value: string) =>
    setPeriods(periods.map((period, at) => at === index ? { ...period, [key]: value } : period));
  return <fieldset className="student-fieldset student-form-block tone-amber" disabled={disabled}>
    <legend><Icon name="calendar" size={17} />Thời gian có thể tham gia</legend>
    {/* Frame 477:11355 "Lịch rảnh cho kỳ thực tập": nhãn trạng thái đọc từ bản đang khai trên form. */}
    <p className="student-availability-status">Trạng thái khai báo <span className={'student-status' + (!declared ? '' : periods.length ? ' tone-success' : ' tone-warning')}>
      {declared ? (periods.length ? 'Đã khai ' + periods.length + ' khoảng thời gian' : 'Đã khai báo, chưa có khoảng thời gian') : 'Chưa khai báo'}</span></p>
    <label className="student-checkbox"><input type="checkbox" checked={declared} onChange={event => setDeclared(event.target.checked)}
      {...(groupError ? { 'aria-invalid': true, 'aria-describedby': id + '-group' } : {})} />Tôi khai báo thời gian có thể tham gia thực tập</label>
    {groupError && <p className="student-field-error" id={id + '-group'}>{groupError}</p>}
    {declared && <>
      {periods.length === 0 && <p className="field-hint">Chưa có khoảng thời gian nào. Nếu lưu như vậy, hồ sơ ghi nhận bạn đã khai báo nhưng chưa có khoảng thời gian phù hợp.</p>}
      {periods.map((period, index) => {
        const errorId = id + '-period-' + index;
        const invalid = errors[index] ? { 'aria-invalid': true, 'aria-describedby': errorId } : {};
        return <fieldset className="student-period" key={rows.current[index]} data-draft-row={rows.current[index]}>
          <legend>Khoảng thời gian {index + 1}</legend>
          <div className="student-period-fields">
            <Field label="Từ ngày" type="date" value={period.startDate} onChange={value => update(index, 'startDate', value)} {...invalid}
              dateRange={{
                startValue: period.startDate,
                endValue: period.endDate,
                activeEndpoint: 'start',
                startLabel: 'Từ ngày',
                endLabel: 'Đến ngày',
                onApplyRange: (startDate, endDate) => setPeriods(periods.map((item, at) => at === index ? { startDate, endDate } : item)),
              }} />
            <Field label="Đến ngày" type="date" value={period.endDate} min={period.startDate || undefined} onChange={value => update(index, 'endDate', value)} {...invalid}
              dateRange={{
                startValue: period.startDate,
                endValue: period.endDate,
                activeEndpoint: 'end',
                startLabel: 'Từ ngày',
                endLabel: 'Đến ngày',
                onApplyRange: (startDate, endDate) => setPeriods(periods.map((item, at) => at === index ? { startDate, endDate } : item)),
              }} />
          </div>
          {errors[index] && <p className="student-field-error" id={errorId}>{errors[index]}</p>}
          <button type="button" className="text-button" onClick={() => {rows.current.splice(index,1);setPeriods(periods.filter((_, at) => at !== index));}}><Icon name="close" size={15} />Xóa<span className="student-sr-only"> khoảng {index + 1}</span></button>
        </fieldset>;
      })}
      <button type="button" className="secondary student-add-period" onClick={() => {rows.current.push('new:' + nextRow.current++);setPeriods([...periods, { startDate: '', endDate: '' }]);}}><Icon name="plus" size={16} />Thêm khoảng thời gian</button>
    </>}
  </fieldset>;
}
