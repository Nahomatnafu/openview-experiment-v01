"use client";

import { useEffect, useRef, useState } from "react";
import { perspective, type Camera } from "@/lib/operator-ai/geometry";
import type { Stroke } from "@/lib/operator-ai/mask";
import styles from "./operator-ai.module.css";

export const VIEW_SIZE = 640;

type Tool = "look" | "add" | "subtract";

interface Props {
  imageUrl: string | null;
  camera: Camera;
  onCamera(camera: Camera): void;
  strokes: Stroke[];
  onStrokes(strokes: Stroke[]): void;
  tool: Tool;
  brushRadius: number;
  /** While a selection exists the view is frozen so the mask stays registered. */
  locked: boolean;
  onLoadError(message: string): void;
}

interface Source {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

// Renders an engine-independent perspective crop (yaw/pitch/FOV) of the
// panorama and records brush strokes in the crop's normalized coordinates.
// It does not use the shared panorama viewer.
export function CropCanvas(props: Props) {
  const { imageUrl, camera, onCamera, strokes, onStrokes, tool, brushRadius, locked, onLoadError } = props;
  const viewRef = useRef<HTMLCanvasElement>(null);
  const maskRef = useRef<HTMLCanvasElement>(null);
  const [source, setSource] = useState<Source | null>(null);
  const drag = useRef<{ x: number; y: number; camera: Camera } | null>(null);
  const live = useRef<Stroke | null>(null);

  useEffect(() => {
    if (!imageUrl) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return onLoadError("This browser cannot render the panorama.");
      ctx.drawImage(img, 0, 0);
      try {
        setSource({ data: ctx.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height });
      } catch {
        onLoadError("The panorama could not be read for editing.");
      }
    };
    img.onerror = () => !cancelled && onLoadError("The panorama image could not be loaded. Its private link may have expired; reload.");
    img.src = imageUrl;
    return () => {
      cancelled = true;
    };
  }, [imageUrl, onLoadError]);

  useEffect(() => {
    const canvas = viewRef.current;
    if (!canvas || !source) return;
    const frame = requestAnimationFrame(() => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const out = ctx.createImageData(VIEW_SIZE, VIEW_SIZE);
      perspective(source.data, source.width, source.height, 4, camera, VIEW_SIZE, out.data);
      for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255;
      ctx.putImageData(out, 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [source, camera]);

  useEffect(() => {
    const canvas = maskRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, VIEW_SIZE, VIEW_SIZE);
    for (const stroke of [...strokes, ...(live.current ? [live.current] : [])]) {
      // Opaque here; the overlay's CSS opacity shows the photo beneath, so
      // overlapping strokes don't darken and subtract fully erases.
      ctx.globalCompositeOperation = stroke.mode === "add" ? "source-over" : "destination-out";
      ctx.fillStyle = "rgb(230, 30, 30)";
      ctx.strokeStyle = "rgb(230, 30, 30)";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = stroke.radius * 2 * VIEW_SIZE;
      ctx.beginPath();
      const [first, ...rest] = stroke.points;
      ctx.moveTo(first[0] * VIEW_SIZE, first[1] * VIEW_SIZE);
      if (!rest.length) ctx.arc(first[0] * VIEW_SIZE, first[1] * VIEW_SIZE, stroke.radius * VIEW_SIZE, 0, Math.PI * 2);
      for (const [x, y] of rest) ctx.lineTo(x * VIEW_SIZE, y * VIEW_SIZE);
      if (rest.length) ctx.stroke();
      else ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  });

  const point = (event: React.PointerEvent): [number, number] => {
    const rect = maskRef.current!.getBoundingClientRect();
    return [
      Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    ];
  };

  const onPointerDown = (event: React.PointerEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    if (tool === "look") {
      if (locked) return;
      drag.current = { x: event.clientX, y: event.clientY, camera };
      return;
    }
    live.current = { mode: tool, radius: brushRadius, points: [point(event)] };
    onStrokes([...strokes]); // re-render to show the dab
  };
  const onPointerMove = (event: React.PointerEvent) => {
    if (drag.current) {
      const rect = maskRef.current!.getBoundingClientRect();
      const perPixel = drag.current.camera.fov / rect.width;
      const yaw = drag.current.camera.yaw - (event.clientX - drag.current.x) * perPixel;
      onCamera({
        ...drag.current.camera,
        yaw: ((((yaw + 180) % 360) + 360) % 360) - 180,
        pitch: Math.max(-90, Math.min(90, drag.current.camera.pitch + (event.clientY - drag.current.y) * perPixel)),
      });
      return;
    }
    if (live.current) {
      const p = point(event);
      const last = live.current.points[live.current.points.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) > live.current.radius * 0.25 && live.current.points.length < 2000) {
        live.current.points.push(p);
        onStrokes([...strokes]);
      }
    }
  };
  const onPointerUp = () => {
    drag.current = null;
    if (live.current) {
      const finished = live.current;
      live.current = null;
      onStrokes([...strokes, finished]);
    }
  };

  return (
    <div className={styles.cropFrame} data-tool={tool} data-locked={locked || undefined}>
      <canvas ref={viewRef} className={styles.cropView} width={VIEW_SIZE} height={VIEW_SIZE} aria-label="Editing view of the panorama" role="img" />
      <canvas
        ref={maskRef}
        className={styles.cropMask}
        width={VIEW_SIZE}
        height={VIEW_SIZE}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        aria-label={tool === "look" ? "Drag to look around" : "Paint the area to change"}
      />
      {!source ? <p className={styles.cropLoading}>{imageUrl ? "Loading panorama…" : "No viewing image for this scene."}</p> : null}
    </div>
  );
}
