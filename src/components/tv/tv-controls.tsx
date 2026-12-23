"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Maximize, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePreferences } from "@/features/preferences/preferences-provider";
import { logError } from "@/lib/error-log";

export function TvControls({
  selected, slideCount, progress, paused, onTogglePause, onSelect
}: {
  selected: number; slideCount: number; progress: number; paused: boolean;
  onTogglePause: () => void; onSelect: (index: number) => void;
}) {
  const [wakeSupported] = useState(() => typeof navigator !== "undefined" && "wakeLock" in navigator);
  const [wakeUnavailable, setWakeUnavailable] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const intervalSeconds = usePreferences((state) => state.intervalSeconds);

  useEffect(() => {
    const update = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  useEffect(() => {
    if (!wakeSupported) return;
    let lock: WakeLockSentinel | undefined;
    let generation = 0;
    let pending = false;
    let disposed = false;
    const release = (sentinel: WakeLockSentinel) => {
      if (!sentinel.released) void sentinel.release().catch((error: unknown) => logError("Browser: gagal melepas wake lock", error));
    };
    const requestLock = () => {
      if (document.visibilityState !== "visible" || pending || (lock && !lock.released)) return;
      const requestGeneration = ++generation;
      pending = true;
      void navigator.wakeLock.request("screen").then((requested) => {
        if (disposed || generation !== requestGeneration || document.visibilityState !== "visible") {
          release(requested);
          return;
        }
        lock = requested;
        setWakeUnavailable(false);
      }).catch((error: unknown) => {
        if (disposed || generation !== requestGeneration) return;
        setWakeUnavailable(true);
        if (!(error instanceof DOMException && error.name === "NotAllowedError")) {
          logError("Browser: gagal mengaktifkan wake lock", error);
        }
      }).finally(() => {
        if (generation === requestGeneration) pending = false;
      });
    };
    const visibility = () => {
      if (document.visibilityState === "visible") requestLock();
      else {
        generation += 1;
        pending = false;
        if (lock) release(lock);
        lock = undefined;
      }
    };
    requestLock();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      disposed = true;
      generation += 1;
      document.removeEventListener("visibilitychange", visibility);
      if (lock) release(lock);
    };
  }, [wakeSupported]);

  async function toggleFullscreen() {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  }

  return (
    <div className="tv-controls">
      <div className="slide-dots" role="group" aria-label="Pilih slide">
        {Array.from({ length: slideCount }, (_, index) => (
          <button
            key={index}
            type="button"
            aria-label={`Slide ${index + 1}`}
            aria-current={selected === index ? "true" : undefined}
            className={`slide-dot ${selected === index ? "active" : ""}`}
            onClick={() => onSelect(index)}
          />
        ))}
      </div>
      <div className="slide-progress" aria-hidden="true"><span style={{ width: `${paused ? 0 : progress}%` }} /></div>
      <Button variant="ghost" size="icon" aria-label={paused ? "Putar slide" : "Jeda slide"} onClick={onTogglePause}>
        {paused ? <Play size={15} /> : <Pause size={15} />}
      </Button>
      <span className="interval-readout">{intervalSeconds}s</span>
      {wakeUnavailable && <span className="tv-wake-warning" role="status" aria-label="Wake lock tidak tersedia; layar dapat tidur" title="Wake lock tidak tersedia; layar dapat tidur"><AlertTriangle size={15} aria-hidden="true" /></span>}
      <Button variant="ghost" size="icon" aria-label={fullscreen ? "Keluar layar penuh" : "Layar penuh"} onClick={() => void toggleFullscreen()}>
        <Maximize size={15} />
      </Button>
    </div>
  );
}
