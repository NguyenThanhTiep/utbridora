ALTER TABLE collaboration_notifications
 ADD notification_type VARCHAR(40) NOT NULL DEFAULT 'GROUP_MESSAGE',
 ADD resource_type VARCHAR(32) NOT NULL DEFAULT 'CONVERSATION',
 ADD resource_id VARCHAR(36) NULL,
 ADD schedule_version BIGINT NULL;
CREATE TABLE workspace_meeting_reminders (
 meeting_id VARCHAR(36) NOT NULL, schedule_version BIGINT NOT NULL, event_id VARCHAR(36) NOT NULL UNIQUE,
 state VARCHAR(16) NOT NULL DEFAULT 'PENDING', due_at DATETIME(6) NOT NULL,
 PRIMARY KEY(meeting_id,schedule_version), FOREIGN KEY(meeting_id) REFERENCES workspace_meetings(id),
 CHECK(state IN ('PENDING','DONE','SUPPRESSED')), INDEX ix_meeting_reminder(state,due_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
