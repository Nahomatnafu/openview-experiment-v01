"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Viewer } from "@/components/Viewer";
import { database, loadTour, saveTour } from "@/lib/storage";
import { preparePhoto } from "@/lib/import";
import { createId } from "@/lib/ids";
import {
  withoutScene,
  DEFAULT_HOTSPOT_SIZE,
  hotspotSize,
  nudgePosition,
  type Connection,
  type Photo,
  type Position,
  type Walkthrough,
} from "@/lib/model";

type Draft = {
  id?: string;
  to: string;
  surface: "floor" | "wall";
  size: number;
  position?: Position;
};
export default function Home() {
  const [tour, setTour] = useState<Walkthrough | null>(null);
  const [sceneId, setSceneId] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Opening OpenView…");
  const [error, setError] = useState("");
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [placing, setPlacing] = useState(false);
  const [panel, setPanel] = useState(true);
  const [editingHotspots, setEditingHotspots] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const [imageUrls, setImageUrls] = useState<
    Record<string, { image: string; thumbnail: string }>
  >({});
  const urls = useRef(new Map<string, { image: string; thumbnail: string }>());
  const nameInput = useRef<HTMLInputElement>(null);
  function addUrls(photo: Photo) {
    if (!urls.current.has(photo.id))
      urls.current.set(photo.id, {
        image: URL.createObjectURL(photo.panorama),
        thumbnail: URL.createObjectURL(photo.thumbnail),
      });
    setImageUrls(Object.fromEntries(urls.current));
  }
  useEffect(() => {
    let cancelled = false;
    const currentUrls = urls.current;
    void (async () => {
      if (window.matchMedia("(max-width:760px)").matches) setPanel(false);
      const saved = await loadTour();
      const photos = await database.photos.bulkGet(
        saved.scenes.map((s) => s.id),
      );
      if (cancelled) return;
      if (photos.some((p) => !p))
        throw new Error("A saved photo is missing. Reload to retry.");
      photos.forEach((p) => {
        if (p) addUrls(p);
      });
      setTour(saved);
      setSceneId(saved.scenes[0]?.id ?? "");
      setStatus(
        saved.scenes.length
          ? "Saved on this device"
          : "Your photos stay on this device",
      );
    })().catch((e) => {
      if (!cancelled) {
        setError(message(e));
        setStatus("Could not open saved walkthrough");
      }
    });
    return () => {
      cancelled = true;
      for (const u of currentUrls.values()) {
        URL.revokeObjectURL(u.image);
        URL.revokeObjectURL(u.thumbnail);
      }
      currentUrls.clear();
    };
  }, []);
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !lock.current) {
        setDraft(null);
        setPlacing(false);
      }
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, []);
  const scenes = useMemo(
    () => tour?.scenes.map((s) => ({ ...s, ...imageUrls[s.id] })) ?? [],
    [tour, imageUrls],
  );
  const scene = scenes.find((s) => s.id === sceneId);
  const links = tour?.connections.filter((c) => c.from === sceneId) ?? [];
  const currentIndex = scenes.findIndex((s) => s.id === sceneId);
  function navigate(id: string) {
    if (lock.current || placing) return;
    setSceneId(id);
    setDraft(null);
  }
  async function commit(next: Walkthrough, done?: () => void) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setStatus("Saving…");
    try {
      const saved = await saveTour(next);
      setTour(saved);
      setStatus("Saved on this device");
      done?.();
    } catch (e) {
      setError("Save failed. " + message(e));
      setStatus("Not saved — retry your change");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function upload(files: FileList | null) {
    if (!files?.length || !tour || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setImportErrors([]);
    setDraft(null);
    setPlacing(false);
    let latest = tour;
    let added = 0;
    const failures: string[] = [];
    for (const [index, file] of Array.from(files).entries()) {
      setStatus(
        "Importing " + (index + 1) + " of " + files.length + " · " + file.name,
      );
      try {
        const item = await preparePhoto(file, latest.scenes.length);
        latest = await saveTour(
          { ...latest, scenes: [...latest.scenes, item.scene] },
          [item.photo],
        );
        addUrls(item.photo);
        setTour(latest);
        if (!added && !tour.scenes.length) setSceneId(item.scene.id);
        added++;
      } catch (e) {
        failures.push(file.name + ": " + message(e));
        setImportErrors([...failures]);
      }
    }
    setStatus(
      added
        ? added + " photo" + (added === 1 ? "" : "s") + " saved on this device"
        : "No photos imported",
    );
    if (failures.length)
      setError("Some photos were not imported. Select them again to retry.");
    lock.current = false;
    setBusy(false);
    if (input.current) input.current.value = "";
  }
  function saveConnection() {
    if (!tour || !draft?.position) return;
    const connection: Connection = {
      id: draft.id ?? createId(),
      from: sceneId,
      to: draft.to,
      surface: draft.surface,
      size: draft.size,
      ...draft.position,
    };
    void commit(
      {
        ...tour,
        connections: [
          ...tour.connections.filter((c) => c.id !== connection.id),
          connection,
        ],
      },
      () => {
        setDraft(null);
        setPlacing(false);
      },
    );
  }
  const displayedConnections = useMemo(() => {
    if (!tour) return [];
    if (!draft?.position) return tour.connections;
    return [
      ...tour.connections.filter((c) => c.id !== draft.id),
      {
        id: draft.id ?? "draft",
        from: sceneId,
        to: draft.to,
        surface: draft.surface,
        size: draft.size,
        ...draft.position,
      },
    ];
  }, [tour, draft, sceneId]);
  function editConnection(id: string) {
    const link = tour?.connections.find((c) => c.id === id);
    if (!link || busy || placing) return;
    setDraft({ id: link.id, to: link.to, surface: link.surface,
      size: hotspotSize(link), position: { yaw: link.yaw, pitch: link.pitch } });
    setPanel(true);
  }
  return (
    <div className="app">
      <header className="header">
        <Link className="brand" href="/" aria-label="OpenView home">
          <span className="brand-icon">◉</span>OpenView
          <span className="version">v01</span>
        </Link>
        <div className="header-actions">
          <Link href="/spaces">Cloud spaces</Link>
          <span className="save-status" role="status">
            {status}
          </span>
          {scenes.length > 0 && (
            <>
              <button
                disabled={busy}
                onClick={() => setPanel(!panel)}
                aria-expanded={panel}
              >
                Scenes & connections
              </button>
              <button
                className="primary"
                disabled={busy}
                onClick={() => input.current?.click()}
              >
                + Add images
              </button>
            </>
          )}
        </div>
      </header>
      <input
        ref={input}
        className="file-input"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        aria-label="Upload panoramas"
        onChange={(e) => void upload(e.target.files)}
        disabled={busy || !tour}
      />
      {error && (
        <div className="error-banner" role="alert">
          <div>
            <strong>{error}</strong>
            {importErrors.length > 0 && (
              <ul>
                {importErrors.map((text, i) => (
                  <li key={i}>{text}</li>
                ))}
              </ul>
            )}
          </div>
          {tour ? (
            <button
              onClick={() => {
                setError("");
                setImportErrors([]);
              }}
            >
              Dismiss
            </button>
          ) : (
            <button onClick={() => window.location.reload()}>Retry</button>
          )}
        </div>
      )}
      {!tour ? (
        <main className="empty">
          <p>
            {error
              ? "Your saved walkthrough could not be opened."
              : "Opening your walkthrough…"}
          </p>
        </main>
      ) : !scenes.length ? (
        <main className="empty">
          <div className="orb" aria-hidden="true">
            <span>360°</span>
          </div>
          <p className="eyebrow">A new point of view</p>
          <h1>
            Your space.
            <br />
            <em>One connected walkthrough.</em>
          </h1>
          <p className="intro">
            Start with a 360° photo. Add more and connect them with hotspots to
            move from room to room.
          </p>
          <button
            className="primary upload-button"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {busy ? "Preparing your images…" : "↑ Upload images"}
          </button>
          <p className="upload-hint">
            Choose one or multiple panoramas · JPG, PNG, WebP · 2:1
          </p>
          <div className="steps">
            <span>
              <b>01</b> Upload
            </span>
            <span>
              <b>02</b> Connect
            </span>
            <span>
              <b>03</b> Explore
            </span>
          </div>
          <p className="privacy">
            Saved in this browser. No account or cloud upload.
          </p>
        </main>
      ) : (
        <main className="workspace">
          {panel && (
            <aside className="sidebar" aria-label="Walkthrough editor">
              <div className="section-heading">
                <h2>Your scenes</h2>
                <span>{scenes.length}</span>
              </div>
              <p className="muted">Choose a viewpoint to look around.</p>
              <nav className="scene-list" aria-label="Scenes">
                {scenes.map((s, index) => (
                  <button
                    key={s.id}
                    disabled={busy || placing}
                    className={
                      "scene-item" + (s.id === sceneId ? " active" : "")
                    }
                    aria-current={s.id === sceneId ? "true" : undefined}
                    onClick={() => navigate(s.id)}
                  >
                    <span
                      className="thumb"
                      style={{ backgroundImage: 'url("' + s.thumbnail + '")' }}
                    />
                    <span className="scene-label">
                      <small>{String(index + 1).padStart(2, "0")}</small>
                      <strong>{s.name}</strong>
                    </span>
                    <span aria-hidden="true">↗</span>
                  </button>
                ))}
              </nav>
              {scene && (
                <section className="scene-details">
                  <form
                    key={scene.id + scene.name}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const name = nameInput.current?.value.trim();
                      if (name)
                        void commit({
                          ...tour,
                          scenes: tour.scenes.map((s) =>
                            s.id === sceneId ? { ...s, name } : s,
                          ),
                        });
                    }}
                  >
                    <label htmlFor="scene-name">Scene name</label>
                    <div className="name-row">
                      <input
                        ref={nameInput}
                        id="scene-name"
                        defaultValue={scene.name}
                        maxLength={120}
                        required
                        disabled={busy}
                      />
                      <button disabled={busy}>Rename</button>
                    </div>
                  </form>
                  {scene.originalFilename && (
                    <p className="source-filename">Original file: <span>{scene.originalFilename}</span></p>
                  )}
                  <div className="section-heading">
                    <h2>Connections</h2>
                    <span>{links.length}</span>
                  </div>
                  <p className="muted">
                    A hotspot takes you to another scene. Place a return link in
                    that scene if needed.
                  </p>
                  {links.map((link) => (
                    <div key={link.id} className="connection-row">
                      <button
                        disabled={busy || placing}
                        onClick={() => {
                          setDraft({
                            id: link.id,
                            to: link.to,
                            surface: link.surface,
                            size: hotspotSize(link),
                            position: { yaw: link.yaw, pitch: link.pitch },
                          });
                          setPlacing(false);
                        }}
                      >
                        {link.surface === "floor" ? "◯" : "⊙"}{" "}
                        {scenes.find((s) => s.id === link.to)?.name}
                      </button>
                      <button
                        disabled={busy || placing}
                        aria-label={
                          "Remove connection to " +
                          scenes.find((s) => s.id === link.to)?.name
                        }
                        onClick={() =>
                          void commit(
                            {
                              ...tour,
                              connections: tour.connections.filter(
                                (c) => c.id !== link.id,
                              ),
                            },
                            () => setDraft(null),
                          )
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {!draft && (
                    <button
                      className="wide"
                      disabled={busy || scenes.length < 2}
                      onClick={() =>
                        setDraft({
                          to: scenes.find((s) => s.id !== sceneId)!.id,
                          surface: "floor",
                          size: DEFAULT_HOTSPOT_SIZE,
                        })
                      }
                    >
                      + Connect a scene
                    </button>
                  )}
                  {scenes.length < 2 && (
                    <p className="muted">
                      Add another image to create a connection.
                    </p>
                  )}
                  {draft && (
                    <div className="connection-form">
                      <h3>{draft.id ? "Edit connection" : "New connection"}</h3>
                      <label htmlFor="destination">Destination</label>
                      <select
                        id="destination"
                        value={draft.to}
                        disabled={busy || placing}
                        onChange={(e) =>
                          setDraft({ ...draft, to: e.target.value })
                        }
                      >
                        {scenes
                          .filter((s) => s.id !== sceneId)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                      </select>
                      <label htmlFor="surface">Hotspot style</label>
                      <select
                        id="surface"
                        value={draft.surface}
                        disabled={busy}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            surface: e.target.value as "floor" | "wall",
                          })
                        }
                      >
                        <option value="floor">Kuula circle · floor</option>
                        <option value="wall">Kuula circle · wall</option>
                      </select>
                      <label htmlFor="hotspot-size">Circle size · {draft.size}px</label>
                      <input id="hotspot-size" type="range" min="24" max="96" step="2"
                        value={draft.size} disabled={busy}
                        onChange={(e) => setDraft({ ...draft, size: Number(e.target.value) })} />
                      {draft.position && (
                        <div className="hotspot-nudge" role="group" aria-label="Fine-tune hotspot position">
                          {([["←", "Move hotspot left", -1, 0], ["→", "Move hotspot right", 1, 0],
                            ["↑", "Move hotspot up", 0, 1], ["↓", "Move hotspot down", 0, -1]] as const).map(([text, label, yaw, pitch]) => (
                            <button key={label} aria-label={label} disabled={busy || placing}
                              onClick={() => setDraft({ ...draft, position: nudgePosition(draft.position!, yaw, pitch) })}>{text}</button>
                          ))}
                        </div>
                      )}
                      <button
                        className="wide"
                        disabled={busy}
                        onClick={() => {
                          setPlacing(!placing);
                          if (
                            !placing &&
                            window.matchMedia("(max-width:760px)").matches
                          )
                            setPanel(false);
                        }}
                      >
                        {placing
                          ? "Stop placing"
                          : draft.position
                            ? "Reposition hotspot"
                            : "Choose hotspot position"}
                      </button>
                      {draft.position && (
                        <>
                          <p className="muted">
                            Position ready. Save to keep this connection.
                          </p>
                          <button
                            className="primary wide"
                            disabled={busy}
                            onClick={saveConnection}
                          >
                            {busy ? "Saving…" : "Save connection"}
                          </button>
                        </>
                      )}
                      <button
                        className="wide subtle"
                        disabled={busy}
                        onClick={() => {
                          setDraft(null);
                          setPlacing(false);
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                  <button
                    className="remove-scene"
                    disabled={busy || placing}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Remove this scene and its connections from this browser?",
                        )
                      )
                        void commit(withoutScene(tour, sceneId), () => {
                          setSceneId(
                            scenes.find((s) => s.id !== sceneId)?.id ?? "",
                          );
                          setDraft(null);
                          const u = urls.current.get(sceneId);
                          if (u) {
                            URL.revokeObjectURL(u.image);
                            URL.revokeObjectURL(u.thumbnail);
                            urls.current.delete(sceneId);
                          }
                        });
                    }}
                  >
                    Remove scene
                  </button>
                </section>
              )}
              <p className="sidebar-footer">
                Stored on this device only.
                <br />
                Clearing browser data removes this walkthrough.
              </p>
            </aside>
          )}
          <section className="viewer-shell" aria-label="Walkthrough viewer">
            <div className="scene-heading">
              <div>
                <span className="eyebrow">
                  {placing ? "Place your connection" : editingHotspots ? "Tap a circle to edit" : "Look around"}
                </span>
                <h1>{scene?.name}</h1>
              </div>
              <span className="scene-count">
                {currentIndex + 1} / {scenes.length}
              </span>
            </div>
            {placing && (
              <div className="placement-banner" role="status">
                Drag to look around, then tap where the hotspot belongs. Or use
                “Place at center”.
              </div>
            )}
            <div className="panorama-wrap">
              <Viewer
                scenes={scenes}
                connections={displayedConnections}
                sceneId={sceneId}
                placing={placing && !busy}
                editing={editingHotspots}
                onEdit={editConnection}
                onNavigate={navigate}
                onPlace={(position) => {
                  setDraft((d) => (d ? { ...d, position } : d));
                  setPlacing(false);
                  setPanel(true);
                }}
              />
            </div>
            <footer className="viewer-footer">
              <span>
                Drag to look around · Scroll to zoom · Tap a ring to walk
              </span>
              <div>
                <button className="hotspot-edit-toggle" aria-pressed={editingHotspots}
                  disabled={busy || placing} onClick={() => setEditingHotspots(!editingHotspots)}>
                  {editingHotspots ? "Done editing" : "Edit hotspots"}
                </button>
                <button
                  aria-label="Previous scene"
                  disabled={busy || placing || currentIndex <= 0}
                  onClick={() => navigate(scenes[currentIndex - 1].id)}
                >
                  ←
                </button>
                <button
                  aria-label="Next scene"
                  disabled={
                    busy || placing || currentIndex >= scenes.length - 1
                  }
                  onClick={() => navigate(scenes[currentIndex + 1].id)}
                >
                  →
                </button>
              </div>
            </footer>
          </section>
        </main>
      )}
    </div>
  );
}
function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}
