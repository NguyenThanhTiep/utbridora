import { api } from '../../../../api';

/** state UNKNOWN: an earlier step failed (the card QR was unreadable), so this check could not be judged. */
export type EkycCheck = { key: string; state: 'PASS' | 'FAIL' | 'UNKNOWN'; passed: boolean; label: string };
export type EkycResult = {
  verificationId: string; submissionNo: number; mode: 'DEMO'; status: 'NOT_PROVIDED' | 'VERIFIED' | 'FAILED' | 'DISABLED';
  /** birthDate: yyyy-MM-dd. */
  fullName: string | null; cardLast4: string | null; birthDate: string | null; faceSimilarity: number | null;
  checks: EkycCheck[]; reasons: string[]; checkedAt: string | null;
};
/**
 * What the browser measured: turned = both a left and a right head turn, nodded = looked both up and down. The card photos
 * themselves go to the backend, which reads the QR and keeps no image.
 */
export type EkycMeasure = { blinked: boolean; turned: boolean; nodded: boolean; cardFaceFound: boolean; faceDistance: number | null };

/** Every field the card QR carries; dates as yyyy-MM-dd, null where the QR leaves them out. */
export type CardFields = { number: string; oldNumber: string | null; fullName: string; birthDate: string; gender: string; address: string | null;
  issuedOn: string | null };
/** The quick check of one card photo: whether its QR was read and, if so, whose card it is. Nothing is stored. */
export type CardCheck = { readable: boolean; cardLast4: string | null; numberConsistent: boolean; nameMatches: boolean; card: CardFields | null };

/** The backend passes a face when face-api.js distance is at most 0.5, shown as similarity 100 × (1 − distance). */
export const FACE_PASS_SIMILARITY = 50;

export const fetchEkyc = (org: string, verificationId: string, side: 'enterprise' | 'school', signal: AbortSignal) =>
  api<EkycResult>(`/${side}/verifications/${encodeURIComponent(verificationId)}/ekyc`, { signal, headers: { 'X-Organization-Id': org } });

export function checkCard(org: string, verificationId: string, photo: Blob, signal: AbortSignal) {
  const body = new FormData();
  body.append('card', photo, photo.type === 'image/png' ? 'cccd.png' : 'cccd.jpg');
  body.append('consent', 'true');
  return api<CardCheck>(`/enterprise/verifications/${encodeURIComponent(verificationId)}/ekyc/card/check`,
    { method: 'POST', body, signal, headers: { 'X-Organization-Id': org } });
}

export function submitEkyc(org: string, verificationId: string, front: Blob, back: Blob, measure: EkycMeasure, signal: AbortSignal) {
  const body = new FormData();
  body.append('card', front, front.type === 'image/png' ? 'cccd-truoc.png' : 'cccd-truoc.jpg');
  body.append('cardBack', back, back.type === 'image/png' ? 'cccd-sau.png' : 'cccd-sau.jpg');
  body.append('consent', 'true');
  body.append('blinked', String(measure.blinked));
  body.append('turned', String(measure.turned));
  body.append('nodded', String(measure.nodded));
  body.append('cardFaceFound', String(measure.cardFaceFound));
  if (measure.faceDistance !== null) body.append('faceDistance', measure.faceDistance.toFixed(4));
  return api<EkycResult>(`/enterprise/verifications/${encodeURIComponent(verificationId)}/ekyc/check`,
    { method: 'POST', body, signal, headers: { 'X-Organization-Id': org } });
}
