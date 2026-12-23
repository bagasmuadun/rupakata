import type { CameraEasing, CameraKeyframe, CameraSettings } from '../types.ts';

export const CAMERA_EASINGS: Array<{ id: CameraEasing; label: string; short: string }> = [
  { id: 'smooth', label: 'Smooth (Halus)', short: 'Smooth' },
  { id: 'snappy', label: 'Snappy (Punch)', short: 'Snappy' },
  { id: 'cinema', label: 'Cinema (Slow-Out)', short: 'Cinema' },
  { id: 'elastic', label: 'Elastic (Bounce)', short: 'Elastic' },
  { id: 'linear', label: 'Linear (Konstan)', short: 'Linear' },
  { id: 'hold', label: 'Hold (Jump Cut)', short: 'Hold' },
];

export function applyCameraEasing(t: number, easing: CameraEasing): number {
  const c = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'hold':
      return c >= 1 ? 1 : 0;
    case 'linear':
      return c;
    case 'snappy':
      return 1 - Math.pow(1 - c, 3.8);
    case 'cinema':
      // Exponential slow-settle dolly feel
      return c === 1 ? 1 : 1 - Math.pow(2, -9 * c);
    case 'elastic': {
      // Crisp subtle overshoot (easeOutBack tuned for camera so it doesn't feel nauseating)
      const c1 = 1.25;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
    }
    case 'smooth':
    default:
      return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
  }
}

export interface CameraTransform {
  zoom: number;
  panX: number; // positive = look right (shift content left), fraction of frame width
  panY: number; // positive = look down (shift content up), fraction of frame height
  rotation: number; // degrees (-8..8)
}

/**
 * Extra zoom factor needed so a rotated rectangle still covers the entire 9:16 frame
 * with zero black corners exposed.
 */
export function getRotationOverscanFactor(rotationDeg: number): number {
  const rad = (Math.abs(rotationDeg || 0) * Math.PI) / 180;
  if (rad < 0.001) return 1;
  // For 9:16 aspect ratio (h/w ≈ 1.778), conservative cover factor
  return Math.cos(rad) + Math.sin(rad) * 1.78;
}

/**
 * Clamp panX/panY strictly within the safe overscan margin so black borders NEVER appear!
 */
export function clampCameraTransform(t: CameraTransform): CameraTransform {
  const rotation = Math.max(-8, Math.min(8, t.rotation || 0));
  const minZoomForTilt = getRotationOverscanFactor(rotation);
  const zoom = Math.max(minZoomForTilt, Math.min(2.2, t.zoom || 1));
  const effectiveOverscan = Math.max(1, zoom / minZoomForTilt);
  const maxPan = Math.max(0, (effectiveOverscan - 1) / (2 * effectiveOverscan));
  return {
    zoom,
    panX: Math.max(-maxPan, Math.min(maxPan, t.panX || 0)),
    panY: Math.max(-maxPan, Math.min(maxPan, t.panY || 0)),
    rotation,
  };
}

/**
 * Evaluate exact manual camera transform at timeline timestamp `time` from user keyframes.
 */
export function evaluateCameraAtTime(
  camera: CameraSettings,
  time: number,
  activeClipZoom = 1
): CameraTransform {
  const baseZoom = activeClipZoom || 1;
  if (!camera.enabled || !camera.keyframes || camera.keyframes.length === 0) {
    return clampCameraTransform({ zoom: baseZoom, panX: 0, panY: 0, rotation: 0 });
  }

  const sorted = [...camera.keyframes].sort((a, b) => a.time - b.time);

  if (time <= sorted[0].time) {
    return clampCameraTransform({
      zoom: baseZoom * sorted[0].zoom,
      panX: sorted[0].panX,
      panY: sorted[0].panY,
      rotation: sorted[0].rotation || 0,
    });
  }

  const last = sorted[sorted.length - 1];
  if (time >= last.time) {
    return clampCameraTransform({
      zoom: baseZoom * last.zoom,
      panX: last.panX,
      panY: last.panY,
      rotation: last.rotation || 0,
    });
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (time >= a.time && time <= b.time) {
      const span = Math.max(0.001, b.time - a.time);
      const p = applyCameraEasing((time - a.time) / span, b.easing || 'smooth');
      const rA = a.rotation || 0;
      const rB = b.rotation || 0;
      return clampCameraTransform({
        zoom: baseZoom * (a.zoom + (b.zoom - a.zoom) * p),
        panX: a.panX + (b.panX - a.panX) * p,
        panY: a.panY + (b.panY - a.panY) * p,
        rotation: rA + (rB - rA) * p,
      });
    }
  }

  return clampCameraTransform({ zoom: baseZoom, panX: 0, panY: 0, rotation: 0 });
}

/**
 * Helper to compute the safe clamped panX/panY if the user explicitly clicks
 * "Arahkan ke Posisi Caption" on a manual keyframe.
 */
export function computePanToPoint(
  targetXPercent: number,
  targetYPercent: number,
  zoom: number
): { panX: number; panY: number } {
  const maxPan = Math.max(0, (zoom - 1) / (2 * zoom));
  const rawX = (targetXPercent / 100 - 0.5) * 0.9;
  const rawY = (targetYPercent / 100 - 0.5) * 0.9;
  return {
    panX: Math.round(Math.max(-maxPan, Math.min(maxPan, rawX)) * 1000) / 1000,
    panY: Math.round(Math.max(-maxPan, Math.min(maxPan, rawY)) * 1000) / 1000,
  };
}
