import { logError } from "@/lib/error-log";

const instrumentedWindow = window as Window & { __nexusErrorLogging?: boolean };
if (!instrumentedWindow.__nexusErrorLogging) {
  instrumentedWindow.__nexusErrorLogging = true;
  window.addEventListener("error", (event) => {
    logError("Browser: error tidak tertangani", event.error);
  }, true);
  window.addEventListener("unhandledrejection", (event) => {
    logError("Browser: promise ditolak tanpa penanganan", event.reason);
  });
}
