ALTER TABLE internship_groups ADD COLUMN name VARCHAR(100) NULL;

UPDATE internship_groups AS g
JOIN (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY cohort_id ORDER BY code, id) AS ordinal
    FROM internship_groups
) AS groups_in_order ON groups_in_order.id = g.id
SET g.name = CONCAT('Nhóm ', groups_in_order.ordinal)
WHERE LOWER(g.code) REGEXP '^(g-)?[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$';
