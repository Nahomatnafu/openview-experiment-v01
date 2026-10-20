import { describe, expect, it } from "vitest";
import { barPosition, cancelNote, costLabel, stageLabels, stageOrder, strokeBounds } from "./layout";

describe("contextual bar placement", () => {
  const viewport = { width: 640, height: 640 };
  const bar = { width: 300, height: 200 };

  it("sits below the selection when there is room", () => {
    expect(barPosition({ left: 100, top: 100, right: 200, bottom: 200 }, bar, viewport)).toEqual({ left: 8, top: 212 });
  });

  it("flips above a selection near the bottom and never leaves the viewport", () => {
    const pos = barPosition({ left: 500, top: 500, right: 630, bottom: 630 }, bar, viewport);
    expect(pos.top + bar.height).toBeLessThanOrEqual(viewport.height - 8);
    expect(pos.left + bar.width).toBeLessThanOrEqual(viewport.width - 8);
    expect(pos.top).toBe(288);
  });

  it("clamps when the bar is larger than the space on either side", () => {
    const pos = barPosition({ left: 0, top: 200, right: 640, bottom: 450 }, { width: 700, height: 400 }, viewport);
    expect(pos).toEqual({ left: 8, top: 8 });
  });
});

describe("selection bounds", () => {
  it("covers painted strokes and ignores subtract-only areas", () => {
    expect(strokeBounds([])).toBeNull();
    expect(strokeBounds([{ mode: "subtract", radius: 0.1, points: [[0.5, 0.5]] }])).toBeNull();
    const b = strokeBounds([{ mode: "add", radius: 0.05, points: [[0.2, 0.3], [0.4, 0.35]] }, { mode: "subtract", radius: 0.3, points: [[0.9, 0.9]] }])!;
    expect(b[0]).toBeCloseTo(0.15);
    expect(b[1]).toBeCloseTo(0.25);
    expect(b[2]).toBeCloseTo(0.45);
    expect(b[3]).toBeCloseTo(0.4);
  });
});

describe("honest job copy", () => {
  it("distinguishes queued cancellation from possibly billed dispatched work", () => {
    expect(cancelNote({ status: "queued" })).toMatch(/releases the reservation/);
    expect(cancelNote({ status: "dispatched" })).toMatch(/charge may still apply/);
  });

  it("labels estimated, reserved, actual and unknown charges separately", () => {
    const base = { reserved_usd: 0.27, actual_usd: null, estimated_usd: 0.24 };
    expect(costLabel({ ...base, cost_status: "reserved" })).toBe("Estimate $0.2400, reserved $0.2700");
    expect(costLabel({ ...base, cost_status: "unknown" })).toMatch(/unknown.*\$0\.2700 stays reserved/);
    expect(costLabel({ ...base, cost_status: "actual", actual_usd: 0.134 })).toBe("Charged $0.1340 (provider-reported)");
    expect(costLabel({ ...base, cost_status: "released" })).toMatch(/Nothing charged/);
  });

  it("shows only real stages, never a percentage", () => {
    expect(stageOrder).toEqual(["queued", "preparing", "generating", "validating", "blending", "stored"]);
    expect(Object.values(stageLabels).some((l) => /%/.test(l))).toBe(false);
  });
});
