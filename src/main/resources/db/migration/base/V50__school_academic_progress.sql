-- Unknown academic facts stay NULL. Only the school eligibility workflow confirms these values.
ALTER TABLE student_term_eligibilities
    ADD COLUMN study_year INT NULL,
    ADD COLUMN accumulated_credits DECIMAL(7,2) NULL,
    ADD CONSTRAINT ck_eligibility_study_year CHECK (study_year IS NULL OR study_year BETWEEN 1 AND 12),
    ADD CONSTRAINT ck_eligibility_credits CHECK (accumulated_credits IS NULL OR accumulated_credits BETWEEN 0 AND 1000);
