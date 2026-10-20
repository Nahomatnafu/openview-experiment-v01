import type { Stroke } from "@/lib/operator-ai/mask";

/** Normalized bounds of painted strokes (subtract strokes don't extend them). */
export function strokeBounds(strokes: Stroke[]): [number, number, number, number] | null {
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0, any = false;
  for (const s of strokes) {
    if (s.mode !== "add") continue;
    for (const [x, y] of s.points) {
      any = true;
      x0 = Math.min(x0, x - s.radius);
      y0 = Math.min(y0, y - s.radius);
      x1 = Math.max(x1, x + s.radius);
      y1 = Math.max(y1, y + s.radius);
    }
  }
  return any ? [Math.max(0, x0), Math.max(0, y0), Math.min(1, x1), Math.min(1, y1)] : null;
}

/**
 * Places the contextual bar just below the selection, or above it when there
 * is no room, always fully inside the viewport (pixel coordinates).
 */
export function barPosition(
  selection: { left: number; top: number; right: number; bottom: number },
  bar: { width: number; height: number },
  viewport: { width: number; height: number },
  gap = 12,
): { left: number; top: number } {
  const margin = 8;
  let top = selection.bottom + gap;
  if (top + bar.height > viewport.height - margin) top = selection.top - gap - bar.height;
  top = Math.min(Math.max(margin, top), Math.max(margin, viewport.height - margin - bar.height));
  const center = (selection.left + selection.right) / 2;
  const left = Math.min(Math.max(margin, center - bar.width / 2), Math.max(margin, viewport.width - margin - bar.width));
  return { left, top };
}

export const stageOrder = ["queued", "preparing", "generating", "validating", "blending", "stored"] as const;
export const stageLabels: Record<string, string> = {
  queued: "Queued",
  preparing: "Preparing selection",
  generating: "Generating",
  validating: "Checking the result",
  blending: "Blending into the panorama",
  stored: "Saved as a draft result",
  failed: "Failed",
  cancelled: "Cancelled",
};

export function costLabel(job: { cost_status: string; reserved_usd: number; actual_usd: number | null; estimated_usd: number }): string {
  const usd = (n: number) => `$${Number(n).toFixed(4)}`;
  switch (job.cost_status) {
    case "actual":
      return `Charged ${usd(job.actual_usd ?? 0)} (provider-reported)`;
    case "unknown":
      return `Charge unknown — ${usd(job.reserved_usd)} stays reserved until reconciled`;
    case "released":
      return "Nothing charged; reservation released";
    default:
      return `Estimate ${usd(job.estimated_usd)}, reserved ${usd(job.reserved_usd)}`;
  }
}

export function cancelNote(job: { status: string }): string {
  if (job.status === "queued" || job.status === "claimed") return "Not sent yet — cancelling releases the reservation.";
  if (job.status === "dispatched") return "Already sent to the provider — cancelling discards the result, but the charge may still apply.";
  return "";
}
