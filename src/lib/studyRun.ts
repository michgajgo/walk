import { useCallback, useEffect, useRef, useState } from "react";

export type Session = { startedAt: number; duration: number };
type Run = { openedAt: number; startedAt: number | null; elapsed: number; sessions: Session[] };
const KEY = "just-forward-study-v1";

function loadSessions(): Session[] {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!Array.isArray(data?.sessions)) return [];
    return data.sessions.filter((entry: Session) => entry && Number.isFinite(entry.startedAt) && Math.abs(entry.startedAt) <= 8.64e15 && Number.isFinite(entry.duration) && entry.duration >= 1000);
  } catch { return []; }
}

function freshRun(sessions = loadSessions(), openedAt = Date.now()): Run {
  return { openedAt, startedAt: null, elapsed: 0, sessions };
}

export function durationText(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${seconds >= 3600 ? `${Math.floor(seconds / 3600)}:` : ""}${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

export function useStudyRun() {
  const [run, setRun] = useState(() => freshRun());
  const [now, setNow] = useState(Date.now);
  const [storageError, setStorageError] = useState(false);
  const runRef = useRef(run);
  const running = run.startedAt !== null;

  const readFrame = useCallback(() => {
    const { startedAt, elapsed } = runRef.current;
    return { running: startedAt !== null, elapsed: elapsed + (startedAt === null ? 0 : Math.max(0, Date.now() - startedAt)) };
  }, []);

  // The displayed study clock is independent of the walking animation.
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const interval = window.setInterval(tick, 180);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const reset = () => {
      const timestamp = Date.now();
      const next = freshRun(runRef.current.sessions, timestamp);
      runRef.current = next;
      setRun(next);
      setNow(timestamp);
    };
    // Returning to the app begins a new visit, including iOS background/resume
    // and back-forward-cache restoration. Reloads start fresh in freshRun().
    let left = document.visibilityState === "hidden";
    const visibility = () => {
      if (document.visibilityState === "hidden") left = true;
      else if (left) { left = false; reset(); }
    };
    const pageShow = (event: PageTransitionEvent) => {
      if (event.persisted) { left = false; reset(); }
    };
    const sync = (event: StorageEvent) => {
      if (event.key !== KEY && event.key !== null) return;
      const next = { ...runRef.current, sessions: loadSessions() };
      runRef.current = next;
      setRun(next);
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pageshow", pageShow);
    window.addEventListener("storage", sync);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pageshow", pageShow);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function toggle() {
    const timestamp = Date.now();
    const current = runRef.current;
    let next: Run;
    if (current.startedAt === null) {
      next = { ...current, startedAt: timestamp };
    } else {
      const duration = Math.max(0, timestamp - current.startedAt);
      next = {
        ...current,
        startedAt: null,
        elapsed: current.elapsed + duration,
        sessions: duration < 1000 ? current.sessions : [{ startedAt: current.startedAt, duration }, ...current.sessions],
      };
      try {
        // Only finished records persist, never the active visit clock.
        localStorage.setItem(KEY, JSON.stringify({ sessions: next.sessions }));
        setStorageError(false);
      } catch { setStorageError(true); }
    }
    runRef.current = next;
    setRun(next);
    setNow(timestamp);
  }

  const duration = Math.max(0, now - run.openedAt);
  return { running, duration, sessions: run.sessions, storageError, toggle, readFrame };
}
