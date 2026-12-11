/* Face blendshapes for the home-screen "blow" gesture, off the main thread, on the CPU so it never competes with hand tracking for the GPU.
 *   main -> worker {type:'init', base}   worker -> main {type:'ready'} | {type:'error', message}
 *   main -> worker {type:'frame', bitmap, id}   worker -> main {type:'face', id, present, blend, mouth, ms}
 * Only the few blendshape scores and the mouth position leave the worker; images are never kept. */
let lm = null;
const KEEP = ['mouthPucker', 'mouthFunnel', 'jawOpen', 'mouthClose', 'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthRollLower', 'mouthRollUpper'];
self.onmessage = async ({ data }) => {
  if (data.type === 'init') {
    try {
      importScripts(`${data.base}mediapipe/vision_bundle.js`);
      const fileset = await Vision.FilesetResolver.forVisionTasks(`${data.base}mediapipe/wasm`);
      lm = await Vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: `${data.base}models/face_landmarker.task`, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1,
        outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5,
      });
      self.postMessage({ type: 'ready' });
    } catch (e) { self.postMessage({ type: 'error', message: String((e && e.message) || e) }); }
  } else if (data.type === 'frame') {
    const t0 = performance.now(); let out = { present: false };
    try {
      const r = lm.detect(data.bitmap), cats = r.faceBlendshapes && r.faceBlendshapes[0] && r.faceBlendshapes[0].categories, pts = r.faceLandmarks && r.faceLandmarks[0];
      if (cats && pts) {
        const blend = {}; for (const c of cats) if (KEEP.includes(c.categoryName)) blend[c.categoryName] = c.score;
        const a = pts[13], b = pts[14], w = Math.hypot(pts[234].x - pts[454].x, pts[234].y - pts[454].y);
        out = { present: true, blend, mouth: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, faceW: w };
      }
    } catch (e) { self.postMessage({ type: 'error', message: String((e && e.message) || e), fatal: false }); }
    if (data.bitmap.close) data.bitmap.close();
    self.postMessage({ type: 'face', id: data.id, ms: performance.now() - t0, ...out });
  }
};
