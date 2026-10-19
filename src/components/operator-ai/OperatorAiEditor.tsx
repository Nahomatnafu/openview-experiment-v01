"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Camera } from "@/lib/operator-ai/geometry";
import type { Stroke } from "@/lib/operator-ai/mask";
import { aiApi, newRequestKey, type EditorData, type Job, type Output } from "./api";
import { CropCanvas, VIEW_SIZE } from "./CropCanvas";
import { cancelNote, costLabel, stageLabels, stageOrder, strokeBounds } from "./layout";
import { SelectionBar, type ModelChoice } from "./SelectionBar";
import styles from "./operator-ai.module.css";

type Tool = "look" | "add" | "subtract";
const ACTIVE = new Set(["queued", "claimed", "dispatched"]);

export function OperatorAiEditor({ spaceId, initialSceneId }: { spaceId: string; initialSceneId: string | null }) {
  const [data, setData] = useState<EditorData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [variationId, setVariationId] = useState<string | null>(null);
  const [sceneId, setSceneId] = useState<string | null>(initialSceneId);
  const [camera, setCamera] = useState<Camera>({ yaw: 0, pitch: 0, fov: 80 });
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [undone, setUndone] = useState<Stroke[][]>([]);
  const [tool, setTool] = useState<Tool>("look");
  const [brush, setBrush] = useState(0.04);
  const [prompt, setPrompt] = useState("");
  const [picked, setChosen] = useState<string[]>([]);
  const [references, setReferences] = useState<string[]>([]);
  const [barOpen, setBarOpen] = useState(false);
  const [barError, setBarError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [designName, setDesignName] = useState("");
  // One request key per distinct submission; retries after a network error
  // reuse it, so a duplicate click never creates (or reserves) twice.
  const requestKeys = useRef(new Map<string, string>());

  const load = useCallback(async () => {
    try {
      const next = await aiApi.load(spaceId);
      setData(next);
      setLoadError(null);
      return next;
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "The editor could not be loaded.");
      return null;
    }
  }, [spaceId]);

  useEffect(() => {
    let cancelled = false;
    aiApi.load(spaceId).then(
      (next) => { if (!cancelled) setData(next); },
      (error) => { if (!cancelled) setLoadError(error instanceof Error ? error.message : "The editor could not be loaded."); },
    );
    return () => { cancelled = true; };
  }, [spaceId]);

  const variations = data?.state.variations ?? [];
  const variation = variations.find((v) => v.id === variationId) ?? variations.filter((v) => v.status !== "published").at(-1) ?? null;
  const scenes = useMemo(() => (variation?.document.scenes ?? data?.tour.document.scenes ?? []).slice().sort((a, b) => a.order - b.order), [variation, data]);
  const scene = scenes.find((s) => s.id === sceneId) ?? scenes[0] ?? null;
  const headOutputId = (variation && scene && variation.scenes[scene.id]) || null;
  const imageUrl = headOutputId ? data?.outputUrls[headOutputId] ?? null : scene ? data?.viewerUrls[scene.assetId] ?? null : null;
  const jobs = (data?.state.jobs ?? []).filter((j) => variation && j.variation_id === variation.id && scene && j.scene_id === scene.id);
  const outputs = (data?.state.outputs ?? []).filter((o) => variation && o.variation_id === variation.id && scene && o.scene_id === scene.id);
  const anyActive = (data?.state.jobs ?? []).some((j) => ACTIVE.has(j.status));
  const locked = strokes.length > 0;

  // Poll only while work is in flight; also refreshes 5-minute private links.
  useEffect(() => {
    if (!anyActive) return;
    const timer = setInterval(() => void load(), 3000);
    return () => clearInterval(timer);
  }, [anyActive, load]);

  const models: ModelChoice[] = useMemo(
    () => (data?.catalog ?? []).map((entry) => ({ key: `${entry.provider}|${entry.model}|${entry.resolution}`, entry })),
    [data],
  );
  // Default to the first listed model (the mock provider) until one is picked.
  const chosen = picked.length ? picked : models.slice(0, 1).map((m) => m.key);

  const deselect = () => {
    setStrokes([]);
    setUndone([]);
    setBarOpen(false);
    setBarError(null);
  };
  const changeStrokes = (next: Stroke[]) => {
    if (next.length !== strokes.length) setUndone([]);
    setStrokes(next);
    if (next.length > strokes.length && next.some((s) => s.mode === "add")) setBarOpen(true);
  };
  const undo = () => {
    if (!strokes.length) return;
    setUndone([...undone, strokes]);
    setStrokes(strokes.slice(0, -1));
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const submit = async (kind: "edit" | "remove") => {
    if (!variation || !scene) return;
    setBusy(true);
    setBarError(null);
    const errors: string[] = [];
    for (const key of chosen) {
      const model = models.find((m) => m.key === key);
      if (!model) continue;
      const body = {
        variationId: variation.id, sceneId: scene.id, expectedBaseOutputId: headOutputId, kind,
        prompt: kind === "remove" ? prompt.trim() : prompt, camera, mask: { strokes, feather: 12 },
        referenceSceneIds: references, provider: model.entry.provider, model: model.entry.model, resolution: model.entry.resolution,
      };
      const signature = JSON.stringify(body);
      const idempotencyKey = requestKeys.current.get(signature) ?? newRequestKey();
      requestKeys.current.set(signature, idempotencyKey);
      try {
        await aiApi.createJob({ ...body, idempotencyKey });
      } catch (error) {
        errors.push(`${model.entry.label} ${model.entry.resolution}: ${error instanceof Error ? error.message : "failed"}`);
      }
    }
    setBusy(false);
    // Selection and prompt stay so the operator can retry or adjust.
    if (errors.length) setBarError(errors.join(" "));
    else setBarOpen(false);
    await load();
  };

  const act = async (run: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await run();
      setNotice(success);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "That did not complete. Nothing was confirmed.");
    } finally {
      setBusy(false);
      await load();
    }
  };

  if (loadError && !data)
    return (
      <main className={styles.page}>
        <p className={styles.error} role="alert">{loadError}</p>
        <button type="button" onClick={() => void load()}>Retry</button>
      </main>
    );
  if (!data) return <main className={styles.page}><p className={styles.muted}>Loading the AI editor…</p></main>;

  const bounds = strokeBounds(strokes);
  const frameSize = { width: VIEW_SIZE, height: VIEW_SIZE };
  const anchor = bounds
    ? { left: bounds[0] * VIEW_SIZE, top: bounds[1] * VIEW_SIZE, right: bounds[2] * VIEW_SIZE, bottom: bounds[3] * VIEW_SIZE }
    : null;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Operator AI editor · drafts only</p>
          <h1 className={styles.title}>{variation ? variation.name : "AI design"}</h1>
        </div>
        <Link href="/operator" className={styles.link}>Operator tools</Link>
      </header>

      <p className={data.availability.canQueue ? styles.info : styles.warn} role="status">
        {data.availability.message || "Generation available."} Provider: {data.availability.provider}
        {data.availability.scheduler ? ` · executor: ${data.availability.scheduler}` : ""}.
      </p>
      {loadError ? <p className={styles.error} role="alert">{loadError} Showing the last loaded state.</p> : null}
      {notice ? <p className={styles.info} role="status">{notice}</p> : null}

      <section className={styles.toolbar} aria-label="Design and scene">
        {variations.length ? (
          <label>
            Design{" "}
            <select value={variation?.id ?? ""} onChange={(e) => { setVariationId(e.target.value); deselect(); }}>
              {variations.map((v) => (
                <option key={v.id} value={v.id}>{v.name} · {v.status} · rev {v.revision}</option>
              ))}
            </select>
          </label>
        ) : null}
        <form
          className={styles.inline}
          onSubmit={(e) => {
            e.preventDefault();
            void act(async () => {
              const created = await aiApi.createVariation(spaceId, designName.trim(), data.tour.revision);
              setVariationId(created.id);
              setDesignName("");
            }, "Draft design created from the saved tour. The live tour is unchanged.");
          }}
        >
          <input value={designName} onChange={(e) => setDesignName(e.target.value)} maxLength={200} placeholder="New design name" aria-label="New design name" />
          <button type="submit" disabled={busy || !designName.trim()}>Create design</button>
        </form>
        {scenes.length ? (
          <label>
            Scene{" "}
            <select value={scene?.id ?? ""} onChange={(e) => { setSceneId(e.target.value); deselect(); }}>
              {scenes.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.originalFilename})</option>
              ))}
            </select>
          </label>
        ) : <p className={styles.muted}>Save the original tour with at least one scene first.</p>}
      </section>

      {variation && scene ? (
        <div className={styles.workspace}>
          <section className={styles.editorColumn} aria-label="Selection">
            <div className={styles.tools} role="toolbar" aria-label="Brush tools">
              <button type="button" aria-pressed={tool === "look"} onClick={() => setTool("look")} disabled={locked} title={locked ? "View is frozen while a selection exists" : "Drag to look around"}>Look</button>
              <button type="button" aria-pressed={tool === "add"} onClick={() => setTool("add")}>Brush +</button>
              <button type="button" aria-pressed={tool === "subtract"} onClick={() => setTool("subtract")}>Brush −</button>
              <label className={styles.slider}>
                Size
                <input type="range" min={0.005} max={0.15} step={0.005} value={brush} onChange={(e) => setBrush(Number(e.target.value))} />
              </label>
              <button type="button" onClick={undo} disabled={!strokes.length}>Undo</button>
              <button type="button" onClick={deselect} disabled={!strokes.length}>Clear</button>
            </div>
            <div className={styles.viewControls}>
              {(["yaw", "pitch", "fov"] as const).map((k) => (
                <label key={k} className={styles.slider}>
                  {k === "fov" ? "Field of view" : k[0].toUpperCase() + k.slice(1)} {Math.round(camera[k])}°
                  <input type="range" disabled={locked} min={k === "fov" ? 20 : k === "pitch" ? -90 : -180} max={k === "fov" ? 110 : k === "pitch" ? 90 : 180} step={1}
                    value={camera[k]} onChange={(e) => setCamera({ ...camera, [k]: Number(e.target.value) })} />
                </label>
              ))}
            </div>
            {locked ? <p className={styles.muted}>View frozen: the selection is attached to this exact view. Deselect to move the camera.</p> : null}
            <div className={styles.stage}>
              <CropCanvas
                imageUrl={imageUrl}
                camera={camera}
                onCamera={setCamera}
                strokes={strokes}
                onStrokes={changeStrokes}
                tool={locked && tool === "look" ? "add" : tool}
                brushRadius={brush}
                locked={locked}
                onLoadError={setLoadError}
              />
              {barOpen && anchor ? (
                <SelectionBar
                  anchor={anchor}
                  frame={frameSize}
                  prompt={prompt}
                  onPrompt={setPrompt}
                  models={models}
                  chosen={chosen}
                  onChosen={setChosen}
                  canQueue={data.availability.canQueue}
                  unavailableMessage={data.availability.message}
                  busy={busy}
                  error={barError}
                  onGenerate={() => void submit("edit")}
                  onRemove={() => void submit("remove")}
                  onCancel={() => setBarOpen(false)}
                  onDeselect={deselect}
                />
              ) : null}
            </div>
            {!barOpen && strokes.length ? <button type="button" onClick={() => setBarOpen(true)}>Show prompt bar</button> : null}
            <fieldset className={styles.references}>
              <legend>Consistency references (other views of the same room, up to 4)</legend>
              {scenes.filter((s) => s.id !== scene.id).map((s) => (
                <label key={s.id}>
                  <input type="checkbox" checked={references.includes(s.id)} onChange={() =>
                    setReferences(references.includes(s.id) ? references.filter((r) => r !== s.id) : [...references, s.id].slice(-4))} />
                  {s.name}
                </label>
              ))}
              <p className={styles.muted}>References help the model match furniture and materials across views. Matching is not automatic: review identity, geometry and seams in every view.</p>
            </fieldset>
          </section>

          <aside className={styles.sideColumn}>
            <JobList jobs={jobs} busy={busy} onCancel={(job) => void act(() => aiApi.cancelJob(job.id), job.status === "dispatched" ? "Cancellation requested; the result will be discarded. The charge may still apply." : "Cancelled; nothing was charged.")} />
            <Results
              outputs={outputs}
              urls={data.outputUrls}
              headOutputId={headOutputId}
              busy={busy}
              onApply={(o) => void act(() => aiApi.apply(variation.id, o.id, variation.revision), "Applied to the draft design. Client approval is required again.")}
              onAccept={(o, note) => void act(() => aiApi.acceptQuality(o.id, note), "Quality acceptance recorded.")}
            />
            <section className={styles.panel} aria-label="Review and publication">
              <h2>Review and publication</h2>
              <p className={styles.muted}>
                Draft rev {variation.revision} · {variation.status}
                {variation.approvedRevision != null ? ` · client approved rev ${variation.approvedRevision}` : " · awaiting client approval"}
              </p>
              <p className={styles.muted}>The client approves in their review view. Publishing records a release; it never silently replaces the live tour.</p>
              {data.state.budget ? (
                <p className={styles.muted}>
                  Budget this month: ${Number(data.state.budget.committedUsd).toFixed(4)} committed of ${Number(data.state.budget.monthlyLimitUsd).toFixed(2)} · {data.state.budget.activeJobs}/{data.state.budget.maxConcurrent} jobs running
                </p>
              ) : <p className={styles.warn}>No AI budget is configured for this client.</p>}
              <button
                type="button"
                disabled={busy || !data.state.canPublish || variation.status !== "approved" || variation.approvedRevision !== variation.revision}
                onClick={() => void act(() => aiApi.publish(variation.id, variation.revision), "Published this exact approved revision as a release.")}
              >
                Publish approved revision
              </button>
            </section>
          </aside>
        </div>
      ) : (
        <p className={styles.muted}>Create a design to start. It copies the saved tour&apos;s scenes, exact filenames and hotspots; the original stays as it is.</p>
      )}
    </main>
  );
}

function JobList({ jobs, busy, onCancel }: { jobs: Job[]; busy: boolean; onCancel(job: Job): void }) {
  if (!jobs.length) return null;
  return (
    <section className={styles.panel} aria-label="Jobs">
      <h2>Jobs</h2>
      <ul className={styles.list}>
        {jobs.map((job) => {
          const active = ACTIVE.has(job.status);
          const reached = stageOrder.indexOf(job.stage as (typeof stageOrder)[number]);
          return (
            <li key={job.id} className={styles.job}>
              <strong>{job.kind === "remove" ? "Remove" : "Generate"} · {job.model} {job.resolution}</strong>
              {job.prompt ? <span className={styles.muted}>{job.prompt}</span> : null}
              {active ? (
                <ol className={styles.stages} aria-label="Progress">
                  {stageOrder.map((stage, i) => (
                    <li key={stage} data-state={i < reached ? "done" : i === reached ? "current" : "todo"}>
                      {stageLabels[stage]}
                      {i === reached ? <span className={styles.spinner} aria-hidden="true" /> : null}
                    </li>
                  ))}
                </ol>
              ) : (
                <span className={job.status === "failed" ? styles.errorText : styles.muted}>
                  {stageLabels[job.status === "succeeded" ? "stored" : job.status] ?? job.status}
                  {job.error_message ? ` — ${job.error_message}` : ""}
                </span>
              )}
              {job.cancel_requested && active ? <span className={styles.warnText}>Cancellation requested; the result will be discarded.</span> : null}
              <span className={styles.meta}>{costLabel(job)}</span>
              {active && !job.cancel_requested ? (
                <>
                  <span className={styles.meta}>{cancelNote(job)}</span>
                  <button type="button" disabled={busy} onClick={() => onCancel(job)}>Cancel job</button>
                </>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Results({ outputs, urls, headOutputId, busy, onApply, onAccept }: {
  outputs: Output[];
  urls: Record<string, string | null>;
  headOutputId: string | null;
  busy: boolean;
  onApply(o: Output): void;
  onAccept(o: Output, note: string): void;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  if (!outputs.length) return null;
  return (
    <section className={styles.panel} aria-label="Results">
      <h2>Results for this scene</h2>
      <ul className={styles.list}>
        {outputs.slice().reverse().map((o) => {
          const applied = o.id === headOutputId;
          const current = o.base_output_id === headOutputId;
          const flagged = o.below_target || o.below_source_density;
          return (
            <li key={o.id} className={styles.result}>
              {urls[o.id] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={urls[o.id]!} alt={`Result from ${o.model}`} className={styles.thumb} />
              ) : <span className={styles.muted}>Preview link unavailable; reload.</span>}
              <strong>{o.is_mock ? "MOCK · not a real image · " : ""}{o.model}</strong>
              <span className={styles.meta}>
                Generated master {o.master_width}×{o.master_height} ({o.master_content_type}); panorama {o.equirect_width}×{o.equirect_height}
              </span>
              {o.below_target ? <span className={styles.warnText}>Panorama is below the 4096×2048 viewing target. It is not enlarged.</span> : null}
              {o.below_source_density ? (
                <span className={styles.warnText}>
                  Edited area has {Number(o.patch_px_per_degree).toFixed(1)} px/° versus {Number(o.source_px_per_degree).toFixed(1)} px/° in the original: it will look softer.
                </span>
              ) : null}
              {applied ? <span className={styles.okText}>Applied to this draft</span> : (
                <button type="button" disabled={busy || !current} title={current ? "" : "Made from an older version of this scene"} onClick={() => onApply(o)}>
                  {current ? "Apply to draft" : "Older base — regenerate"}
                </button>
              )}
              {flagged && !o.is_mock ? (
                o.qualityAccepted ? <span className={styles.okText}>Quality accepted</span> : (
                  <form className={styles.inline} onSubmit={(e) => { e.preventDefault(); onAccept(o, notes[o.id] ?? ""); }}>
                    <input value={notes[o.id] ?? ""} maxLength={500} placeholder="What did you inspect? (seams, poles, geometry)" aria-label="Quality inspection note"
                      onChange={(e) => setNotes({ ...notes, [o.id]: e.target.value })} />
                    <button type="submit" disabled={busy || !(notes[o.id] ?? "").trim()}>Accept quality</button>
                  </form>
                )
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
