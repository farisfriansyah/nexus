"use client";

import { useEffect, useState } from "react";
import { logError } from "@/lib/error-log";

/** Melacak heartbeat stream untuk watchdog; bukan langganan nilai sensor. */
export function useLiveStream(source: string) {
  const [connected, setConnected] = useState(false);
  const [lastEventAt, setLastEventAt] = useState(() => Date.now());

  useEffect(() => {
    let eventSource: EventSource | null = null;
    let reconnectTimer = 0;
    let pollTimer = 0;
    let attempt = 0;
    let disposed = false;
    let streamFailureLogged = false;
    let heartbeatFailureLogged = false;

    const reportHeartbeatFailure = (context: string, error: unknown) => {
      if (disposed || heartbeatFailureLogged) return;
      heartbeatFailureLogged = true;
      logError(context, error);
    };

    const poll = () => {
      if (disposed) return;
      // Endpoint heartbeat dipakai sebagai fallback ketika SSE berulang kali gagal.
      const heartbeatUrl = source.replace(/\/stream$/, "/heartbeat");
      pollTimer = window.setInterval(() => {
        void fetch(heartbeatUrl)
          .then((response) => {
            setConnected(response.ok);
            if (response.ok) { heartbeatFailureLogged = false; setLastEventAt(Date.now()); }
            else reportHeartbeatFailure(`Browser: heartbeat gagal (HTTP ${response.status})`, new Error());
          })
          .catch((error: unknown) => { reportHeartbeatFailure("Browser: heartbeat tidak dapat dihubungi", error); setConnected(false); });
      }, Math.min(30_000, 2_000 * 2 ** Math.min(attempt, 4)));
    };

    const connect = () => {
      if (disposed) return;
      const stream = new EventSource(source);
      eventSource = stream;
      stream.onopen = () => {
        attempt = 0;
        streamFailureLogged = false;
        setConnected(true);
        window.clearInterval(pollTimer);
        pollTimer = 0;
      };
      stream.onmessage = () => { setConnected(true); setLastEventAt(Date.now()); };
      stream.addEventListener("reconnect", () => {
        // Penutupan terjadwal server bukan kegagalan dan tidak perlu backoff.
        if (disposed || eventSource !== stream) return;
        stream.close();
        connect();
      });
      stream.onerror = () => {
        if (disposed || eventSource !== stream) return;
        if (!streamFailureLogged) {
          streamFailureLogged = true;
          logError("Browser: stream terputus, mencoba menyambung ulang", new Error());
        }
        setConnected(false);
        stream.close();
        attempt += 1;
        // Backoff membatasi laju reconnect; hanya kegagalan pertama yang dicatat.
        const delay = Math.min(30_000, 1_000 * 2 ** Math.min(attempt, 5));
        reconnectTimer = window.setTimeout(connect, delay);
        // Setelah tiga kegagalan, heartbeat polling menjaga watchdog selama SSE dicoba kembali.
        if (attempt >= 3 && !pollTimer) poll();
      };
    };

    connect();
    return () => {
      disposed = true;
      eventSource?.close();
      window.clearTimeout(reconnectTimer);
      window.clearInterval(pollTimer);
    };
  }, [source]);

  return { connected, lastEventAt };
}
