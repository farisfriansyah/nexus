import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const args = process.argv.slice(2);
if (args.some((arg) => arg === "--hostname" || arg.startsWith("--hostname=") || arg.startsWith("-H"))) {
  console.error("Hostname tidak dapat diubah: bypass lokal hanya boleh mendengarkan 127.0.0.1.");
  process.exitCode = 1;
} else {
  const require = createRequire(import.meta.url);
  const child = spawn(process.execPath, [
    require.resolve("next/dist/bin/next"),
    "dev",
    "--hostname",
    "127.0.0.1",
    ...args
  ], {
    stdio: "inherit",
    env: { ...process.env, AUTH_LOCAL_BYPASS: "1" }
  });
  child.on("error", (error) => {
    console.error("Gagal memulai server pengembangan:", error);
    process.exitCode = 1;
  });
  child.on("exit", (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0);
  });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => child.kill(signal));
  }
}
