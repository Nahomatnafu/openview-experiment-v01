"use client";
import { useEffect, useRef, useState } from "react";
import type { Connection, Position, ViewScene } from "@/lib/model";
import { hotspotSize } from "@/lib/model";
import "./panorama.css";
interface Engine {
  destroy(): void;
  resize(): void;
  getPitch(): number;
  getYaw(): number;
  getHfov(): number;
  getScene(): string;
  isLoaded(): boolean;
  setHfov(value: number, duration?: number): void;
  lookAt(pitch: number, yaw: number, hfov?: number, duration?: number): void;
  stopMovement(): void;
  toggleFullscreen(): void;
  loadScene(id: string, pitch?: number, yaw?: number, hfov?: number): void;
  mouseEventToCoords(event: {
    clientX: number;
    clientY: number;
  }): [number, number];
  addHotSpot(config: Record<string, unknown>, sceneId: string): void;
  removeHotSpot(id: string, sceneId: string): void;
  on(event: string, callback: (...args: unknown[]) => void): void;
  off(event: string, callback: (...args: unknown[]) => void): void;
  startOrientation(): void;
  stopOrientation(): void;
  isOrientationSupported(): boolean;
  isOrientationActive(): boolean;
}
declare global {
  interface Window {
    pannellum?: {
      viewer(element: HTMLElement, config: Record<string, unknown>): Engine;
    };
  }
}

let enginePromise: Promise<void> | undefined;
function loadEngine() {
  if (!enginePromise)
    enginePromise = Promise.all([
      new Promise<void>((resolve, reject) => {
        const css = document.createElement("link");
        css.rel = "stylesheet";
        css.href = "/vendor/pannellum/pannellum.css";
        css.onload = () => resolve();
        css.onerror = () => {
          css.remove();
          reject(
            new Error("Could not load the viewer styles. Reload to retry."),
          );
        };
        document.head.append(css);
      }),
      new Promise<void>((resolve, reject) => {
        if (window.pannellum) {
          resolve();
          return;
        }
        const script = document.createElement("script");
        script.src = "/vendor/pannellum/pannellum.js";
        script.onload = () => resolve();
        script.onerror = () => {
          script.remove();
          reject(
            new Error("Could not load the panorama viewer. Reload to retry."),
          );
        };
        document.head.append(script);
      }),
    ])
      .then(() => undefined)
      .catch((error) => {
        enginePromise = undefined;
        throw error;
      });
  return enginePromise;
}

interface Props {
  scenes: ViewScene[];
  connections: Connection[];
  sceneId: string;
  placing: boolean;
  editing: boolean;
  onEdit(id: string): void;
  onNavigate(id: string): void;
  onPlace(position: Position): void;
}
export function Viewer(props: Props) {
  const element = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const callbacks = useRef(props);
  const camera = useRef<{
    scene: string;
    yaw: number;
    pitch: number;
    hfov: number;
  } | null>(null);
  const rendered = useRef<{ id: string; scene: string }[]>([]);
  const [ready, setReady] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    callbacks.current = props;
  }, [props]);
  const sources = JSON.stringify(
    props.scenes.map((s) => ({
      id: s.id,
      image: s.image,
      thumbnail: s.thumbnail,
    })),
  );
  useEffect(() => {
    let disposed = false;
    let viewer: Engine | null = null;
    let observer: ResizeObserver | undefined;
    let pointer: { x: number; y: number; id: number } | null = null;
    const root = element.current;
    if (!root) return;
    const down = (event: PointerEvent) => {
      if (
        !event.isPrimary ||
        event.button !== 0 ||
        (event.target as Element).closest(".loci-anchor, .pnlm-controls")
      )
        return;
      pointer = { x: event.clientX, y: event.clientY, id: event.pointerId };
    };
    const up = (event: PointerEvent) => {
      const origin = pointer;
      pointer = null;
      if (
        !origin ||
        origin.id !== event.pointerId ||
        Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 6 ||
        !callbacks.current.placing ||
        !viewer?.isLoaded()
      )
        return;
      const [pitch, yaw] = viewer.mouseEventToCoords(event);
      callbacks.current.onPlace({
        pitch,
        yaw: ((((yaw + 180) % 360) + 360) % 360) - 180,
      });
    };
    const cancel = () => {
      pointer = null;
    };
    void loadEngine()
      .then(() => {
        if (disposed || !window.pannellum) return;
        const scenes: ViewScene[] = JSON.parse(sources);
        if (!scenes.length) return;
        const first = scenes.some((s) => s.id === callbacks.current.sceneId)
          ? callbacks.current.sceneId
          : scenes[0].id;
        const remembered = camera.current;
        viewer = window.pannellum.viewer(root, {
          default: {
            firstScene: first,
            autoLoad: true,
            showControls: false,
            compass: false,
            ignoreGPanoXMP: true,
            minHfov: 45,
            maxHfov: 115,
            sceneFadeDuration: matchMedia("(prefers-reduced-motion: reduce)")
              .matches
              ? 0
              : 450,
          },
          scenes: Object.fromEntries(
            scenes.map((s) => [
              s.id,
              {
                type: "equirectangular",
                panorama: s.image,
                preview: s.thumbnail,
                yaw: remembered?.scene === s.id ? remembered.yaw : 0,
                pitch: remembered?.scene === s.id ? remembered.pitch : 0,
                hfov: remembered?.scene === s.id ? remembered.hfov : 100,
                hotSpots: [],
              },
            ]),
          ),
        });
        engine.current = viewer;
        rendered.current = [];
        setLoading(true);
        setFailure("");
        viewer.on("scenechange", (...args) => {
          callbacks.current.onNavigate(String(args[0]));
          setLoading(true);
          setFailure("");
        });
        viewer.on("load", () => {
          setLoading(false);
          setFailure("");
          setReady((n) => n + 1);
        });
        viewer.on("error", () => {
          setLoading(false);
          setFailure(
            "The panorama could not load. Try again or choose another scene.",
          );
        });
        observer = new ResizeObserver(() => viewer?.resize());
        observer.observe(root);
        root.addEventListener("pointerdown", down);
        root.addEventListener("pointerup", up);
        root.addEventListener("pointercancel", cancel);
      })
      .catch((error) => {
        if (!disposed) {
          setFailure(String(error));
          setLoading(false);
        }
      });
    return () => {
      disposed = true;
      observer?.disconnect();
      if (viewer) {
        camera.current = {
          scene: viewer.getScene(),
          yaw: viewer.getYaw(),
          pitch: viewer.getPitch(),
          hfov: viewer.getHfov(),
        };
        viewer.destroy();
      }
      engine.current = null;
      root.removeEventListener("pointerdown", down);
      root.removeEventListener("pointerup", up);
      root.removeEventListener("pointercancel", cancel);
    };
  }, [sources, attempt]);
  useEffect(() => {
    const viewer = engine.current;
    if (!viewer || !ready || !viewer.isLoaded()) return;
    if (viewer.getScene() !== props.sceneId) {
      viewer.stopMovement();
      viewer.loadScene(props.sceneId, 0, 0, 100);
    }
  }, [props.sceneId, ready]);
  useEffect(() => {
    const viewer = engine.current;
    if (!viewer || !ready || !viewer.isLoaded()) return;
    for (const item of rendered.current)
      viewer.removeHotSpot(item.id, item.scene);
    rendered.current = [];
    for (const link of props.connections) {
      const target = props.scenes.find((s) => s.id === link.to);
      if (!target) continue;
      viewer.addHotSpot(
        {
          id: link.id,
          yaw: link.yaw,
          pitch: link.pitch,
          cssClass: "loci-anchor",
          createTooltipFunc: (anchor: HTMLElement) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "loci-marker kuula " + link.surface;
            button.style.setProperty("--hotspot-size", hotspotSize(link) + "px");
            const action = props.editing ? "Edit connection to " : "Walk to ";
            button.setAttribute("aria-label", action + target.name);
            button.title = action + target.name;
            const ring = document.createElement("span");
            ring.className = "loci-ring";
            ring.setAttribute("aria-hidden", "true");
            const caption = document.createElement("span");
            caption.className = "loci-caption";
            caption.textContent = target.name;
            button.append(ring, caption);
            for (const event of [
              "pointerdown",
              "mousedown",
              "touchstart",
              "dblclick",
            ])
              button.addEventListener(event, (e) => e.stopPropagation());
            button.addEventListener("click", (event) => {
              event.stopPropagation();
              if (!callbacks.current.placing && viewer.isLoaded()) {
                if (callbacks.current.editing) callbacks.current.onEdit(link.id);
                else callbacks.current.onNavigate(link.to);
              }
            });
            anchor.append(button);
          },
        },
        link.from,
      );
      rendered.current.push({ id: link.id, scene: link.from });
    }
  }, [props.connections, props.scenes, props.editing, ready]);
  return (
    <div className={"loci-viewer" + (props.placing ? " placing" : "")}>
      <div
        ref={element}
        className="loci-canvas"
        role="region"
        aria-label="360 panorama"
      />
      {loading && (
        <div className="viewer-loading" role="status">
          Loading viewpoint…
        </div>
      )}
      {failure && (
        <div className="viewer-error" role="alert">
          {failure}
          <button onClick={() => setAttempt((n) => n + 1)}>Retry viewer</button>
        </div>
      )}
      <div className="viewer-tools">
        <button
          aria-label="Zoom in"
          onClick={() =>
            engine.current?.setHfov(
              Math.max(45, (engine.current?.getHfov() ?? 100) - 12),
              180,
            )
          }
        >
          +
        </button>
        <button
          aria-label="Zoom out"
          onClick={() =>
            engine.current?.setHfov(
              Math.min(115, (engine.current?.getHfov() ?? 100) + 12),
              180,
            )
          }
        >
          −
        </button>
        <button
          aria-label="Fullscreen panorama"
          onClick={() => engine.current?.toggleFullscreen()}
        >
          ⛶
        </button>
      </div>
      {props.placing && (
        <button
          className="place-center"
          disabled={loading || !!failure}
          onClick={() => {
            const v = engine.current;
            if (v?.isLoaded())
              props.onPlace({
                yaw: ((((v.getYaw() + 180) % 360) + 360) % 360) - 180,
                pitch: v.getPitch(),
              });
          }}
        >
          Place at center
        </button>
      )}
    </div>
  );
}
