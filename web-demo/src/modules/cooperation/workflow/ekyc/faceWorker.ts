// Face detection off the page's main thread: compiling the WebGL programs (seconds, on first use) and every inference
// run here, so the page never freezes while the camera check runs. Pictures arrive as ImageBitmaps.
import * as faceapi from '@vladmandic/face-api';
import { cardDescriptor, liveDescriptor, measureFrame, prepare, type FaceReply, type FaceRequest, type Pad } from './faceCore';

// face-api looks for a browser window and finds none in a worker: it gets OffscreenCanvas instead. Images, videos and
// files never reach it here, only tensors.
const unavailable = () => { throw new Error('Not available in the face worker'); };
faceapi.env.setEnv({ Canvas: OffscreenCanvas, CanvasRenderingContext2D: OffscreenCanvasRenderingContext2D, Image: class {}, ImageData, Video: class {},
  createCanvasElement: () => new OffscreenCanvas(1, 1), createImageElement: unavailable, createVideoElement: unavailable, readFile: unavailable,
  fetch: (url: string, init?: RequestInit) => fetch(url, init) } as unknown as faceapi.Environment);

const scope = self as unknown as { onmessage: ((event: MessageEvent<FaceRequest>) => void) | null; postMessage(message: FaceReply, transfer?: Transferable[]): void };
const pad = new OffscreenCanvas(32, 20).getContext('2d', { willReadFrequently: true }) as unknown as Pad;
let ready: Promise<void> | null = null;
// One request at a time, in the order sent.
let queue: Promise<void> = Promise.resolve();

async function handle({ id, kind, picture }: FaceRequest) {
  try {
    ready ??= prepare(faceapi).catch(error => { ready = null; throw error; });
    await ready;
    const value = !picture ? null : kind === 'frame' ? await measureFrame(faceapi, picture, pad)
      : kind === 'live' ? await liveDescriptor(faceapi, picture) : kind === 'card' ? await cardDescriptor(faceapi, picture) : null;
    scope.postMessage({ id, value });
  } catch (error) {
    scope.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  } finally { picture?.close(); }
}
scope.onmessage = event => { queue = queue.then(() => handle(event.data)); };
