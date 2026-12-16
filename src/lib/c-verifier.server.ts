import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type CVerifyResult = {
  available: boolean;
  ok: boolean;
  compiler: string;
  diagnostics: string[];
};

/** Extracts the first fenced C code block (`c` or `c11`) from a markdown reply. */
export function extractFirstCBlock(markdown: string): string | null {
  const match = /```(?:c|c11|c99)\r?\n([\s\S]*?)```/i.exec(markdown);
  return match?.[1]?.trim() || null;
}

/** Replaces the first fenced C code block in a markdown reply. */
export function replaceFirstCBlock(markdown: string, nextCode: string): string {
  return markdown.replace(
    /```(?:c|c11|c99)\r?\n[\s\S]*?```/i,
    `\`\`\`c\n${nextCode.trim()}\n\`\`\``,
  );
}

/**
 * Verifies C code using local `gcc` (`-std=c11 -Wall -Wextra -Werror -fsyntax-only`).
 * Does not link or execute code. Gracefully reports `available: false` if `gcc` is missing.
 */
export async function verifyCCode(code: string): Promise<CVerifyResult> {
  if ((execFile as { __unenv__?: boolean }).__unenv__) {
    return { available: false, ok: false, compiler: "none", diagnostics: [] };
  }

  const source = code.trim();
  if (!source) {
    return { available: true, ok: false, compiler: "gcc", diagnostics: ["Empty C source."] };
  }

  let dir: string | null = null;
  try {
    dir = await mkdtemp(path.join(os.tmpdir(), "jarvis-c-"));
    const file = path.join(dir, "check.c");
    await writeFile(file, `${source}\n`, "utf8");

    try {
      await execFileAsync(
        "gcc",
        ["-std=c11", "-Wall", "-Wextra", "-Werror", "-fsyntax-only", file],
        { timeout: 6000, windowsHide: true },
      );
      return {
        available: true,
        ok: true,
        compiler: "gcc -std=c11 -Wall -Wextra -Werror",
        diagnostics: [],
      };
    } catch (err) {
      const e = err as { code?: string; stderr?: string; stdout?: string; message?: string };
      if (
        e.code === "ENOENT" ||
        e.message?.includes("[unenv]") ||
        e.message?.includes("is not implemented")
      ) {
        return { available: false, ok: false, compiler: "none", diagnostics: [] };
      }
      const raw = (e.stderr || e.stdout || e.message || "Compilation failed").trim();
      const cleaned = raw
        .split(/\r?\n/)
        .map((line) => line.split(file).join("main.c"))
        .filter(Boolean)
        .slice(0, 12);
      return {
        available: true,
        ok: false,
        compiler: "gcc -std=c11 -Wall -Wextra -Werror",
        diagnostics: cleaned.length ? cleaned : ["Compilation failed."],
      };
    }
  } catch {
    return { available: false, ok: false, compiler: "none", diagnostics: [] };
  } finally {
    if (dir) {
      await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
