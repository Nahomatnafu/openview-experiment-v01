"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { CatalogEntry } from "./api";
import { barPosition } from "./layout";
import styles from "./operator-ai.module.css";

export interface ModelChoice {
  key: string;
  entry: CatalogEntry;
}

interface Props {
  /** Selection bounds in the crop frame's pixel coordinates. */
  anchor: { left: number; top: number; right: number; bottom: number };
  frame: { width: number; height: number };
  prompt: string;
  onPrompt(value: string): void;
  models: ModelChoice[];
  chosen: string[];
  onChosen(keys: string[]): void;
  canQueue: boolean;
  unavailableMessage: string;
  busy: boolean;
  error: string | null;
  onGenerate(): void;
  onRemove(): void;
  onCancel(): void;
  onDeselect(): void;
}

const usd = (n: number) => `$${n.toFixed(4)}`;

// Photoshop-style contextual bar near the selection. On narrow screens CSS
// turns it into a safe-area-aware bottom panel. Prompt and selection are kept
// on errors; the bar never clears them itself.
export function SelectionBar(props: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const { anchor, frame } = props;

  useLayoutEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    setPosition(barPosition(anchor, { width: bar.offsetWidth, height: bar.offsetHeight }, frame));
  }, [anchor, frame]);

  const chosen = props.models.filter((m) => props.chosen.includes(m.key));
  const estimate = chosen.reduce((sum, m) => sum + m.entry.estimateUsd, 0);
  const reserve = chosen.reduce((sum, m) => sum + m.entry.reserveUsd, 0);
  const toggle = (key: string) =>
    props.onChosen(props.chosen.includes(key) ? props.chosen.filter((k) => k !== key) : [...props.chosen, key].slice(-3));

  return (
    <div
      ref={ref}
      className={styles.bar}
      role="dialog"
      aria-label="Edit selection"
      style={position ? { left: position.left, top: position.top } : { visibility: "hidden" }}
      onKeyDown={(event) => {
        if (event.key === "Escape") props.onCancel();
      }}
    >
      <label className={styles.barLabel}>
        Describe the change
        <textarea
          className={styles.prompt}
          value={props.prompt}
          maxLength={2000}
          rows={2}
          autoFocus
          placeholder="e.g. a white leather armchair facing the window"
          onChange={(event) => props.onPrompt(event.target.value)}
        />
      </label>
      <fieldset className={styles.models}>
        <legend>Models (up to 3, identical inputs)</legend>
        {props.models.map((m) => (
          <label key={m.key} className={styles.model} title={m.entry.notes}>
            <input type="checkbox" checked={props.chosen.includes(m.key)} onChange={() => toggle(m.key)} />
            <span>
              {m.entry.label} · {m.entry.resolution} · native {m.entry.outputPx}×{m.entry.outputPx} · est. {usd(m.entry.estimateUsd)} (reserve {usd(m.entry.reserveUsd)})
            </span>
          </label>
        ))}
      </fieldset>
      <p className={styles.barMeta}>
        {chosen.length ? `Before sending: estimate ${usd(estimate)}, reserves ${usd(reserve)} of the client budget.` : "Choose at least one model."}
      </p>
      {!props.canQueue ? <p className={styles.barWarn} role="status">{props.unavailableMessage}</p> : null}
      {props.error ? <p className={styles.barError} role="alert">{props.error}</p> : null}
      <div className={styles.barActions}>
        <button type="button" className={styles.primary} disabled={props.busy || !props.canQueue || !chosen.length || !props.prompt.trim()} onClick={props.onGenerate}>
          Generate
        </button>
        <button type="button" disabled={props.busy || !props.canQueue || !chosen.length} onClick={props.onRemove}>
          Remove
        </button>
        <button type="button" onClick={props.onCancel}>
          Cancel
        </button>
        <button type="button" onClick={props.onDeselect}>
          Deselect
        </button>
      </div>
    </div>
  );
}
