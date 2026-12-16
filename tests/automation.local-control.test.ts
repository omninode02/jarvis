import test from "node:test";
import assert from "node:assert/strict";
import {
  parseCommand,
  parseLocalControlCommand,
  executeLocalControlCommand,
} from "../src/services/automation.ts";

test("parseLocalControlCommand matches Windows desktop apps and user folders", () => {
  assert.deepEqual(parseLocalControlCommand("open vs code")?.payload, {
    kind: "app",
    id: "vscode",
  });
  assert.deepEqual(parseLocalControlCommand("launch windows terminal please")?.payload, {
    kind: "app",
    id: "terminal",
  });
  assert.deepEqual(parseLocalControlCommand("open notepad")?.payload, {
    kind: "app",
    id: "notepad",
  });
  assert.deepEqual(parseLocalControlCommand("open windows settings")?.payload, {
    kind: "app",
    id: "settings",
  });
  assert.deepEqual(parseLocalControlCommand("open downloads")?.payload, {
    kind: "folder",
    id: "downloads",
  });
  assert.deepEqual(parseLocalControlCommand("take a screenshot")?.payload, {
    kind: "app",
    id: "snipping_tool",
  });
});

test("parseLocalControlCommand matches OS audio, media, brightness, desktop, and power controls", () => {
  assert.deepEqual(parseLocalControlCommand("mute volume")?.payload, {
    kind: "system",
    id: "volume_mute",
  });
  assert.deepEqual(parseLocalControlCommand("increase volume by 20%")?.payload, {
    kind: "system",
    id: "volume_up",
    value: 20,
  });
  assert.deepEqual(parseLocalControlCommand("set brightness to 120%")?.payload, {
    kind: "system",
    id: "brightness_set",
    value: 100,
  });
  assert.deepEqual(parseLocalControlCommand("show desktop")?.payload, {
    kind: "system",
    id: "show_desktop",
  });
  assert.deepEqual(parseLocalControlCommand("next track")?.payload, {
    kind: "system",
    id: "media_next",
  });
  assert.deepEqual(parseLocalControlCommand("lock my pc")?.payload, {
    kind: "system",
    id: "lock_screen",
  });
  assert.deepEqual(parseLocalControlCommand("put my pc to sleep")?.payload, {
    kind: "system",
    id: "sleep",
  });
});

test("parseLocalControlCommand ignores web URLs, searches, and questions", () => {
  assert.equal(parseLocalControlCommand("open youtube"), null);
  assert.equal(parseLocalControlCommand("play jazz on spotify"), null);
  assert.equal(parseLocalControlCommand("search vscode themes"), null);
  assert.equal(parseLocalControlCommand("how do i mute volume"), null);
  assert.equal(parseLocalControlCommand("what is windows terminal"), null);
  assert.equal(parseCommand("open youtube")?.url, "https://www.youtube.com");
});

test("executeLocalControlCommand reports desktop requirement cleanly outside Electron", async () => {
  const match = parseLocalControlCommand("open vs code");
  assert.ok(match);
  const res = await executeLocalControlCommand(match);
  assert.ok(res);
  assert.equal(res.tag, "Desktop · App Required");
  assert.match(res.reply, /Windows Desktop/i);
});
