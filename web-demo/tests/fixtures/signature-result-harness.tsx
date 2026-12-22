// Browser-only fixture, excluded from the production entry point.
import { createRoot } from 'react-dom/client';
import { SignatureAttestationSection } from '../../src/modules/cooperation/workflow/SignatureAttestationSection';
import { SignaturePanel } from '../../src/modules/cooperation/workflow/SignaturePanel';
import type { VerificationRecord } from '../../src/modules/cooperation/workflow/types';
import { RegistrationSignaturePanel, RegistrationSignatureSection } from '../../src/modules/onboarding/RegistrationSignature';
import '../../src/style.css';
import '../../src/modules/cooperation/styles.css';
import '../../src/modules/cooperation/portal/redesign-content.css';

const side = new URLSearchParams(location.search).get('side') || 'school';
const record = { verificationId: '0ea719b5-09c4-4d08-8db0-7953c7e464be', state: 'SUBMITTED', version: 3, submissionNo: 1,
  data: { registrationCode: '0300000025' }, missingFields: [], decisionRef: null } as unknown as VerificationRecord;

createRoot(document.getElementById('root')!).render(<main className="workspace-t5 workspace-role-portal">
  <div className={'portal-workspace ' + (side === 'school' ? 'is-school' : 'is-enterprise')}><section className="portal-page-stage">
    {side === 'enterprise' ? <SignatureAttestationSection org="org-enterprise" record={record} />
      : side === 'admin' ? <RegistrationSignaturePanel applicationId="6f5865fd-0000-4000-8000-000000000002" version={2} taxCode="0300000025" />
      : side === 'registration' ? <RegistrationSignatureSection applicationId="6f5865fd-0000-4000-8000-000000000002" version={2} taxCode="0300000025" />
      : <SignaturePanel org="org-school" record={record} />}
  </section></div>
</main>);
