import { api, apiBlob } from '../../../api';

export type SignatureCheck = {
  verificationId: string; submissionNo: number; mode: 'MOCK' | 'LIVE' | 'OFF';
  status: 'NOT_PROVIDED' | 'VALID' | 'INVALID' | 'DISABLED'; attestationCode: string | null;
  fileId: string | null; fileName: string | null; signerName: string | null; certificateTaxCode: string | null;
  issuerName: string | null; serialNumber: string | null; certificateValidFrom: string | null; certificateValidUntil: string | null;
  signedAt: string | null; submittedAt: string | null; revocationChecked: boolean; checks: SignatureCheckItem[];
  reasons: string[]; checkedAt: string;
};
/** state UNKNOWN: the issuer could not be asked (for example its revocation service did not answer). */
export type SignatureCheckItem = { key: string; state?: 'PASS' | 'FAIL' | 'UNKNOWN'; passed: boolean; label: string };

export const fetchSignatureCheck = (org: string, verificationId: string, side: 'enterprise' | 'school', signal: AbortSignal) =>
  api<SignatureCheck>(`/${side}/verifications/${encodeURIComponent(verificationId)}/signature-check`, { signal, headers: { 'X-Organization-Id': org } });
/** Organization registration (gate before any school): the applicant reads its own check, admins read the reviewer view. */
export const fetchRegistrationSignatureCheck = (applicationId: string, admin: boolean, signal: AbortSignal) =>
  api<SignatureCheck>(`${admin ? '/admin' : ''}/organization-applications/${encodeURIComponent(applicationId)}/signature-check`, { signal });

export const downloadAttestation = (org: string, verificationId: string, demoSigned: boolean, code: string | null, signal: AbortSignal) =>
  savePdf(`/enterprise/verifications/${encodeURIComponent(verificationId)}/attestation${demoSigned ? '/demo-signed' : ''}`,
    { 'X-Organization-Id': org }, code, demoSigned, signal);

export const downloadRegistrationAttestation = (applicationId: string, demoSigned: boolean, code: string | null, signal: AbortSignal) =>
  savePdf(`/organization-applications/${encodeURIComponent(applicationId)}/attestation${demoSigned ? '/demo-signed' : ''}`, {}, code, demoSigned, signal);

async function savePdf(path: string, headers: Record<string, string>, code: string | null, demoSigned: boolean, signal: AbortSignal) {
  const blob = await apiBlob(path, { signal, headers });
  if (signal.aborted) return;
  const url = URL.createObjectURL(blob), anchor = document.createElement('a');
  try {
    anchor.href = url; anchor.download = `phieu-xac-nhan-${code || 'utbridora'}${demoSigned ? '-DA-KY-THU-DEMO' : ''}.pdf`;
    document.body.append(anchor); anchor.click();
  } finally { anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

export const signatureTime = (value: string | null) => value ? new Date(value).toLocaleString('vi-VN') : '—';
