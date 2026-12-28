const { shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const GITHUB_LATEST_RELEASE_API = "https://api.github.com/repos/omninode02/jarvis/releases/latest";

function normalizeVersion(raw) {
  return String(raw || "0.0.0")
    .trim()
    .replace(/^v/i, "")
    .split(/[-+]/)[0];
}

function compareSemver(a, b) {
  const pa = normalizeVersion(a).split(".").map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

async function checkForUpdates(app) {
  const currentVersion = normalizeVersion(app.getVersion());
  try {
    const res = await fetch(GITHUB_LATEST_RELEASE_API, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "jarvis-desktop-updater",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return {
        ok: false,
        currentVersion,
        updateAvailable: false,
        error: `GitHub Releases returned HTTP ${res.status}`,
      };
    }
    const release = await res.json();
    const latestVersion = normalizeVersion(release.tag_name || release.name || currentVersion);
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const exeAsset = assets.find((a) => String(a.name || "").toLowerCase().endsWith(".exe"));
    let updateAvailable = compareSemver(latestVersion, currentVersion) > 0;
    if (!updateAvailable && app.isPackaged && exeAsset?.updated_at) {
      try {
        const remoteUpdatedMs = Date.parse(String(exeAsset.updated_at));
        const localMtimeMs = fs.statSync(process.execPath).mtimeMs;
        if (Number.isFinite(remoteUpdatedMs) && remoteUpdatedMs - localMtimeMs > 5 * 60 * 1000) {
          updateAvailable = true;
        }
      } catch {
        /* ignore local stat errors */
      }
    }

    return {
      ok: true,
      currentVersion,
      latestVersion,
      updateAvailable,
      releaseUrl: String(release.html_url || "https://github.com/omninode02/jarvis/releases"),
      downloadUrl: exeAsset ? String(exeAsset.browser_download_url || "") : "",
      assetName: exeAsset ? String(exeAsset.name || "") : "",
      releaseNotes: String(release.body || "").slice(0, 600),
    };
  } catch (err) {
    return {
      ok: false,
      currentVersion,
      updateAvailable: false,
      error: err instanceof Error ? err.message : "Could not check for updates.",
    };
  }
}

async function downloadAndInstallUpdate(app, downloadUrl, emitProgress, onBeforeLaunch) {
  if (!downloadUrl || !/^https:\/\/github\.com\//i.test(downloadUrl)) {
    return { ok: false, error: "Invalid update download URL." };
  }
  try {
    emitProgress({ status: "downloading", percent: 0 });
    const res = await fetch(downloadUrl, {
      headers: { "User-Agent": "jarvis-desktop-updater" },
      signal: AbortSignal.timeout(180_000),
    });
    if (!res.ok || !res.body) {
      throw new Error(`Download failed with HTTP ${res.status}`);
    }

    const totalBytes = Number(res.headers.get("content-length") || 0);
    const destPath = path.join(app.getPath("temp"), "J.A.R.V.I.S.Setup.latest.exe");
    const fileStream = fs.createWriteStream(destPath);
    const reader = res.body.getReader();
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        fileStream.write(Buffer.from(value));
        received += value.length;
        if (totalBytes > 0) {
          emitProgress({
            status: "downloading",
            percent: Math.min(99, Math.round((received / totalBytes) * 100)),
          });
        }
      }
    }

    await new Promise((resolve, reject) => {
      fileStream.on("finish", resolve);
      fileStream.on("error", reject);
      fileStream.end();
    });

    emitProgress({ status: "ready", percent: 100 });
    const openErr = await shell.openPath(destPath);
    if (openErr) {
      return { ok: false, error: `Downloaded to ${destPath}, but could not launch: ${openErr}` };
    }
    setTimeout(() => onBeforeLaunch?.(), 450);
    return { ok: true, path: destPath };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    emitProgress({ status: "error", percent: 0, error: message });
    return { ok: false, error: message };
  }
}

module.exports = {
  checkForUpdates,
  downloadAndInstallUpdate,
};
