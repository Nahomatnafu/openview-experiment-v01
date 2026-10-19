"use client";
import { useEffect, useRef, useState } from "react";
import type { Connection, Position, ViewScene } from "@/lib/model";
import { hotspotSize } from "@/lib/model";
import { ViewerIcon } from './ViewerIcon';
import { createPhoneMotion, type MotionState } from './viewer/motion';
import { naturalHfov, resizedHfov } from './viewer/viewport';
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
  onRefreshImages?(): Promise<void>;
}
export function Viewer(props: Props) {
  const container = useRef<HTMLDivElement>(null);
  const fullscreenTrigger = useRef<HTMLButtonElement>(null);
  const motion = useRef<ReturnType<typeof createPhoneMotion> | null>(null);
  const [motionState, setMotionState] = useState<MotionState>('unavailable');
  const [phone, setPhone] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [fullscreenNote, setFullscreenNote] = useState('');
  const [motionEpoch, setMotionEpoch] = useState(0);
  const motionWanted = useRef(true);
  const motionActive = useRef(false);
  const motionPermitted = useRef(false);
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
      // The engine switches sensors off on drag; keep the visible state honest.
      if (motionActive.current) { motionWanted.current = false; motion.current?.disable(); }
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
            maxHfov: 105,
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
                hfov: remembered?.scene === s.id ? remembered.hfov : naturalHfov(root.clientWidth, root.clientHeight),
                hotSpots: [],
              },
            ]),
          ),
        });
        engine.current = viewer;
        setMotionEpoch(n => n + 1);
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
          // Scene loading may reset the engine's orientation listeners.
          motion.current?.pause(true);
          motion.current?.pause(callbacks.current.editing || callbacks.current.placing);
        });
        viewer.on("error", () => {
          setLoading(false);
          setFailure(
            "The panorama could not load. Try again or choose another scene.",
          );
        });
        let previousNatural = naturalHfov(root.clientWidth, root.clientHeight);
        observer = new ResizeObserver(() => {
          if (!viewer || !root.clientWidth || !root.clientHeight) return;
          const nextNatural = naturalHfov(root.clientWidth, root.clientHeight);
          const nextHfov = resizedHfov(viewer.getHfov(), previousNatural, nextNatural);
          viewer.resize();
          viewer.setHfov(nextHfov, 0);
          previousNatural = nextNatural;
        });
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
    if (!viewer || !motionEpoch) return;
    const sensor = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
    const mobile = matchMedia('(pointer: coarse)').matches;
    setPhone(mobile);
    const controller = createPhoneMotion({
      supported: window.isSecureContext && viewer.isOrientationSupported(),
      automatic: motionWanted.current && !matchMedia('(prefers-reduced-motion: reduce)').matches,
      requestPermission: sensor?.requestPermission && !motionPermitted.current ? () => sensor.requestPermission!() : undefined,
      start: () => viewer.startOrientation(), stop: () => viewer.stopOrientation(),
      subscribe: callback => {
        const reading = (event: DeviceOrientationEvent) => callback([event.alpha, event.beta, event.gamma].every(v => typeof v === 'number' && Number.isFinite(v)));
        window.addEventListener('deviceorientation', reading);
        return () => window.removeEventListener('deviceorientation', reading);
      }, changed: state => { motionActive.current = state === 'active' || state === 'waiting'; if (state === 'active') motionPermitted.current = true; setMotionState(state); },
    });
    motion.current = controller;
    controller.pause(callbacks.current.editing || callbacks.current.placing);
    controller.initialize();
    return () => { controller.dispose(); if (motion.current === controller) motion.current = null; };
  }, [motionEpoch]);
  useEffect(() => { motion.current?.pause(props.editing || props.placing); }, [props.editing, props.placing]);
  useEffect(() => {
    if (!immersive) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const leave = () => { setImmersive(false); fullscreenTrigger.current?.focus(); };
    const changed = () => { if (!document.fullscreenElement) leave(); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { leave(); if (document.fullscreenElement === container.current) void document.exitFullscreen().catch(() => {}); } };
    document.addEventListener('fullscreenchange', changed);
    window.addEventListener('keydown', key);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener('fullscreenchange', changed); window.removeEventListener('keydown', key); };
  }, [immersive]);
  async function toggleFullscreen() {
    if (immersive) {
      setImmersive(false);
      if (document.fullscreenElement === container.current) await document.exitFullscreen().catch(() => {});
      fullscreenTrigger.current?.focus();
      return;
    }
    setImmersive(true); setFullscreenNote('Turn your phone for portrait or landscape.');
    try {
      if (!container.current?.requestFullscreen) throw Error('Unavailable');
      await container.current.requestFullscreen({ navigationUI: 'hide' });
    } catch { setFullscreenNote('Expanded view. Turn your phone sideways; browser bars may remain.'); }
  }
  useEffect(() => {
    const viewer = engine.current;
    if (!viewer || !ready || !viewer.isLoaded()) return;
    if (viewer.getScene() !== props.sceneId) {
      viewer.stopMovement();
      viewer.loadScene(props.sceneId, 0, 0, naturalHfov(element.current?.clientWidth ?? 0, element.current?.clientHeight ?? 0));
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
    <div ref={container} className={"loci-viewer" + (props.placing ? " placing" : "") + (immersive ? ' viewer-immersive' : '')}>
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
          <button onClick={() => {
            void Promise.resolve(props.onRefreshImages?.()).then(() => setAttempt(n => n + 1)).catch(() => setFailure('Private image links could not be refreshed. Retry or reload the tour.'));
          }}>Retry viewer</button>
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
          <ViewerIcon name="plus" />
        </button>
        <button
          aria-label="Zoom out"
          onClick={() =>
            engine.current?.setHfov(
              Math.min(105, (engine.current?.getHfov() ?? 90) + 12),
              180,
            )
          }
        >
          <ViewerIcon name="minus" />
        </button>
        <button
          ref={fullscreenTrigger}
          aria-label={immersive ? 'Exit fullscreen panorama' : 'Fullscreen panorama'}
          aria-pressed={immersive}
          onClick={() => void toggleFullscreen()}
        >
          <ViewerIcon name={immersive ? 'exit' : 'fullscreen'} />
        </button>
      </div>
      {phone && !props.placing && <div className="viewer-motion">
        <button disabled={!ready || props.editing || props.placing || motionState === 'unavailable'} aria-pressed={motionState === 'active' || motionState === 'waiting'} onClick={() => { if (motionState === 'active' || motionState === 'waiting') { motionWanted.current = false; motion.current?.disable(); } else { motionWanted.current = true; void motion.current?.enable(); } }}>
          <ViewerIcon name="motion" />{motionState === 'active' ? 'Phone motion on' : motionState === 'waiting' ? 'Connecting motion…' : motionState === 'paused' ? 'Motion paused for editing' : motionState === 'unavailable' ? 'Drag to look around' : 'Enable phone motion'}
        </button>
        {motionState === 'denied' && <span role="status">Motion permission was denied. Allow it in browser settings, or drag to explore.</span>}
      </div>}
      {immersive && <p className="viewer-fullscreen-note" role="status">{fullscreenNote}</p>}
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
