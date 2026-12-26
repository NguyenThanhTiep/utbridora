// Face measurements shared by the face worker and the page fallback. Every picture becomes a tensor first, so the same
// code runs on an ImageBitmap in the worker and on the video or image element in the page.
//
// For the landmarks of every camera frame the face is cut out at a fixed size (112 px) instead of face-api's own crop,
// which follows each face's size: TensorFlow.js compiles new WebGL programs for every new tensor shape, and on Windows
// (Direct3D) that took most of a second per frame while the head moved; fixed shapes compile once. The landmarks come out
// within about 1% of the face width of face-api's. Descriptors, taken only a few times, keep face-api's own pipeline: a
// fixed-size cut moved them about 0.4 from face-api's on the same face, too much for the 0.5 match threshold.
type FaceApi = typeof import('@vladmandic/face-api');
type Tensor3D = import('@vladmandic/face-api').tf.Tensor3D;
type Tensor4D = import('@vladmandic/face-api').tf.Tensor4D;
type Rect = { x: number; y: number; width: number; height: number };
type Square = { x: number; y: number; side: number };
const LANDMARK_SIZE = 112, DESCRIPTOR_SIZE = 150;
const options = (inputSize: number, scoreThreshold: number, f: FaceApi) => new f.TinyFaceDetectorOptions({ inputSize, scoreThreshold });
export type Point = { x: number; y: number };
/**
 * One camera frame: eye openness (eye aspect ratio); head turn (nose offset from the eyes' midpoint, in eye widths, positive
 * when the person turns to their own left); head tilt (where the nose tip sits between the eye line and the mouth, lower
 * when looking up, higher when looking down: the tip stands out from the face, so it moves most when the head nods); the
 * eye regions' contrast (the white of the eye and the iris disappear under a closed lid, which the landmarks often miss);
 * and, for drawing over the video, the face box and its 68 landmarks in video pixels.
 */
export type FaceFrame = { eyes: number; turn: number; tilt: number; eyeContrast?: number;
  box?: { x: number; y: number; width: number; height: number }; points?: Point[] };
/** A camera frame or card photo: an ImageBitmap in the worker, the element itself in the page. */
export type Pixels = ImageBitmap | HTMLVideoElement | HTMLImageElement;
/** A small 2D surface for reading pixels: an OffscreenCanvas in the worker, a canvas element in the page. */
export type Pad = {
  drawImage(source: Pixels, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void;
  getImageData(x: number, y: number, width: number, height: number): ImageData;
};
/** Messages between the page and the face worker. */
export type FaceRequest = { id: number; kind: 'load' | 'frame' | 'live' | 'card'; picture?: ImageBitmap };
export type FaceReply = { id: number; value?: FaceFrame | Float32Array | null; error?: string };

const MODELS = '/models/face';
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** Eye aspect ratio over the six landmarks of one eye: low while the eye is closed. */
const eyeOpen = (eye: Point[]) => (gap(eye[1], eye[5]) + gap(eye[2], eye[4])) / (2 * gap(eye[0], eye[3]));

/**
 * Luminance spread over mean in a box round one eye, sized from the eye's width only so it covers the eye whether open
 * or shut: an open eye shows the bright white and the dark iris, a closed lid is mostly even skin.
 */
function eyeContrast(pixels: Pixels, eye: Point[], pad: Pad) {
  const xs = eye.map(point => point.x), left = Math.min(...xs), right = Math.max(...xs);
  const width = (right - left) * 1.3, height = width * 0.6, x = (left + right) / 2 - width / 2;
  const y = eye.reduce((sum, point) => sum + point.y, 0) / eye.length - height / 2;
  if (width < 6) return undefined;
  pad.drawImage(pixels, x, y, width, height, 0, 0, 32, 20);
  const data = pad.getImageData(0, 0, 32, 20).data, count = data.length / 4;
  let sum = 0, squares = 0;
  for (let i = 0; i < data.length; i += 4) { const light = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; sum += light; squares += light * light; }
  const mean = sum / count;
  return Math.sqrt(Math.max(0, squares / count - mean * mean)) / Math.max(1, mean);
}

/** Runs one detection on a tensor of the picture and frees it afterwards. */
async function onTensor<T>(f: FaceApi, pixels: Pixels, run: (tensor: Tensor3D) => Promise<T>) {
  const tensor = f.tf.browser.fromPixels(pixels);
  try { return await run(tensor); } finally { tensor.dispose(); }
}

/**
 * A face box cut out at a fixed size exactly as face-api.js prepares it for its networks: the box clipped to the
 * picture, padded with black to a centred square, resized. The square comes from cropAndResize and a black mask, both of
 * fixed shape, so the programs compile once; the square's place in the picture maps the result back. Null for an empty box.
 */
function crop(f: FaceApi, picture: Tensor4D, [height, width]: number[], box: Rect, size: number) {
  const x1 = Math.max(0, box.x), y1 = Math.max(0, box.y), x2 = Math.min(width, box.x + box.width), y2 = Math.min(height, box.y + box.height);
  const w = x2 - x1, h = y2 - y1;
  if (w <= 0 || h <= 0) return null;
  const side = Math.max(w, h), square: Square = { x: x1 + w / 2 - side / 2, y: y1 + h / 2 - side / 2, side };
  const at = (value: number, from: number) => Math.round((value - from) / side * size);
  const mask = new Float32Array(size * size), left = at(x1, square.x), right = at(x2, square.x);
  for (let row = at(y1, square.y); row < at(y2, square.y); row++) mask.fill(1, row * size + left, row * size + right);
  const tensor = f.tf.tidy(() => f.tf.mul(f.tf.reshape(f.tf.image.cropAndResize(picture,
    f.tf.tensor2d([[square.y / height, square.x / width, (square.y + side) / height, (square.x + side) / width]]),
    f.tf.tensor1d([0], 'int32'), [size, size]), [size, size, 3]), f.tf.tensor3d(mask, [size, size, 1])) as Tensor3D);
  return { tensor, square };
}

/** The one face face-api's detector finds at that input size, with its box and its 68 landmarks in picture pixels. */
async function findFace(f: FaceApi, tensor: Tensor3D, inputSize: number, scoreThreshold: number) {
  const detection = await f.detectSingleFace(tensor, options(inputSize, scoreThreshold, f));
  if (!detection) return null;
  const picture = f.tf.tidy(() => f.tf.expandDims(f.tf.cast(tensor, 'float32'), 0) as Tensor4D);
  try {
    const face = crop(f, picture, tensor.shape, detection.box, LANDMARK_SIZE);
    if (!face) return null;
    let marks: import('@vladmandic/face-api').FaceLandmarks68;
    try { marks = await f.nets.faceLandmark68Net.detectLandmarks(face.tensor) as import('@vladmandic/face-api').FaceLandmarks68; } finally { face.tensor.dispose(); }
    const region = face.square, scale = region.side / LANDMARK_SIZE, box = detection.box;
    return { box: { x: box.x, y: box.y, width: box.width, height: box.height },
      points: marks.positions.map(point => ({ x: region.x + point.x * scale, y: region.y + point.y * scale })) };
  } finally { picture.dispose(); }
}

/**
 * Loads the three networks (about 7 MB) and runs everything once on a blank camera-sized frame (640 × 480, what the
 * camera is asked for): the first run compiles the WebGL programs, which takes seconds and is better done before the
 * camera starts. TensorFlow.js's WEBGL_USE_SHAPES_UNIFORMS would share programs across shapes but then finds no face at
 * input size 416 or 608, so it stays off.
 */
export async function prepare(f: FaceApi) {
  await Promise.all([f.nets.tinyFaceDetector.loadFromUri(MODELS), f.nets.faceLandmark68Net.loadFromUri(MODELS), f.nets.faceRecognitionNet.loadFromUri(MODELS)]);
  // Camera frames arrive as int32 tensors from fromPixels; the warm-up frame matches them.
  const frame = f.tf.zeros([480, 640, 3], 'int32') as Tensor3D;
  const picture = f.tf.tidy(() => f.tf.expandDims(f.tf.cast(frame, 'float32'), 0) as Tensor4D);
  try {
    for (const inputSize of [224, 416]) await f.detectSingleFace(frame, new f.TinyFaceDetectorOptions({ inputSize, scoreThreshold: 0.45 }));
    const face = crop(f, picture, frame.shape, { x: 200, y: 120, width: 240, height: 260 }, LANDMARK_SIZE);
    if (face) try { await f.nets.faceLandmark68Net.detectLandmarks(face.tensor); } finally { face.tensor.dispose(); }
    // The recognition network itself always runs at 150 px; only face-api's small cut and resize steps compile per call later.
    const aligned = f.tf.zeros([DESCRIPTOR_SIZE, DESCRIPTOR_SIZE, 3]) as Tensor3D;
    try { await f.computeFaceDescriptor(aligned); } finally { aligned.dispose(); }
  } finally { picture.dispose(); frame.dispose(); }
}

export function measureFrame(f: FaceApi, pixels: Pixels, pad: Pad): Promise<FaceFrame | null> {
  return onTensor(f, pixels, async tensor => {
    // A small detector input keeps the loop fast enough to catch a blink.
    const found = await findFace(f, tensor, 224, 0.45);
    if (!found) return null;
    const p = found.points, box = found.box;
    const left = p[36], right = p[45], nose = p[30];
    const eyeLine = p.slice(36, 48).reduce((sum, point) => sum + point.y, 0) / 12, mouth = (p[51].y + p[57].y) / 2;
    const contrasts = [eyeContrast(pixels, p.slice(36, 42), pad), eyeContrast(pixels, p.slice(42, 48), pad)].filter((value): value is number => value !== undefined);
    return { eyes: (eyeOpen(p.slice(36, 42)) + eyeOpen(p.slice(42, 48))) / 2, turn: (nose.x - (left.x + right.x) / 2) / Math.max(1, Math.abs(right.x - left.x)),
      tilt: (nose.y - eyeLine) / Math.max(1, mouth - eyeLine),
      eyeContrast: contrasts.length ? contrasts.reduce((sum, value) => sum + value, 0) / contrasts.length : undefined,
      box, points: p };
  });
}

/** The 128-value descriptor of the face in the camera, or null without one (face-api's own pipeline, see the top). */
export function liveDescriptor(f: FaceApi, pixels: Pixels): Promise<Float32Array | null> {
  return onTensor(f, pixels, async tensor => (await f.detectSingleFace(tensor, options(416, 0.5, f)).withFaceLandmarks().withFaceDescriptor())?.descriptor ?? null);
}

/** The descriptor of the portrait on a card photo, or null without one, taken the same way as the live one. */
export function cardDescriptor(f: FaceApi, pixels: Pixels): Promise<Float32Array | null> {
  return onTensor(f, pixels, async tensor => {
    const whole = await f.detectSingleFace(tensor, options(608, 0.3, f)).withFaceLandmarks().withFaceDescriptor();
    if (whole) return whole.descriptor;
    // The portrait is on the left of the card front: a closer look at that half finds small faces the whole photo misses.
    const [height, width] = tensor.shape, half = f.tf.slice3d(tensor, [0, 0, 0], [height, Math.round(width / 2), 3]);
    try { return (await f.detectSingleFace(half, options(608, 0.3, f)).withFaceLandmarks().withFaceDescriptor())?.descriptor ?? null; }
    finally { half.dispose(); }
  });
}
