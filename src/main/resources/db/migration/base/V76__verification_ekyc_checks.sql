-- eKYC DEMO of the person who submits an enterprise verification. No card or face image is stored: only the outcome of
-- each check, the name printed on the card, the last 4 digits of its number and the date of birth.
CREATE TABLE verification_ekyc_checks (
 verification_id VARCHAR(36) PRIMARY KEY,
 submission_no INT NOT NULL,
 card_read BOOLEAN NOT NULL,
 back_side_ok BOOLEAN NOT NULL,
 number_consistent BOOLEAN NOT NULL,
 name_matches BOOLEAN NOT NULL,
 liveness_passed BOOLEAN NOT NULL,
 card_face_found BOOLEAN NOT NULL,
 face_distance DECIMAL(6,4) NULL,
 full_name VARCHAR(200) NULL,
 card_last4 CHAR(4) NULL,
 birth_date DATE NULL,
 checked_by VARCHAR(36) NOT NULL,
 checked_at DATETIME(6) NOT NULL,
 FOREIGN KEY (verification_id) REFERENCES enterprise_verifications(id) ON DELETE CASCADE,
 -- A draft that was never submitted has submission number 0.
 CHECK (submission_no >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
