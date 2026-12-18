import { useEffect, useState, type ReactNode } from "react";

type Render = (source: string) => ReactNode[];

let loading: Promise<Render> | undefined;

/** Loads the notes renderer (and markdown-it) once, on first use, in its own chunk. */
export function loadNotesRenderer(): Promise<Render> {
  loading ??= import("./render.tsx").then((m) => m.renderNotes);
  return loading;
}

let loaded: Render | undefined;

/**
 * A site's notes, formatted (specs/notes-formatting). Until the renderer has loaded they are
 * shown as plain text with their line breaks, as before formatting existed.
 */
export function Notes({ source, className = "notes" }: { source: string; className?: string }) {
  const [render, setRender] = useState<Render | undefined>(() => loaded);
  useEffect(() => {
    if (render) return;
    let current = true;
    void loadNotesRenderer().then((fn) => {
      loaded = fn;
      if (current) setRender(() => fn);
    });
    return () => {
      current = false;
    };
  }, [render]);
  if (!render) return <div className={`${className} plain`}>{source}</div>;
  return <div className={className}>{render(source)}</div>;
}
