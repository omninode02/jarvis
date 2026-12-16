const test = require("node:test");
const assert = require("node:assert/strict");
const {
  executeLocalAction,
  listLocalControlCapabilities,
} = require("../electron/local-control.cjs");

test("listLocalControlCapabilities exposes structured allowlists", () => {
  const caps = listLocalControlCapabilities();
  assert.ok(Array.isArray(caps.apps));
  assert.ok(caps.apps.some((a) => a.id === "vscode"));
  assert.ok(caps.folders.some((f) => f.id === "downloads"));
  assert.ok(caps.system.includes("volume_mute"));
  assert.ok(caps.system.includes("shutdown"));
});

test("executeLocalAction rejects unknown app, folder, system ids, and malformed payloads", async () => {
  const deps = {
    app: { getPath: () => "C:\\Users\\Test\\Downloads" },
    shell: { openPath: async () => "", openExternal: async () => {} },
    dialog: { showMessageBox: async () => ({ response: 1 }) },
    getMainWindow: () => null,
  };

  if (process.platform === "win32") {
    const badApp = await executeLocalAction({ kind: "app", id: "powershell -c calc" }, deps);
    assert.equal(badApp.ok, false);
    assert.match(badApp.reply, /Unknown desktop app/i);

    const badFolder = await executeLocalAction({ kind: "folder", id: "system32" }, deps);
    assert.equal(badFolder.ok, false);
    assert.match(badFolder.reply, /Unknown Windows folder/i);

    const badSystem = await executeLocalAction({ kind: "system", id: "format_c" }, deps);
    assert.equal(badSystem.ok, false);
    assert.match(badSystem.reply, /Unsupported system action/i);
  }

  const badKind = await executeLocalAction({ kind: "shell", id: "whoami" }, deps);
  assert.equal(badKind.ok, false);

  const nullPayload = await executeLocalAction(null, deps);
  assert.equal(nullPayload.ok, false);
});

test("executeLocalAction opens allowlisted folder via Electron shell.openPath", async () => {
  if (process.platform !== "win32") return;
  let openedPath = null;
  const deps = {
    app: {
      getPath: (name) => (name === "downloads" ? "C:\\Users\\Test\\Downloads" : ""),
    },
    shell: {
      openPath: async (p) => {
        openedPath = p;
        return "";
      },
      openExternal: async () => {},
    },
    dialog: { showMessageBox: async () => ({ response: 1 }) },
    getMainWindow: () => null,
  };

  const res = await executeLocalAction({ kind: "folder", id: "downloads" }, deps);
  assert.equal(res.ok, true);
  assert.equal(openedPath, "C:\\Users\\Test\\Downloads");
});

test("power actions require confirmation and cancel safely when user picks Cancel", async () => {
  if (process.platform !== "win32") return;
  let prompted = false;
  const deps = {
    app: { getPath: () => "" },
    shell: { openPath: async () => "", openExternal: async () => {} },
    dialog: {
      showMessageBox: async () => {
        prompted = true;
        return { response: 1 };
      },
    },
    getMainWindow: () => null,
  };

  for (const id of ["sleep", "restart", "shutdown"]) {
    prompted = false;
    const res = await executeLocalAction({ kind: "system", id }, deps);
    assert.equal(prompted, true);
    assert.equal(res.ok, false);
    assert.equal(res.cancelled, true);
  }
});
