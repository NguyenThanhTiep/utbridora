import './PermissionPicker.css';

export type PermissionOption = {code: string; label: string; description?: string};
export type PermissionGroup = {id: string; label: string; description?: string; options: PermissionOption[]};

export function PermissionPicker({value, onChange, groups, disabled = false, label = 'Chọn quyền theo nhiệm vụ'}: {
  value: string[]; onChange: (next: string[]) => void; groups: PermissionGroup[]; disabled?: boolean; label?: string;
}) {
  const update = (codes: string[], checked: boolean) => onChange(checked
    ? [...new Set([...value, ...codes])] : value.filter(code => !codes.includes(code)));
  return <fieldset disabled={disabled}><legend>{label}</legend>{groups.map(group => {
    const codes = group.options.map(option => option.code);
    const all = codes.length > 0 && codes.every(code => value.includes(code));
    return <section key={group.id} className="permission-picker-group">
      <h4>{group.label}</h4>{group.description && <p>{group.description}</p>}
      <label><input type="checkbox" checked={all} ref={input => {if(input)input.indeterminate=!all&&codes.some(code=>value.includes(code));}} onChange={event => update(codes, event.target.checked)}/>Chọn / bỏ cả nhóm {group.label}</label>
      {group.options.map(option => <label key={option.code}>
        <input type="checkbox" checked={value.includes(option.code)} onChange={event => update([option.code], event.target.checked)}/>
        <span>{option.label}{option.description && <small> — {option.description}</small>}</span>
      </label>)}
    </section>;
  })}</fieldset>;
}
