import { useEffect, useState } from 'react';
import { invitationStateLabel } from '../internship/displayLabels';
import { CommandFeedback, useWorkflowCommand } from '../internship/useWorkflowCommand';
import { Icon } from '../workspace-ui';

export type MentorInvitationScope = {
  contextId: string; enterpriseOrgId: string; termId: string; groupId: string;
};

type Invitation = Omit<MentorInvitationScope, 'contextId' | 'groupId'> & {
  invitationId: string; state: string; groupIds: string[];
};

export function ChatMentorInvitation({ scope, groupTitle, initialEmail, close, share, onLockChange }: {
  scope?: MentorInvitationScope; groupTitle: string; initialEmail: string;
  close: () => void; share: (text: string) => void; onLockChange: (locked: boolean) => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [decisionRef, setDecisionRef] = useState('');
  const [invitation, setInvitation] = useState<Invitation>();
  const [denied, setDenied] = useState(false);
  const command = useWorkflowCommand(scope?.contextId, () => {
    setDenied(true);
    setEmail('');
    setDecisionRef('');
  });
  const locked = !denied && (command.busy || command.pending);
  useEffect(() => {
    onLockChange(locked);
    return () => onLockChange(false);
  }, [locked, onLockChange]);
  const awaitingMentor = invitation?.state === 'NEW_IDENTITY_PENDING' || invitation?.state === 'ACCOUNT_PENDING'
    || invitation?.state === 'MEMBERSHIP_PENDING';

  return <section className="chat-bot-panel chat-bot-panel--progress chat-bot-panel--mentor" aria-label="Luồng hoạt động của Mentor">
    <header className="chat-bot-panel-head">
      <strong><Icon name="users" size={18} /> {scope ? 'Mời Mentor hướng dẫn' : 'Luồng hoạt động của Mentor'}</strong>
      <button type="button" className="chat-bot-progress-close" aria-label="Đóng" onClick={close} disabled={locked}><Icon name="close" size={18} /></button>
    </header>
    <div className="chat-bot-progress-body">
      {scope && !denied && !invitation && <form className="chat-bot-mentor-form" onSubmit={event => {
        event.preventDefault();
        const address = email.trim();
        const reference = decisionRef.trim();
        if (locked || !address || !reference) return;
        command.run<Invitation>('/t3/mentor-invitations', {
          email: address, enterpriseOrgId: scope.enterpriseOrgId, termId: scope.termId,
          groupIds: [scope.groupId], decisionRef: reference,
        }, result => {
          if (!result?.invitationId || result.enterpriseOrgId !== scope.enterpriseOrgId || result.termId !== scope.termId
            || result.groupIds?.length !== 1 || result.groupIds[0] !== scope.groupId) {
            command.setMessage('Chưa xác nhận được lời mời cho nhóm này. Hãy kiểm tra danh sách lời mời đã gửi.');
            return;
          }
          setInvitation(result);
          setEmail('');
          setDecisionRef('');
        });
      }}>
        <p className="chat-bot-mentor-group">Nhóm hướng dẫn <strong>{groupTitle}</strong></p>
        <fieldset disabled={locked}>
          <label>Email Mentor<input type="email" required maxLength={254} autoComplete="off" placeholder="mentor@congty.vn" value={email} onChange={event => setEmail(event.target.value)} /></label>
          <label>Căn cứ phân công<input required maxLength={120} placeholder="VD: Quyết định phân công hướng dẫn" value={decisionRef} onChange={event => setDecisionRef(event.target.value)} /></label>
        </fieldset>
        <button disabled={locked || !email.trim() || !decisionRef.trim()}>Gửi lời mời kích hoạt Mentor</button>
        <CommandFeedback command={command} />
      </form>}
      {denied && <p role="alert">Quyền mời Mentor đã thay đổi. Vui lòng kiểm tra lại phân công hiện tại.</p>}
      {invitation && <div className="chat-bot-mentor-result" role="status">
        <strong>{invitation.state === 'REVIEW_REQUIRED' ? 'Lời mời cần rà soát' : 'Đã ghi nhận lời mời'}</strong>
        <span>{groupTitle} · {invitationStateLabel(invitation.state)}</span>
        <a href="/enterprise/mentor-invitations">Xem lời mời Mentor đã gửi</a>
        {awaitingMentor && <button type="button" className="secondary" onClick={() => share(
          'Nhóm đã gửi lời mời người hướng dẫn. Khi Mentor hoàn tất các bước nhận nhóm, nhóm có thể trao đổi và theo dõi công việc cùng Mentor tại đây.',
        )}>Đưa thông báo vào ô chat</button>}
      </div>}
      <ol className="chat-bot-mentor-steps" aria-label="Bốn bước dành cho Mentor">
        <li>Mở email kích hoạt và thiết lập tài khoản nếu chưa có.</li>
        <li>Vào <strong>Lời mời hướng dẫn</strong> và bấm <strong>Chấp thuận</strong> nếu lời mời còn chờ nhận nhóm.</li>
        <li>Mở <strong>Nhóm được giao</strong> để dùng Bảng công việc, AI chia việc và @chatbot.</li>
        <li>Nhận xét bài nộp, báo cáo tuần và chấm <strong>Đánh giá thực tập</strong>.</li>
      </ol>
    </div>
  </section>;
}
