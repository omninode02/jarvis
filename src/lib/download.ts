export const GITHUB_REPO_URL = "https://github.com/omninode02/jarvis";

export const DEFAULT_WINDOWS_INSTALLER_URL = `${GITHUB_REPO_URL}/releases/download/v1.0.8/J.A.R.V.I.S.Setup.1.0.8.exe`;

const CUSTOM_DESKTOP_DOWNLOAD = import.meta.env["VITE_DESKTOP_DOWNLOAD_URL"]?.trim() || "";

/** Direct Windows .exe installer URL (with optional VITE_DESKTOP_DOWNLOAD_URL override). */
export const WINDOWS_DOWNLOAD_URL = CUSTOM_DESKTOP_DOWNLOAD || DEFAULT_WINDOWS_INSTALLER_URL;

export const HAS_DIRECT_INSTALLER = Boolean(WINDOWS_DOWNLOAD_URL);

/** Direct GitHub source archive (.zip) download containing Electron & Python sidecar files. */
export const SOURCE_ARCHIVE_URL = `${GITHUB_REPO_URL}/archive/refs/heads/main.zip`;

const CUSTOM_MOBILE_DOWNLOAD = import.meta.env["VITE_MOBILE_DOWNLOAD_URL"]?.trim() || "";

/** Dedicated Mobile Edition link (optional APK/store URL override, or /mobile PWA installer). */
export const MOBILE_DOWNLOAD_URL = CUSTOM_MOBILE_DOWNLOAD || "/mobile";

export const HAS_EXTERNAL_MOBILE_DOWNLOAD = Boolean(CUSTOM_MOBILE_DOWNLOAD);
