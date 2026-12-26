import { Fragment, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../../api';
import { Icon } from '../../../../components';
import { workflowError } from '../../proposals/api';
import type { VerificationRecord } from '../types';
import { checkCard, fetchEkyc, submitEkyc, type CardCheck, type CardFields, type EkycResult } from './ekycApi';
import { EkycResultView } from './EkycPanel';
import { faceEngine, type EkycEngine } from './faceEngine';
import '../tax-verification.css';
import './ekyc.css';

type Side = 'front' | 'back';
type Card = { blob: Blob; url: string };
type Moves = { face: boolean; blink: boolean; left: boolean; right: boolean; up: boolean; down: boolean };
const NONE: Moves = { face: false, blink: false, left: false, right: false, up: false, down: false };
const steps: [keyof Moves, string][] = [['face', 'Nhìn thẳng vào khung'], ['blink', 'Nhắm mắt khoảng 1 giây rồi mở ra'], ['left', 'Quay đầu sang trái'],
  ['right', 'Quay đầu sang phải'], ['up', 'Ngước mặt lên'], ['down', 'Cúi mặt xuống']];
const asks: Record<keyof Moves, string> = { face: 'Nhìn thẳng vào camera, giữ mặt trong khung.', blink: 'Nhắm mắt khoảng 1 giây rồi mở ra.',
  left: 'Quay đầu sang trái.', right: 'Quay đầu sang phải.', up: 'Ngước mặt lên.', down: 'Cúi mặt xuống.' };
const sides: { side: Side; title: string; note: string; alt: string; aim: string }[] = [
  { side: 'front', title: 'Mặt trước CCCD', note: 'mặt có ảnh chân dung và mã QR', alt: 'Ảnh mặt trước CCCD đã chọn',
    aim: 'Đặt mặt trước CCCD vừa khung, giữ yên cho rõ mã QR rồi bấm Chụp.' },
  { side: 'back', title: 'Mặt sau CCCD', note: 'mặt còn lại của thẻ', alt: 'Ảnh mặt sau CCCD đã chọn',
    aim: 'Lật thẻ sang mặt sau, đặt vừa khung, giữ yên rồi bấm Chụp.' },
];
const more: Partial<Record<keyof Moves, string>> = { left: 'Quay thêm sang trái một chút.', right: 'Quay thêm sang phải một chút.',
  up: 'Ngước thêm một chút.', down: 'Cúi thêm một chút.' };
const BACK_STRAIGHT = 'Tốt. Giờ nhìn thẳng lại vào camera.';
// Eyes are judged by two signals against this person's own open eyes: the eyelid landmarks (eye aspect ratio) and the
// eye regions' contrast, which drops under a closed lid even when the landmarks barely move. The lower of the two counts:
// closed at 80% of open in two frames in a row (or 70% in one), open again above 90%, so narrow eyes blink as surely as
// wide ones. The open-eye levels are learnt only from frames with the eyes open, so holding them shut for a second does
// not drag them down; the blink step reads frames about 30 times a second to catch a quick blink. A nose more than 0.18
// eye-widths off the eyes' midpoint (about 22 degrees) is a turned head, under 0.12 is looking straight; a nose tip 15%
// higher or lower between eyes and mouth than when looking straight is a nod up or down. The head pose is smoothed and
// each motion counts only once held for 0.8 seconds, after the face came back to straight, so a quick jerk passes
// nothing. Each time the face is straight again it is taken again and must stay within the face match distance the
// backend uses (0.5) of the first one, so one person does the whole check. A face narrower than 18% of the picture is too far.
const CLOSED_RATIO = 0.8, SHUT_RATIO = 0.7, OPEN_RATIO = 0.9, FRONTAL = 0.12, TURNED = 0.18, NOD = 0.15, NEAR = 0.18, SMOOTH = 0.35;
const SAME_PERSON = 0.5, HOLD_MS = 800, FRAME_MS = 66, BLINK_FRAME_MS = 33, TIME_LIMIT_MS = 90_000, MAX_SIDE = 2400;
// The closing flash, as banking apps do: the seven rainbow colours round the oval twice, 0.2 s each. The light rises and
// falls about twice per run of seven, so it stays under the three flashes a second that WCAG allows; it is skipped for
// people who asked their system for reduced motion.
const RAINBOW = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#6366f1', '#a855f7'], FLASH_MS = 200, FLASH_ROUNDS = 2;
const percent = (value: number) => Math.round(value * 100) + '%';
// ?ekycdebug in the address when the app loads (kept for the tab, as navigation drops it) shows the measured values
// under the camera, to tune the thresholds on a real face.
const debugMode = (() => {
  try { if (location.search.includes('ekycdebug')) sessionStorage.setItem('ekycdebug', '1'); return sessionStorage.getItem('ekycdebug') === '1'; }
  catch { return false; }
})();
const messages: Record<string, string> = {
  EKYC_CONSENT_REQUIRED: 'Cần đồng ý cho xử lý ảnh trước khi gửi.',
  EKYC_CARD_IMAGE_INVALID: 'Ảnh CCCD phải là JPEG hoặc PNG, tối đa 4 MB mỗi mặt.',
  FILE_TOO_LARGE: 'Ảnh CCCD quá lớn. Chụp lại với độ phân giải thấp hơn.',
};

/** Large phone photos are reduced before upload; the QR stays readable at this size. */
async function shrink(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('encode')), 'image/jpeg', 0.92));
  } finally { bitmap.close(); }
}
async function picture(url: string) { const image = new Image(); image.src = url; await image.decode(); return image; }

/**
 * The quick QR check of one card photo once consent is given: null while it runs or has nothing to check, value null
 * when the check itself failed (the backend reads the photo again on sending anyway).
 */
function useCardQr(org: string, verificationId: string, photo: Blob | undefined, enabled: boolean) {
  const [check, setCheck] = useState<{ photo: Blob; value: CardCheck | null } | null>(null);
  useEffect(() => {
    if (!photo || !enabled) return;
    const controller = new AbortController();
    checkCard(org, verificationId, photo, controller.signal)
      .then(value => { if (!controller.signal.aborted) setCheck({ photo, value }); })
      .catch(() => { if (!controller.signal.aborted) setCheck({ photo, value: null }); });
    return () => controller.abort();
  }, [org, verificationId, photo, enabled]);
  return check && check.photo === photo ? check : null;
}
const day = (iso: string) => iso.split('-').reverse().join('/');
/** The QR fields as label and value, in the order printed on the card; fields the QR leaves out are skipped. */
const cardRows = (card: CardFields): [string, string][] => ([['Số CCCD', card.number], ['Số CMND cũ', card.oldNumber], ['Họ tên', card.fullName],
  ['Ngày sinh', day(card.birthDate)], ['Giới tính', card.gender], ['Nơi thường trú', card.address], ['Ngày cấp', card.issuedOn && day(card.issuedOn)]] as
  [string, string | null][]).filter((row): row is [string, string] => !!row[1]);
const percentile = (values: number[], p: number) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * p))];
const median = (values: number[]) => percentile(values, 0.5);

/** An empty card slot drawn as the side it waits for: the portrait and QR on the front, the chip and lines on the back. */
function CardArt({ side }: { side: Side }) {
  return <svg className="ekyc-slot-art" viewBox="0 0 172 108" aria-hidden="true">
    <rect className="ekyc-art-card" x="2" y="2" width="168" height="104" rx="10" />
    {side === 'front' ? <>
      <rect className="ekyc-art-photo" x="14" y="28" width="38" height="52" rx="4" />
      <rect className="ekyc-art-qr" x="128" y="14" width="30" height="30" rx="3" />
      <path className="ekyc-art-line" d="M64 40h48M64 54h40M64 68h48M64 82h30" />
    </> : <>
      <rect className="ekyc-art-chip" x="14" y="16" width="30" height="22" rx="4" />
      <path className="ekyc-art-line" d="M58 22h96M58 34h70M14 62h140M14 76h112M14 90h128" />
    </>}
  </svg>;
}

/** Enterprise editor: eKYC DEMO of the person who submits the dossier, below the digital-signature attestation. */
export function EkycSection({ org, record, engine = faceEngine }: { org: string; record: VerificationRecord; engine?: EkycEngine }) {
  const [result, setResult] = useState<EkycResult | null>(null);
  const [loading, setLoading] = useState(true), [open, setOpen] = useState(false), [consent, setConsent] = useState(false);
  const [cards, setCards] = useState<Record<Side, Card | null>>({ front: null, back: null });
  const [shooting, setShooting] = useState<Side | null>(null);
  const [phase, setPhase] = useState<'idle' | 'loading' | 'camera' | 'flash' | 'done' | 'timeout'>('idle');
  const [flash, setFlash] = useState<number | null>(null);
  const [moves, setMoves] = useState<Moves>(NONE);
  const [hold, setHold] = useState(0), [faceSeen, setFaceSeen] = useState(false);
  const [hint, setHint] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [debugLine, setDebugLine] = useState('');
  const frontQr = useCardQr(org, record.verificationId, cards.front?.blob, consent);
  // Some cards carry the QR on the back: the back photo is read too once the front shows none.
  const backQr = useCardQr(org, record.verificationId, cards.back?.blob, consent && frontQr?.value?.readable === false);
  const video = useRef<HTMLVideoElement>(null);
  const cardVideo = useRef<HTMLVideoElement>(null);
  const fileInputs = useRef<Record<Side, HTMLInputElement | null>>({ front: null, back: null });
  const cardsNow = useRef(cards);
  cardsNow.current = cards;
  // The live face taken each time the person looks straight: the first one, then once after each motion.
  const lives = useRef<Float32Array[]>([]);
  const stopCamera = useRef<(() => void) | null>(null);
  const stopCardCamera = useRef<(() => void) | null>(null);
  const run = useRef(0);
  const life = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController(); life.current = controller;
    setLoading(true); setError('');
    fetchEkyc(org, record.verificationId, 'enterprise', controller.signal)
      .then(value => { if (!controller.signal.aborted) { setResult(value); setOpen(value.status === 'NOT_PROVIDED'); } })
      .catch(reason => { if (!controller.signal.aborted) { setResult(null); setOpen(true); setError(workflowError(reason)); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => {
      controller.abort(); run.current++; stopCamera.current?.(); stopCamera.current = null; stopCardCamera.current?.(); stopCardCamera.current = null;
    };
  }, [org, record.verificationId]);
  useEffect(() => () => { for (const card of Object.values(cardsNow.current)) if (card) URL.revokeObjectURL(card.url); }, []);
  // Ticking consent means the camera check is coming: load and warm up the face models in the background then (in a
  // worker, so the page stays usable), so pressing Bật camera does not wait.
  useEffect(() => {
    if (!consent) return;
    const timer = window.setTimeout(() => void engine.load().catch(() => undefined), 300);
    return () => window.clearTimeout(timer);
  }, [consent, engine]);

  function setCard(side: Side, card: Card | null) {
    setCards(old => { const previous = old[side]; if (previous && previous !== card) URL.revokeObjectURL(previous.url); return { ...old, [side]: card }; });
  }
  function removeCard(side: Side) {
    setCard(side, null);
    const input = fileInputs.current[side];
    if (input) input.value = '';
  }
  async function acceptCard(side: Side, source: Blob) {
    try { const blob = await shrink(source); setCard(side, { blob, url: URL.createObjectURL(blob) }); const input = fileInputs.current[side]; if (input) input.value = ''; }
    catch { removeCard(side); setError('Không mở được ảnh này. Chọn ảnh khác.'); }
  }
  async function chooseCard(side: Side, file: File | undefined) {
    setError('');
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) { removeCard(side); setError('Chọn ảnh JPEG hoặc PNG của CCCD.'); return; }
    await acceptCard(side, file);
  }
  function closeCardCamera() {
    stopCardCamera.current?.(); stopCardCamera.current = null; setShooting(null);
  }
  /** Only one camera runs at a time: photographing the card stops the face check, and the reverse. */
  async function openCardCamera(side: Side) {
    const element = cardVideo.current; if (!element) return;
    setError('');
    if (phase === 'camera' || phase === 'loading' || phase === 'flash') {
      run.current++; stopCamera.current?.(); stopCamera.current = null; setPhase('idle'); setHint(''); setFlash(null);
    }
    try { stopCardCamera.current?.(); stopCardCamera.current = await engine.cardCamera(element); setShooting(side); }
    catch { setShooting(null); setError('Trình duyệt chưa cho dùng camera. Cho phép camera, hoặc chọn Tải ảnh lên.'); }
  }
  async function takeCardPhoto() {
    const element = cardVideo.current, side = shooting; if (!element || !side) return;
    const blob = await engine.snapshot(element).catch(() => null);
    if (!blob) { setError('Chưa chụp được. Đợi camera hiện hình rồi bấm Chụp lại.'); return; }
    // After the front the same camera stays on for the back, as banking apps do.
    if (side === 'front' && !cardsNow.current.back) setShooting('back'); else closeCardCamera();
    await acceptCard(side, blob);
  }

  /** Looks straight (and keeps that face), closes and reopens the eyes, then turns left, right, up and down, within 90 seconds. */
  async function startCamera() {
    const element = video.current; if (!element) return;
    const token = ++run.current;
    closeCardCamera();
    setError(''); setMoves(NONE); setHold(0); setFaceSeen(false); lives.current = [];
    setHint('Đang tải bộ nhận diện và bật camera…'); setPhase('loading');
    stopCamera.current?.(); stopCamera.current = null;
    // The models (usually loaded already, see the consent effect) and the camera start together.
    const [loaded, opened] = await Promise.allSettled([engine.load(), engine.camera(element)]);
    if (token !== run.current) { if (opened.status === 'fulfilled') opened.value(); return; }
    if (opened.status === 'rejected') { setPhase('idle'); setError('Trình duyệt chưa cho dùng camera. Cho phép camera rồi bấm Bật camera lại.'); return; }
    stopCamera.current = opened.value;
    if (loaded.status === 'rejected') {
      stopCamera.current(); stopCamera.current = null; setPhase('idle'); setError('Chưa tải được bộ nhận diện khuôn mặt. Thử lại sau ít phút.'); return;
    }
    setPhase('camera');
    const debug = debugMode, started = Date.now(), openEyes: { ear: number; contrast?: number }[] = [], tilts: number[] = [];
    const end = () => { run.current++; stopCamera.current?.(); stopCamera.current = null; setHold(0); setFaceSeen(false); setFlash(null); };
    const finish = (next: 'done' | 'timeout') => { end(); setPhase(next); };
    let state = NONE, closedFrames = 0, closed = false, centred = true, heldSince: number | null = null;
    let turn: number | null = null, tilt: number | null = null;
    while (token === run.current) {
      const began = performance.now();
      const frame = await engine.frame(element).catch(() => null);
      if (token !== run.current) return;
      setFaceSeen(!!frame);
      const next = steps.find(([key]) => !state[key])?.[0];
      let progress = 0;
      if (!frame) { turn = tilt = null; heldSince = null; setHint('Chưa thấy khuôn mặt. Đưa mặt vào giữa khung, đủ sáng.'); }
      else if (frame.box && frame.box.width < (element.videoWidth || 640) * NEAR) { heldSince = null; setHint('Lại gần camera hơn một chút.'); }
      else {
        turn = turn === null ? frame.turn : turn + SMOOTH * (frame.turn - turn);
        tilt = tilt === null ? frame.tilt : tilt + SMOOTH * (frame.tilt - tilt);
        let say = next ? asks[next] : 'Xong các bước trước camera.';
        if (next === 'face') {
          if (Math.abs(turn) < FRONTAL) {
            tilts.push(frame.tilt); openEyes.push({ ear: frame.eyes, contrast: frame.eyeContrast });
            const face = await engine.liveFace(element).catch(() => null);
            if (token !== run.current) return;
            if (face) { lives.current = [face]; state = { ...state, face: true }; }
          }
        } else if (next === 'blink') {
          tilts.push(frame.tilt);
          const ready = openEyes.length >= 3, contrasts = openEyes.flatMap(sample => sample.contrast === undefined ? [] : [sample.contrast]);
          const ear = ready ? frame.eyes / percentile(openEyes.map(sample => sample.ear), 0.7) : 1;
          const contrast = ready && frame.eyeContrast !== undefined && contrasts.length >= 3 ? frame.eyeContrast / percentile(contrasts, 0.7) : 1;
          const openness = Math.min(ear, contrast);
          if (!ready) openEyes.push({ ear: frame.eyes, contrast: frame.eyeContrast });
          else if (openness < CLOSED_RATIO) { if (++closedFrames >= 2 || openness < SHUT_RATIO) closed = true; }
          else {
            closedFrames = 0;
            if (openness > OPEN_RATIO) {
              if (closed) state = { ...state, blink: true };
              else { openEyes.push({ ear: frame.eyes, contrast: frame.eyeContrast }); if (openEyes.length > 30) openEyes.shift(); }
            }
          }
          // The ring follows the lids closing; once shut it waits at 60% for the eyes to open.
          progress = closed ? 0.6 : 0.5 * Math.min(1, Math.max(0, (1 - openness) / (1 - CLOSED_RATIO)));
          if (closed) say = 'Đã thấy mắt nhắm. Giờ mở mắt ra.';
          if (debug) setDebugLine(`Mắt: điểm mốc ${percent(ear)}, tương phản ${percent(contrast)} so với lúc mở (nhắm khi dưới ${percent(CLOSED_RATIO)})`);
        } else if (next) {
          // One motion at a time in the listed order, each starting from looking straight. A nod is read only while
          // facing roughly forward, so a turned head is not mistaken for one.
          const level = median(tilts);
          if (!centred && Math.abs(turn) < FRONTAL && Math.abs(tilt - level) < level * NOD / 2) {
            centred = true;
            // Straight again after a motion: the face is taken again and has to be the one that started.
            const again = await engine.liveFace(element).catch(() => null);
            if (token !== run.current) return;
            if (again && lives.current.length && engine.distance(lives.current[0], again) > SAME_PERSON) {
              end(); setPhase('idle'); setMoves(NONE); setHint(''); lives.current = [];
              setError('Khuôn mặt trước camera đã đổi giữa các bước. Bấm Bật camera và để một người làm từ đầu đến cuối.');
              return;
            }
            if (again) lives.current.push(again);
          }
          if (!centred) say = BACK_STRAIGHT;
          else {
            const forward = Math.abs(turn) < TURNED;
            const amount = next === 'left' ? turn / TURNED : next === 'right' ? -turn / TURNED
              : !forward ? 0 : next === 'up' ? (level - tilt) / (level * NOD) : (tilt - level) / (level * NOD);
            if (debug) setDebugLine(`Quay ${turn.toFixed(2)} (cần ±${TURNED}), ngước/cúi ${percent(tilt / level - 1)} (cần ±${percent(NOD)}), đạt ${percent(amount)}`);
            // Half the ring shows how far the head has got, the other half fills while the pose is held.
            if (amount >= 1) {
              heldSince ??= Date.now();
              const held = (Date.now() - heldSince) / HOLD_MS;
              progress = 0.5 + 0.5 * Math.min(1, held); say = 'Giữ nguyên…';
              if (held >= 1) { state = { ...state, [next]: true }; heldSince = null; centred = false; progress = 0; }
            } else {
              heldSince = null; progress = 0.5 * Math.max(0, amount);
              if (amount >= 0.4) say = more[next] ?? say;
            }
          }
        }
        const after = steps.find(([key]) => !state[key])?.[0];
        if (after !== next) say = !after ? 'Xong các bước trước camera.' : centred ? asks[after] : BACK_STRAIGHT;
        setHint(say);
      }
      setHold(progress); setMoves(state);
      if (steps.every(([key]) => state[key])) {
        if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
          setPhase('flash'); setHold(1); setHint('Giữ nguyên, nhìn thẳng vào camera…');
          for (let shown = 0; shown < RAINBOW.length * FLASH_ROUNDS; shown++) {
            setFlash(shown % RAINBOW.length);
            await new Promise(resolve => setTimeout(resolve, FLASH_MS));
            if (token !== run.current) return;
          }
        }
        finish('done'); return;
      }
      if (Date.now() - started > TIME_LIMIT_MS) { finish('timeout'); return; }
      const pace = steps.find(([key]) => !state[key])?.[0] === 'blink' ? BLINK_FRAME_MS : FRAME_MS;
      await new Promise(resolve => setTimeout(resolve, Math.max(0, pace - (performance.now() - began))));
    }
  }

  async function submit() {
    const signal = life.current?.signal, front = cards.front, back = cards.back;
    if (!signal || !front || !back || !consent || busy) return;
    setBusy(true); setError('');
    try {
      let cardFace: Float32Array | null = null;
      try { await engine.load(); cardFace = await engine.cardFace(await picture(front.url)); } catch { cardFace = null; }
      // The middle of the distances between the card portrait and each straight-on live face.
      const portrait = cardFace, distances = portrait ? lives.current.map(face => engine.distance(portrait, face)) : [];
      const value = await submitEkyc(org, record.verificationId, front.blob, back.blob, { blinked: moves.blink, turned: moves.left && moves.right,
        nodded: moves.up && moves.down, cardFaceFound: !!cardFace, faceDistance: distances.length ? median(distances) : null }, signal);
      if (signal.aborted) return;
      setResult(value); setOpen(false); removeCard('front'); removeCard('back'); setConsent(false); setMoves(NONE); setPhase('idle'); setHint(''); lives.current = [];
    } catch (reason) {
      if (!signal.aborted) setError(reason instanceof ApiError && reason.errorCode && messages[reason.errorCode] ? messages[reason.errorCode] : workflowError(reason));
    } finally { if (!signal.aborted) setBusy(false); }
  }

  if (result?.status === 'DISABLED') return null;
  const checked = phase === 'done' || phase === 'timeout', ready = consent && !!cards.front && !!cards.back && checked && !busy;
  const aim = sides.find(item => item.side === shooting)?.aim ?? '';
  const current = phase === 'camera' ? steps.find(([key]) => !moves[key])?.[0] : undefined;
  const cameraOn = phase === 'camera' || phase === 'loading' || phase === 'flash', done = steps.filter(([key]) => moves[key]).length;
  const sidesDone = (cards.front ? 1 : 0) + (cards.back ? 1 : 0);
  const instruction = cameraOn ? hint : phase === 'done' ? `Xong cả ${steps.length} bước` : phase === 'timeout' ? 'Hết giờ' : 'Bấm Bật camera để bắt đầu';
  const conditions = [{ ok: consent, label: 'Đã đồng ý xử lý ảnh' }, { ok: sidesDone === 2, label: 'Đủ hai mặt CCCD' }, { ok: checked, label: 'Xong bước camera' }];
  const found = !cards.front || !consent ? null : frontQr?.value?.readable ? { side: 'mặt trước', value: frontQr.value }
    : backQr?.value?.readable ? { side: 'mặt sau', value: backQr.value } : null;
  const qr = qrStatus();
  /** What the quick QR check says about the photos chosen so far, read before the camera step. */
  function qrStatus(): { tone: 'pass' | 'fail' | 'warn' | 'info'; text: string } | null {
    if (!cards.front) return null;
    if (!consent) return { tone: 'info', text: 'Tích ô đồng ý ở trên để hệ thống đọc thử mã QR trên ảnh.' };
    if (!frontQr) return { tone: 'info', text: 'Đang đọc mã QR trên ảnh mặt trước…' };
    const unchecked = { tone: 'info' as const, text: 'Chưa kiểm được mã QR lúc này; hệ thống sẽ đọc lại khi gửi.' };
    if (found) {
      const card = 'thẻ •••• ' + found.value.cardLast4;
      if (!found.value.numberConsistent) return { tone: 'warn', text: `Đọc được mã QR ở ${found.side} (${card}), nhưng số CCCD không khớp năm sinh, giới tính trong mã.` };
      if (!found.value.nameMatches) return { tone: 'warn', text: `Đọc được mã QR ở ${found.side} (${card}), nhưng họ tên trên thẻ khác người liên hệ của hồ sơ. Kiểm lại thẻ hoặc người liên hệ.` };
      return { tone: 'pass', text: `Đọc được mã QR ở ${found.side}: ${card}, đúng người liên hệ của hồ sơ.` };
    }
    if (!frontQr.value) return unchecked;
    if (!cards.back) return { tone: 'fail', text: 'Chưa đọc được mã QR trên mặt trước. Chụp lại rõ nét, đủ sáng, thẻ chiếm gần hết khung hình. Nếu mã QR của thẻ nằm ở mặt sau thì chụp tiếp mặt sau.' };
    if (!backQr) return { tone: 'info', text: 'Đang đọc mã QR trên ảnh mặt sau…' };
    if (!backQr.value) return unchecked;
    return { tone: 'fail', text: 'Chưa đọc được mã QR trên cả hai mặt. Chụp lại mặt có mã QR thật rõ, đủ sáng, thẻ chiếm gần hết khung hình.' };
  }
  return <section className="tax-assessment ekyc" aria-label="Xác minh người nộp hồ sơ (eKYC)">
    <div className="tax-assessment-heading"><div>
      <h4>Xác minh người nộp hồ sơ (eKYC)<span className="ekyc-badge">Chế độ DEMO</span></h4>
      <p className="tax-section-hint">Chứng minh người bấm nộp hồ sơ đúng là người liên hệ đã khai. Ảnh chỉ dùng để kiểm và không được lưu lại.</p>
    </div></div>
    {loading ? <p role="status">Đang tải kết quả eKYC…</p>
      : result && result.status !== 'NOT_PROVIDED' && <EkycResultView result={result} audience="enterprise" />}
    {!loading && !open && <div className="button-row">
      <button type="button" className="secondary" onClick={() => setOpen(true)}><Icon name="refresh" size={16} />Làm lại eKYC</button></div>}
    {open && <div className="ekyc-form">
      <label className="ekyc-consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
        <span>Tôi đồng ý cho hệ thống đọc ảnh CCCD và khuôn mặt của tôi để xác minh. Ảnh không được lưu lại.</span></label>
      <div className="ekyc-step">
        <div className="ekyc-step-head">
          <span className="ekyc-step-no" aria-hidden="true">1</span>
          <div><h5 className="ekyc-step-title">Ảnh hai mặt CCCD gắn chip</h5>
            <p className="ekyc-step-note">Chụp mặt trước trước, xong sẽ đến mặt sau. Ảnh rõ nét, đủ sáng, thẻ chiếm gần hết khung hình.</p></div>
          <span className={'ekyc-step-count' + (sidesDone === 2 ? ' is-pass' : '')}>{sidesDone}/2 mặt</span>
        </div>
        <div className="ekyc-sides">
          {/* The back side opens once there is a front (or a back already chosen, so removing the front never locks it). */}
          {sides.map(({ side, title, note, alt }) => {
            const locked = side === 'back' && !cards.front && !cards.back;
            return <div key={side} className={'ekyc-side' + (cards[side] ? ' is-filled' : '') + (locked ? ' is-locked' : '')} role="group" aria-label={title}>
              <p className="ekyc-side-title"><b>{title}</b><span>{note}</span></p>
              <div className="ekyc-slot">
                {cards[side] ? <img className="ekyc-card-preview" src={cards[side]?.url} alt={alt} />
                  : <span className="ekyc-slot-empty"><CardArt side={side} />{locked ? 'Chụp xong mặt trước để mở' : 'Chưa có ảnh'}</span>}
              </div>
              <div className="button-row">
                <button type="button" className="secondary" disabled={locked || shooting === side} onClick={() => void openCardCamera(side)}>
                  <Icon name="camera" size={16} />Chụp bằng camera</button>
                <label className="ekyc-upload"><Icon name="file" size={16} /><span>Tải ảnh lên</span>
                  <input ref={element => { fileInputs.current[side] = element; }} className="ekyc-sr-only" type="file" accept="image/jpeg,image/png"
                    disabled={locked} onChange={event => void chooseCard(side, event.target.files?.[0])} /></label>
                {cards[side] && <button type="button" className="secondary" onClick={() => removeCard(side)}><Icon name="trash" size={16} />Gỡ ảnh</button>}
              </div>
            </div>;
          })}
        </div>
        {qr && <p className={'ekyc-qr is-' + qr.tone} role="status">
          <Icon name={qr.tone === 'pass' ? 'check' : qr.tone === 'info' ? 'clock' : 'alert'} size={16} /><span>{qr.text}</span></p>}
        {found?.value.card && <div className="ekyc-qr-card" role="group" aria-label="Thông tin đọc từ mã QR">
          <p className="ekyc-qr-card-title">Thông tin đọc từ mã QR ở {found.side}</p>
          <dl className="ekyc-facts">{cardRows(found.value.card).map(([label, value]) =>
            <Fragment key={label}><dt>{label}</dt><dd>{value}</dd></Fragment>)}</dl>
          <p className="ekyc-qr-card-note">Chỉ hiện để bạn kiểm lại, hệ thống không lưu các thông tin này. Quê quán, ngày hết hạn và nơi cấp
            không có trong mã QR nên không hiện ở đây.</p>
        </div>}
        <div className="ekyc-card-camera" hidden={!shooting}>
          <div className="ekyc-card-frame">
            <video ref={cardVideo} className="ekyc-card-video" muted playsInline aria-label="Hình camera để chụp CCCD" />
            <span className="ekyc-card-guide" aria-hidden="true" />
          </div>
          <p className="ekyc-hint">{aim}</p>
          <div className="button-row">
            <button type="button" onClick={() => void takeCardPhoto()}><Icon name="camera" size={16} />Chụp</button>
            <button type="button" className="secondary" onClick={closeCardCamera}>Hủy</button>
          </div>
        </div>
      </div>
      <div className="ekyc-step">
        <div className="ekyc-step-head">
          <span className="ekyc-step-no" aria-hidden="true">2</span>
          <div><h5 className="ekyc-step-title">Kiểm tra trước camera</h5>
            <p className="ekyc-step-note">Làm chậm từng động tác và giữ nguyên đến khi vòng xanh quanh khung chạy kín.</p></div>
          <span className={'ekyc-step-count' + (done === steps.length ? ' is-pass' : '')}>{done}/{steps.length} bước</span>
        </div>
        <div className="ekyc-camera">
          {/* The browser draws the camera picture itself (smoothest); the oval, the dimming and the progress ring are an SVG on top. */}
          <div className={'ekyc-stage' + (cameraOn ? ' is-live' : '') + (faceSeen ? ' has-face' : '') + (flash !== null ? ' is-flash is-flash-' + flash : '')}
            role="img" aria-label="Hình từ camera với khung đặt khuôn mặt">
            <video ref={video} className="ekyc-stage-video" muted playsInline aria-hidden="true" />
            <svg className="ekyc-stage-mask" viewBox="0 0 400 300" aria-hidden="true">
              <defs><linearGradient id="ekyc-rainbow" x1="0" y1="0" x2="1" y2="1">
                {RAINBOW.map((colour, index) => <stop key={colour} offset={index / (RAINBOW.length - 1)} stopColor={colour} />)}
              </linearGradient></defs>
              <path className="ekyc-stage-dim" fillRule="evenodd" d="M0 0H400V300H0Z M200 24a96 126 0 1 1 0 252a96 126 0 1 1 0-252Z" />
              <path className="ekyc-stage-oval" d="M200 24a96 126 0 1 1 0 252a96 126 0 1 1 0-252" />
              {/* Drawn only with some progress: an empty dash with round caps would still show a dot at the top. */}
              {hold > 0 && <path className="ekyc-stage-ring" d="M200 24a96 126 0 1 1 0 252a96 126 0 1 1 0-252" pathLength={100}
                strokeDasharray={`${Math.round(Math.min(1, hold) * 100)} 100`} />}
            </svg>
            {!cameraOn && <span className="ekyc-stage-idle" aria-hidden="true"><Icon name={phase === 'done' ? 'check' : 'camera'} size={28} /></span>}
          </div>
          {/* Beside the camera: what to do now, the six steps, the button. */}
          <div className="ekyc-camera-panel">
            <p className="ekyc-instruction" aria-live="polite">{instruction}</p>
            <ol className="ekyc-progress" aria-label="Các bước trước camera">{steps.map(([key, label]) =>
              <li key={key} className={moves[key] ? 'is-pass' : key === current ? 'is-current' : ''} aria-current={key === current ? 'step' : undefined}>
                <span className="ekyc-dot" aria-hidden="true">{moves[key] && <Icon name="check" size={13} />}</span><span>{label}</span></li>)}</ol>
            {cameraOn && debugLine && <p className="ekyc-debug">{debugLine}</p>}
            <div className="button-row"><button type="button" className={checked ? 'secondary' : ''} disabled={cameraOn} onClick={() => void startCamera()}>
              <Icon name="camera" size={16} />{checked ? 'Làm lại bước camera' : 'Bật camera'}</button></div>
            {phase === 'done' && <p role="status" className="ekyc-done">Đã xong các bước trước camera.</p>}
            {phase === 'timeout' && <p role="status" className="ekyc-warning">Hết 90 giây mà chưa xong các bước. Bấm Làm lại bước camera, hoặc vẫn gửi để xem kết quả chưa đạt.</p>}
          </div>
        </div>
      </div>
      <div className="ekyc-submit">
        <ul className="ekyc-ready" aria-label="Điều kiện để gửi">{conditions.map(({ ok, label }) =>
          <li key={label} className={ok ? 'is-pass' : ''}><Icon name={ok ? 'check' : 'clock'} size={15} /><span>{label}</span></li>)}</ul>
        <button type="button" disabled={!ready} onClick={() => void submit()}><Icon name="user" size={16} />{busy ? 'Đang kiểm…' : 'Gửi xác minh eKYC'}</button>
      </div>
    </div>}
    {error && <p role="alert" className="tax-validation is-warning">{error}</p>}
    <p className="tax-review-note">eKYC DEMO: mã QR trên CCCD không có chữ ký điện tử và phần so khuôn mặt chạy trên trình duyệt, nên kết quả chỉ để trình diễn.</p>
  </section>;
}
