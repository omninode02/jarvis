export const GITHUB_REPO_URL = "https://github.com/omninode02/jarvis";

const CUSTOM_DESKTOP_DOWNLOAD = import.meta.env["VITE_DESKTOP_DOWNLOAD_URL"]?.trim() || "";

/**
 * Primary Windows desktop download URL. Uses VITE_DESKTOP_DOWNLOAD_URL when configured
 * for a direct .exe binary, otherwise links cleanly to the project's GitHub Releases page.
 */
export const WINDOWS_DOWNLOAD_URL = CUSTOM_DESKTOP_DOWNLOAD || `${GITHUB_REPO_URL}/releases`;

export const HAS_DIRECT_INSTALLER = Boolean(CUSTOM_DESKTOP_DOWNLOAD);

/** Direct GitHub source archive (.zip) download containing Electron & Python sidecar files. */
export const SOURCE_ARCHIVE_URL = `${GITHUB_REPO_URL}/archive/refs/heads/main.zip`;
