import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ollama = require("../electron/ollama.cjs");
const updater = require("../electron/updater.cjs");
const floatingOrb = require("../electron/floating-orb.cjs");

test("ollama module exports defaults and handles unreachable endpoint gracefully", async () => {
  assert.equal(ollama.DEFAULT_OLLAMA_URL, "http://localhost:11434");
  assert.equal(ollama.DEFAULT_OLLAMA_MODEL, "llama3.2:1b");

  const status = await ollama.checkOllamaStatus({ baseUrl: "http://127.0.0.1:59999", model: "llama3.2:1b" });
  assert.equal(status.running, false);
  assert.equal(status.modelAvailable, false);
  assert.ok(Array.isArray(status.models));

  const unload = await ollama.unloadOllamaModel({ baseUrl: "http://127.0.0.1:59999", model: "llama3.2:1b" });
  assert.equal(unload.ok, false);
});

test("updater rejects non-GitHub download URLs", async () => {
  const fakeApp = { getPath: () => "." };
  const res = await updater.downloadAndInstallUpdate(
    fakeApp,
    "https://example.com/malicious.exe",
    () => {},
    () => {},
  );
  assert.equal(res.ok, false);
  assert.match(res.error, /Invalid update download URL/i);
});

test("floatingOrb moveFloatingOrbBy safely ignores non-finite coordinates when unmounted", () => {
  assert.doesNotThrow(() => floatingOrb.moveFloatingOrbBy(NaN, undefined));
  assert.doesNotThrow(() => floatingOrb.moveFloatingOrbBy(Infinity, -Infinity));
  assert.doesNotThrow(() => floatingOrb.moveFloatingOrbBy(10, 20));
});
