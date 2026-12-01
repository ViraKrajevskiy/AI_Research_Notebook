import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const vadDist = join(root, "node_modules", "@ricky0123", "vad-web", "dist");
const vadPublic = join(root, "public", "vad");
const ortDist = join(root, "node_modules", "onnxruntime-web", "dist");
const ortPublic = join(root, "public", "onnx");

mkdirSync(vadPublic, { recursive: true });
mkdirSync(ortPublic, { recursive: true });
for (const name of ["vad.worklet.bundle.min.js", "silero_vad_v5.onnx"]) {
  cpSync(join(vadDist, name), join(vadPublic, name));
}
for (const name of ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  cpSync(join(ortDist, name), join(ortPublic, name));
}
