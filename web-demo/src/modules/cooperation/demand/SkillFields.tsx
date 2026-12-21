import { Field, Icon } from '../../../components';
import { skillRow, type SkillRow } from './form';
import { useKnownSkills } from './SkillCatalogContext';
import { SkillCodeInput } from './SkillCodeInput';
import { useTaxonomySkillNames } from '../referenceNames';

export function SkillFields({
  label,
  rows,
  change,
  error,
}: {
  label: string;
  rows: SkillRow[];
  change: (rows: SkillRow[]) => void;
  error?: string;
}) {
  const lower = label.toLowerCase();
  const groupTitle = label === 'Bắt buộc' ? 'Kỹ năng bắt buộc' : label === 'Ưu tiên' ? 'Kỹ năng ưu tiên' : label;
  const knownSkills = useKnownSkills();
  const skillNames = useTaxonomySkillNames();
  const knownList = Object.values(knownSkills);

  const update = (id: string, patch: Partial<SkillRow>) =>
    change(rows.map(row => (row.id === id ? { ...row, ...patch } : row)));

  return (
    <div className="cooperation-skills demand-skill-group">
      <div className="demand-skill-group-header">
        <div className="demand-skill-group-title">
          <span>{groupTitle}</span>
          <span className="demand-section-count" aria-hidden="true">{rows.length}</span>
        </div>
        <button
          type="button"
          className="secondary demand-skill-add-manual"
          onClick={() => change([...rows, skillRow()])}
        >
          <Icon name="plus" size={14} />
          Thêm kỹ năng {lower}
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="demand-skill-empty">
          Chưa chọn kỹ năng {lower}. Chọn nhanh từ danh sách trên hoặc nhấn “Thêm kỹ năng {lower}”.
        </p>
      ) : (
        rows.map((row, index) => {
          const code = row.skillCode.trim();
          const matchedName = knownSkills[code]?.name || skillNames[code];
          return (
            <div key={row.id} className="cooperation-skill-row">
              <div className="demand-skill-card-heading">
                <div className="demand-skill-card-title">
                  <span>Kỹ năng {String(index + 1).padStart(2, '0')}</span>
                  {matchedName && <span className="demand-skill-name-tag">{matchedName}</span>}
                </div>
                <button
                  type="button"
                  className="secondary"
                  aria-label={`Xóa kỹ năng ${lower} ${index + 1}`}
                  onClick={() => change(rows.filter(item => item.id !== row.id))}
                >
                  <Icon name="close" size={15} />
                </button>
              </div>
              <SkillCodeInput
                label={`${label}: mã kỹ năng ${index + 1}`}
                skills={knownList}
                value={row.skillCode}
                change={value => update(row.id, { skillCode: value })}
              />
              <Field
                label="Cấp độ tối thiểu"
                aria-label={`${label}: cấp độ tối thiểu ${index + 1}`}
                value={row.minLevel}
                placeholder="1–5"
                onChange={value => update(row.id, { minLevel: value })}
                required={false}
                type="number"
                min={1}
                max={5}
                step={1}
              />
              <Field
                label="Số năm tối thiểu"
                aria-label={`${label}: số năm tối thiểu ${index + 1}`}
                value={row.minYearsPractice}
                placeholder="VD: 0.5"
                onChange={value => update(row.id, { minYearsPractice: value })}
                required={false}
                type="number"
                min={0}
                max={50}
                step={0.25}
              />
            </div>
          );
        })
      )}

      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
