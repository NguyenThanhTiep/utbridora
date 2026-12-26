import { cardDescriptor, liveDescriptor, measureFrame, prepare, type FaceFrame, type FaceReply, type FaceRequest, type Pad } from './faceCore';
export type { FaceFrame } from './faceCore';

/** Everything the eKYC flow needs from face detection, so tests can supply their own. */
export interface EkycEngine {
  /** Loads the face models (about 7 MB, once per page) and warms them up; safe to call early and more than once. */
  load(): Promise<void>;
  /** Starts the front camera in the video element and returns the function that stops it. */
  camera(video: HTMLVideoElement): Promise<() => void>;
  /** Starts the camera for photographing the card (the rear one on a phone) and returns the function that stops it. */
  cardCamera(video: HTMLVideoElement): Promise<() => void>;
  /** The current camera picture as a JPEG, unmirrored so the card QR stays readable; null before the first frame. */
  snapshot(video: HTMLVideoElement): Promise<Blob | null>;
  frame(video: HTMLVideoElement): Promise<FaceFrame | null>;
  /** The 128-value descriptor of the face in the camera, or null without one. */
  liveFace(video: HTMLVideoElement): Promise<Float32Array | null>;
  /** The descriptor of the portrait on the card photo, or null without one. */
  cardFace(image: HTMLImageElement): Promise<Float32Array | null>;
  distance(a: Float32Array, b: Float32Array): number;
}

type FaceApi = typeof import('@vladmandic/face-api');
// The page itself runs detection only where the browser has no worker with OffscreenCanvas; face-api.js and its
// TensorFlow.js runtime are then loaded on first use.
let module: Promise<FaceApi> | null = null, pageReady: Promise<void> | null = null, pagePad: Pad | null = null;
const faceApi = () => module ??= import('@vladmandic/face-api');
const page = {
  load: () => pageReady ??= faceApi().then(prepare).catch(error => { pageReady = null; throw error; }),
  pad: () => pagePad ??= Object.assign(document.createElement('canvas'), { width: 32, height: 20 }).getContext('2d', { willReadFrequently: true }) as unknown as Pad,
};

let worker: Worker | null = null, sequence = 0;
const waiting = new Map<number, { resolve: (value: FaceReply['value']) => void; reject: (error: Error) => void }>();
function stopWorker(error: Error) {
  worker?.terminate(); worker = null;
  for (const request of waiting.values()) request.reject(error);
  waiting.clear();
}
function startWorker() {
  const started = new Worker(new URL('./faceWorker.ts', import.meta.url), { type: 'module' });
  started.onmessage = ({ data }: MessageEvent<FaceReply>) => {
    const request = waiting.get(data.id);
    if (!request) return;
    waiting.delete(data.id);
    if (data.error !== undefined) request.reject(new Error(data.error)); else request.resolve(data.value ?? null);
  };
  started.onerror = event => { event.preventDefault(); stopWorker(new Error('Face worker failed')); };
  return started;
}
/** One request to the face worker; the picture is handed over, not copied. */
function ask(kind: FaceRequest['kind'], picture?: ImageBitmap) {
  const target = worker ??= startWorker(), id = ++sequence;
  return new Promise<FaceReply['value']>((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    target.postMessage({ id, kind, picture } satisfies FaceRequest, picture ? [picture] : []);
  });
}
/**
 * Where detection runs: in the worker, so compiling the WebGL programs and every inference leave the page responsive;
 * in the page where the browser offers no OffscreenCanvas or the worker fails to start.
 */
let where: Promise<'worker' | 'page'> | null = null;
const choose = () => where ??= (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined'
  ? ask('load').then(() => 'worker' as const, () => { stopWorker(new Error('Face worker failed')); return page.load().then(() => 'page' as const); })
  : page.load().then(() => 'page' as const)).catch(error => { where = null; throw error; });

async function start(video: HTMLVideoElement, constraints: MediaTrackConstraints) {
  const stream = await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
  video.srcObject = stream;
  await video.play();
  return () => { stream.getTracks().forEach(track => track.stop()); video.srcObject = null; };
}

export const faceEngine: EkycEngine = {
  load: () => choose().then(() => undefined),
  camera: video => start(video, { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }),
  // A sharp picture keeps the small QR readable: ask for 1080p and take what the camera offers.
  cardCamera: video => start(video, { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }),
  async snapshot(video) {
    if (!video.videoWidth) return null;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  },
  async frame(video) {
    if (await choose() === 'page') return measureFrame(await faceApi(), video, page.pad());
    return await ask('frame', await createImageBitmap(video)) as FaceFrame | null;
  },
  async liveFace(video) {
    if (await choose() === 'page') return liveDescriptor(await faceApi(), video);
    return await ask('live', await createImageBitmap(video)) as Float32Array | null;
  },
  async cardFace(image) {
    if (await choose() === 'page') return cardDescriptor(await faceApi(), image);
    return await ask('card', await createImageBitmap(image)) as Float32Array | null;
  },
  distance(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
    return Math.sqrt(sum);
  },
};
