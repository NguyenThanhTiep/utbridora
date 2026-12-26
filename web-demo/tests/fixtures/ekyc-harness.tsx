// Browser-only fixture, excluded from the production entry point.
import { createRoot } from 'react-dom/client';
import { EkycPanel } from '../../src/modules/cooperation/workflow/ekyc/EkycPanel';
import { EkycSection } from '../../src/modules/cooperation/workflow/ekyc/EkycSection';
import { faceEngine, type EkycEngine, type FaceFrame } from '../../src/modules/cooperation/workflow/ekyc/faceEngine';
import type { VerificationRecord } from '../../src/modules/cooperation/workflow/types';
import '../../src/style.css';
import '../../src/modules/cooperation/styles.css';
import '../../src/modules/cooperation/portal/redesign-content.css';

const params = new URLSearchParams(location.search);
const side = params.get('side') || 'enterprise';
const record = { verificationId: '0ea719b5-09c4-4d08-8db0-7953c7e464be', state: 'DRAFT', version: 3, submissionNo: 1,
  data: { registrationCode: '0300000025', contactName: 'Nguyễn Văn An' }, missingFields: [], decisionRef: null } as unknown as VerificationRecord;
// A scripted face instead of the camera and the models, about 15 frames a second: straight with open eyes (the flow
// learns this person's open eyes and straight-ahead tilt from them), eyes shut for three frames, open again; then each
// motion held for 20 frames (past the 0.8 s hold) with 8 straight frames between. The last frame repeats.
// ?eyes=contrast: the eyelid landmarks barely move (96% of open) and only the eye contrast shows the closed lids.
const contrastOnly = params.get('eyes') === 'contrast';
const open: FaceFrame = { eyes: 0.24, turn: 0, tilt: 0.57, ...(contrastOnly ? { eyeContrast: 0.5 } : {}) };
const shut: FaceFrame = contrastOnly ? { ...open, eyes: 0.23, eyeContrast: 0.25 } : { ...open, eyes: 0.12 };
const times = (frame: FaceFrame, count: number): FaceFrame[] => Array.from({ length: count }, () => frame);
const blinked = [...times(open, 6), ...times(shut, 3), ...times(open, 2)];
const held = (frame: FaceFrame) => [...times(frame, 20), ...times(open, 8)];
const scripts: Record<string, FaceFrame[]> = {
  // ?moves=right-first: after the blink the person turns right and stays there, before ever turning left.
  'right-first': [...blinked, { ...open, turn: -0.4 }],
  // ?moves=quick-left: a quick left jerk of two frames, then straight again.
  'quick-left': [...blinked, ...times({ ...open, turn: 0.4 }, 2), open],
};
const script = scripts[params.get('moves') ?? ''] ?? [...blinked, ...held({ ...open, turn: 0.4 }), ...held({ ...open, turn: -0.4 }),
  ...held({ ...open, tilt: 0.4 }), { ...open, tilt: 0.75 }];
let at = 0, faces = 0;
const engine: EkycEngine = {
  load: async () => { document.body.dataset.modelsLoaded = 'true'; },
  camera: async () => {
    if (params.get('camera') === 'denied') throw new DOMException('Permission denied', 'NotAllowedError');
    at = 0; faces = 0;
    return () => { document.body.dataset.cameraStopped = 'true'; };
  },
  cardCamera: async () => {
    if (params.get('camera') === 'denied') throw new DOMException('Permission denied', 'NotAllowedError');
    return () => { document.body.dataset.cardCameraStopped = 'true'; };
  },
  // A light 64×40 "photo" in place of the camera picture.
  snapshot: async () => {
    const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 40;
    const ctx = canvas.getContext('2d')!; ctx.fillStyle = '#e9f2f7'; ctx.fillRect(0, 0, 64, 40);
    return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  },
  frame: async () => script[Math.min(at++, script.length - 1)],
  // ?face=swap: someone else is in front of the camera from the second straight-on look.
  liveFace: async () => new Float32Array(128).fill(params.get('face') === 'swap' && faces++ > 0 ? 0.9 : 0.1),
  cardFace: async () => params.get('face') === 'none' ? null : new Float32Array(128).fill(0.12),
  distance: faceEngine.distance,
};

createRoot(document.getElementById('root')!).render(<main className="workspace-t5 workspace-role-portal">
  <div className={'portal-workspace ' + (side === 'school' ? 'is-school' : 'is-enterprise')}><section className="portal-page-stage">
    {/* ?engine=real runs the real face models (in their worker) instead of the script, to measure how smooth the page stays. */}
    {side === 'school' ? <EkycPanel org="org-school" record={record} />
      : <EkycSection org="org-enterprise" record={record} engine={params.get('engine') === 'real' ? faceEngine : engine} />}
  </section></div>
</main>);
