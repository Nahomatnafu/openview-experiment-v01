// Horizontal field of view in degrees. Keep a comfortable 60-degree short
// axis, with a cap to avoid exaggerated perspective on very wide screens.
export function naturalHfov(width: number, height: number): number {
  if (!(width > 0 && height > 0)) return 90;
  return Math.min(105, 2 * Math.atan(Math.tan(Math.PI / 6) * Math.max(1, width / height)) * 180 / Math.PI);
}

// Retain the user's zoom relative to the natural view when a drawer, rotation,
// or fullscreen changes the aspect ratio. Yaw and pitch are left to the engine.
export function resizedHfov(current: number, before: number, after: number): number {
  const zoom = Math.tan(current * Math.PI / 360) / Math.tan(before * Math.PI / 360);
  return Math.max(45, Math.min(105, 2 * Math.atan(zoom * Math.tan(after * Math.PI / 360)) * 180 / Math.PI));
}
