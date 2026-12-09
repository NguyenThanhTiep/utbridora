-- Additive calendar foundation. No grants, provider requests, mail or demo data changes.
CREATE TABLE workspace_meetings (
 id VARCHAR(36) PRIMARY KEY, owner_type VARCHAR(32) NOT NULL, owner_id VARCHAR(36) NOT NULL,
 organizer_id VARCHAR(36) NOT NULL, host_user_id VARCHAR(36) NOT NULL,
 title VARCHAR(160) NOT NULL, starts_at DATETIME(6) NOT NULL, ends_at DATETIME(6) NOT NULL,
 state VARCHAR(16) NOT NULL DEFAULT 'SCHEDULED', schedule_version BIGINT NOT NULL DEFAULT 1,
 version BIGINT NOT NULL DEFAULT 1, created_at DATETIME(6) NOT NULL,
 CHECK(state IN ('SCHEDULED','OPEN','ENDING','ENDED','CANCELLED')),
 CHECK(starts_at<ends_at), CHECK(version BETWEEN 1 AND 9007199254740991),
 CHECK(schedule_version BETWEEN 1 AND 9007199254740991),
 FOREIGN KEY(organizer_id) REFERENCES users(id), FOREIGN KEY(host_user_id) REFERENCES users(id),
 INDEX ix_meeting_owner(owner_type,owner_id,starts_at,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Immutable schedule/invitation generations; an RSVP never changes the official time.
CREATE TABLE workspace_meeting_schedules (
 meeting_id VARCHAR(36) NOT NULL, schedule_version BIGINT NOT NULL,
 title VARCHAR(160) NOT NULL, starts_at DATETIME(6) NOT NULL, ends_at DATETIME(6) NOT NULL,
 host_user_id VARCHAR(36) NOT NULL, reason VARCHAR(500) NULL, actor_id VARCHAR(36) NOT NULL,
 created_at DATETIME(6) NOT NULL, PRIMARY KEY(meeting_id,schedule_version),
 FOREIGN KEY(meeting_id) REFERENCES workspace_meetings(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE workspace_meeting_participants (
 meeting_id VARCHAR(36) NOT NULL, schedule_version BIGINT NOT NULL, user_id VARCHAR(36) NOT NULL,
 role VARCHAR(16) NOT NULL, response VARCHAR(16) NULL, suggested_starts_at DATETIME(6) NULL,
 note VARCHAR(500) NULL, responded_at DATETIME(6) NULL,
 PRIMARY KEY(meeting_id,schedule_version,user_id),
 CHECK(role IN ('HOST','ATTENDEE')), CHECK(response IN ('ACCEPT','DECLINE','PROPOSE_TIME')),
 FOREIGN KEY(meeting_id,schedule_version) REFERENCES workspace_meeting_schedules(meeting_id,schedule_version),
 FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Durable metadata only, to be consumed by later notification/reminder delivery work.
CREATE TABLE workspace_meeting_events (
 id VARCHAR(36) PRIMARY KEY, meeting_id VARCHAR(36) NOT NULL, event_type VARCHAR(40) NOT NULL,
 meeting_version BIGINT NOT NULL, schedule_version BIGINT NOT NULL, actor_id VARCHAR(36) NULL,
 reason_code VARCHAR(64) NULL, decision_ref VARCHAR(120) NULL,
 created_at DATETIME(6) NOT NULL, UNIQUE(meeting_id,meeting_version),
 FOREIGN KEY(meeting_id) REFERENCES workspace_meetings(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE workspace_meeting_responses (
 meeting_id VARCHAR(36) NOT NULL, meeting_version BIGINT NOT NULL, schedule_version BIGINT NOT NULL,
 user_id VARCHAR(36) NOT NULL, response VARCHAR(16) NOT NULL,
 suggested_starts_at DATETIME(6) NULL, note VARCHAR(500) NULL, responded_at DATETIME(6) NOT NULL,
 PRIMARY KEY(meeting_id,meeting_version),
 FOREIGN KEY(meeting_id,schedule_version) REFERENCES workspace_meeting_schedules(meeting_id,schedule_version),
 FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
