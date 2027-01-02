import { Field, Icon } from '../../../components';
import type { SkillRow } from './form';
import { useKnownSkills } from './SkillCatalogContext';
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
  const isPreferred = label === 'Ưu tiên';
  const knownSkills = useKnownSkills();
  const skillNames = useTaxonomySkillNames();

  const update = (id: string, patch: Partial<SkillRow>) =>
    change(rows.map(row => (row.id === id ? { ...row, ...patch } : row)));

  return (
    <div className="cooperation-skills demand-skill-group">
      {rows.length === 0 ? (
        <p className="demand-skill-empty">
          Chưa có kỹ năng {lower}. Bấm vào ô tìm kiếm phía trên để xem toàn bộ danh mục và chọn nhanh.
        </p>
      ) : (
        <div className="demand-skill-cards-scroll">
          {rows.map((row, index) => {
            const code = row.skillCode.trim();
            const matched = knownSkills[code];
            return (
              <div key={row.id} className="cooperation-skill-row demand-skill-card-compact">
                <div className="demand-skill-card-heading">
                  <div className="demand-skill-card-title">
                    <span className={'demand-skill-name-tag' + (isPreferred ? ' is-preferred' : '')}>
                      {matched?.name || skillNames[code] || code || `Kỹ năng ${String(index + 1).padStart(2, '0')}`}
                    </span>
                    {code && <span className="demand-skill-code-pill">{code}</span>}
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
                <Field
                  label="Cấp độ tối thiểu (1–5)"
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
                  label="Số năm thực hành tối thiểu"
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
          })}
        </div>
      )}

      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
