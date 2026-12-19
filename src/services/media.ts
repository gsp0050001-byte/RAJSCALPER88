export function imageType(file: ArrayBuffer) {
  const b = new Uint8Array(file);
  const prefix = (bytes: number[], offset = 0) =>
    bytes.every((v, i) => b[i + offset] === v);
  if (prefix([137, 80, 78, 71, 13, 10, 26, 10])) return "image/png";
  if (prefix([255, 216, 255])) return "image/jpeg";
  if (prefix([82, 73, 70, 70]) && prefix([87, 69, 66, 80], 8))
    return "image/webp";
  throw Error(
    "Choose a JPEG, PNG or WebP image. Export other formats as PNG first.",
  );
}
export type Point = { x: number; y: number };
export type Frame = { width: number; height: number; ratio: number };
export const initial = { x: 0, y: 0, scale: 1 };
export function fit({ width, height, ratio }: Frame) {
  const w = Math.min(width, height * ratio);
  return { width: w, height: w / ratio };
}
export function transform(
  frame: Frame,
  start: typeof initial,
  from: Point,
  to: Point,
  zoom: number,
) {
  const scale = Math.min(8, Math.max(1, start.scale * zoom)),
    size = fit(frame);
  function axis(k: "x" | "y", length: number, view: number) {
    const bound = Math.max(0, (length * scale - view) / 2);
    const value = to[k] - ((from[k] - start[k]) * scale) / start.scale;
    return Math.max(-bound, Math.min(bound, value));
  }
  return {
    scale,
    x: axis("x", size.width, frame.width),
    y: axis("y", size.height, frame.height),
  };
}
