import { useState, type ReactNode } from "react";
import { AlertTriangle, Check, Copy, Loader2, ShieldCheck } from "lucide-react";

export type CVerifyInfo = {
  available?: boolean | undefined;
  ok: boolean;
  compiler: string;
  diagnostics: string[];
};

const TOKEN_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#(?:include|define|ifdef|ifndef|endif|pragma|if|else|elif)\b[^\n]*|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|<[A-Za-z0-9_./]+\.h>|\b(?:const|let|var|function|return|async|await|import|from|export|default|if|else|for|while|do|switch|case|break|continue|try|catch|except|finally|raise|throw|new|class|extends|interface|type|enum|implements|public|private|readonly|true|false|null|undefined|void|typeof|keyof|in|of|as|def|elif|pass|with|yield|lambda|None|True|False|int|char|float|double|long|short|unsigned|signed|struct|typedef|union|static|extern|volatile|sizeof|bool|size_t|NULL|nullptr|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|JOIN|ORDER|GROUP|BY|LIMIT)\b|\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*(?=\s*\())/g;

function highlightCode(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  TOKEN_RE.lastIndex = 0;
  while ((match = TOKEN_RE.exec(code)) !== null) {
    if (match.index > lastIndex) {
      out.push(code.slice(lastIndex, match.index));
    }
    const tok = match[0];
    let cls = "text-sky-300";
    if (
      tok.startsWith("#include") ||
      tok.startsWith("#define") ||
      tok.startsWith("#if") ||
      tok.startsWith("#endif") ||
      tok.startsWith("#pragma")
    ) {
      cls = "text-pink-300";
    } else if (tok.startsWith("//") || tok.startsWith("/*") || tok.startsWith("#")) {
      cls = "text-zinc-500 italic";
    } else if (
      tok.startsWith('"') ||
      tok.startsWith("'") ||
      tok.startsWith("`") ||
      (tok.startsWith("<") && tok.endsWith(".h>"))
    ) {
      cls = "text-emerald-300";
    } else if (/^(?:0x|\d)/.test(tok)) {
      cls = "text-amber-300";
    } else if (/^(true|false|null|undefined|None|True|False|NULL|nullptr)$/.test(tok)) {
      cls = "text-amber-200";
    } else if (
      /^(const|let|var|function|return|async|await|import|from|export|default|if|else|for|while|do|switch|case|break|continue|try|catch|except|finally|raise|throw|new|class|extends|interface|type|enum|implements|public|private|readonly|void|typeof|keyof|in|of|as|def|elif|pass|with|yield|lambda|int|char|float|double|long|short|unsigned|signed|struct|typedef|union|static|extern|volatile|sizeof|bool|size_t|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|JOIN|ORDER|GROUP|BY|LIMIT)$/.test(
        tok,
      )
    ) {
      cls = "text-violet-300";
    }
    out.push(
      <span key={key++} className={cls}>
        {tok}
      </span>,
    );
    lastIndex = TOKEN_RE.lastIndex;
  }

  if (lastIndex < code.length) {
    out.push(code.slice(lastIndex));
  }
  return out;
}

function CodeBlock({
  lang,
  code,
  serverVerified,
}: {
  lang: string;
  code: string;
  serverVerified?: CVerifyInfo | undefined;
}) {
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);
  const [manualResult, setManualResult] = useState<(CVerifyInfo & { available?: boolean }) | null>(
    null,
  );
  const isC = /^(c|c11|c99)$/i.test(lang.trim());
  const status = manualResult ?? (isC ? serverVerified : undefined);

  const copy = () => {
    void navigator.clipboard
      .writeText(code)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => {
        /* ignore clipboard rejection */
      });
  };

  const verifyC = async () => {
    if (!isC || checking) return;
    setChecking(true);
    try {
      const res = await fetch("/api/verify-c", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as CVerifyInfo & { available?: boolean };
      setManualResult(data);
    } catch {
      setManualResult({
        available: false,
        ok: false,
        compiler: "none",
        diagnostics: ["Verification request failed."],
      });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-white/10 bg-black/45">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-white/[0.03] px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[0.65rem] text-muted-foreground lowercase">
            {lang || "code"}
          </span>
          {isC && status?.ok && (
            <span
              title={status.compiler}
              className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[0.62rem] font-medium text-emerald-200"
            >
              <ShieldCheck className="size-3" />
              GCC Verified
            </span>
          )}
          {isC && status && !status.ok && status.available !== false && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[0.62rem] font-medium text-amber-200">
              <AlertTriangle className="size-3" />
              Compiler issues
            </span>
          )}
          {isC && status?.available === false && (
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[0.62rem] text-muted-foreground">
              GCC unavailable
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {isC && (
            <button
              type="button"
              onClick={() => void verifyC()}
              disabled={checking}
              aria-label="Verify C syntax with GCC"
              className="flex items-center gap-1 rounded-md border border-white/10 px-1.5 py-0.5 text-[0.65rem] text-foreground/85 transition hover:border-white/25 hover:bg-white/[0.08] disabled:opacity-50"
            >
              {checking ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <ShieldCheck className="size-3" />
              )}
              {checking ? "Checking..." : "Verify C"}
            </button>
          )}
          <button
            type="button"
            onClick={copy}
            aria-label="Copy code"
            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.65rem] text-muted-foreground transition hover:bg-white/[0.08] hover:text-foreground"
          >
            {copied ? (
              <Check className="size-3 text-[color:var(--success)]" />
            ) : (
              <Copy className="size-3" />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-foreground/95">
        <code>{highlightCode(code)}</code>
      </pre>
      {isC && status && !status.ok && status.diagnostics.length > 0 && (
        <div className="border-t border-amber-400/25 bg-amber-950/35 px-3 py-2 font-mono text-[0.7rem] leading-relaxed text-amber-100">
          <div className="mb-1 flex items-center gap-1 text-[0.65rem] font-semibold uppercase tracking-wide text-amber-200">
            <AlertTriangle className="size-3" />
            {status.compiler || "gcc"} diagnostics
          </div>
          {status.diagnostics.map((d, idx) => (
            <div key={idx} className="whitespace-pre-wrap break-words">
              {d}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Renders inline bold, italic, code spans, and safe http(s) links without raw HTML. */
function renderInline(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("`")) {
      tokens.push(
        <code
          key={key++}
          className="rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[0.82em] text-foreground"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**")) {
      tokens.push(
        <strong key={key++} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("*")) {
      tokens.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(token);
      if (linkMatch) {
        tokens.push(
          <a
            key={key++}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[color:var(--neon)] underline decoration-[color:var(--neon)]/40 underline-offset-2 transition hover:decoration-[color:var(--neon)]"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        tokens.push(token);
      }
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

function splitTableRow(line: string): string[] {
  const stripped = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return stripped.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function cellAlign(sep: string): "left" | "center" | "right" {
  const s = sep.trim();
  if (s.startsWith(":") && s.endsWith(":")) return "center";
  if (s.endsWith(":")) return "right";
  return "left";
}

function renderTextSegment(segment: string, keyPrefix: string): ReactNode[] {
  const lines = segment.split(/\r?\n/);
  const nodes: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      nodes.push(<hr key={`${keyPrefix}-hr-${i}`} className="my-2.5 border-white/10" />);
      i++;
      continue;
    }

    // Markdown table (header row + separator row)
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      lines[i + 1]!.trim().includes("|") &&
      isTableSeparator(lines[i + 1]!)
    ) {
      const headers = splitTableRow(line);
      const alignments = splitTableRow(lines[i + 1]!).map(cellAlign);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i]!.trim().includes("|") && lines[i]!.trim() !== "") {
        bodyRows.push(splitTableRow(lines[i]!));
        i++;
      }
      nodes.push(
        <div
          key={`${keyPrefix}-tbl-${i}`}
          className="my-2 overflow-x-auto rounded-xl border border-white/10 bg-black/30"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.04]">
                {headers.map((h, colIdx) => (
                  <th
                    key={colIdx}
                    style={{ textAlign: alignments[colIdx] ?? "left" }}
                    className="px-3 py-2 font-semibold text-foreground"
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-white/[0.06] last:border-b-0">
                  {headers.map((_, colIdx) => (
                    <td
                      key={colIdx}
                      style={{ textAlign: alignments[colIdx] ?? "left" }}
                      className="px-3 py-2 text-foreground/90"
                    >
                      {renderInline(row[colIdx] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Headings
    const heading = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (heading) {
      const level = heading[1]!.length;
      const cls =
        level === 1
          ? "mt-2 mb-1 font-display text-base font-semibold text-foreground"
          : level === 2
            ? "mt-2 mb-1 font-display text-sm font-semibold text-foreground"
            : "mt-1.5 mb-0.5 text-sm font-semibold text-foreground/95";
      nodes.push(
        <p key={`${keyPrefix}-h-${i}`} className={cls}>
          {renderInline(heading[2]!)}
        </p>,
      );
      i++;
      continue;
    }

    // Blockquotes
    if (trimmed.startsWith("> ")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith("> ")) {
        quoteLines.push(lines[i]!.trim().slice(2));
        i++;
      }
      nodes.push(
        <blockquote
          key={`${keyPrefix}-q-${i}`}
          className="my-1.5 border-l-2 border-[color:var(--neon)]/60 pl-3 text-muted-foreground"
        >
          {renderInline(quoteLines.join(" "))}
        </blockquote>,
      );
      continue;
    }

    // Unordered list (-, *, •)
    if (/^([-*•])\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^([-*•])\s+/.test(lines[i]!.trim())) {
        items.push(lines[i]!.trim().replace(/^[-*•]\s+/, ""));
        i++;
      }
      nodes.push(
        <ul
          key={`${keyPrefix}-ul-${i}`}
          className="my-1.5 list-disc space-y-1 pl-4 marker:text-[color:var(--neon)]"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i]!.trim())) {
        items.push(lines[i]!.trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      nodes.push(
        <ol
          key={`${keyPrefix}-ol-${i}`}
          className="my-1.5 list-decimal space-y-1 pl-5 marker:text-muted-foreground"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph (coalesce contiguous plain lines)
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i]!.trim() !== "" &&
      !/^(-{3,}|\*{3,})$/.test(lines[i]!.trim()) &&
      !/^(#{1,3})\s+/.test(lines[i]!.trim()) &&
      !lines[i]!.trim().startsWith("> ") &&
      !/^([-*•]|\d+\.)\s+/.test(lines[i]!.trim()) &&
      !(
        lines[i]!.trim().includes("|") &&
        i + 1 < lines.length &&
        lines[i + 1]!.trim().includes("|") &&
        isTableSeparator(lines[i + 1]!)
      )
    ) {
      para.push(lines[i]!);
      i++;
    }
    nodes.push(
      <p key={`${keyPrefix}-p-${i}`} className="my-1 first:mt-0 last:mb-0">
        {renderInline(para.join("\n"))}
      </p>,
    );
  }

  return nodes;
}

/** Lightweight, XSS-safe Markdown renderer with tables and syntax-highlighted code blocks. */
export function MarkdownContent({
  content,
  verified,
}: {
  content: string;
  verified?: CVerifyInfo | undefined;
}) {
  const parts = content.split(/```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g);
  const blocks: ReactNode[] = [];
  let usedServerVerify = false;

  for (let i = 0; i < parts.length; i += 3) {
    const text = parts[i];
    if (text) {
      blocks.push(...renderTextSegment(text, `t-${i}`));
    }
    const lang = parts[i + 1];
    const code = parts[i + 2];
    if (code !== undefined) {
      const isC = /^(c|c11|c99)$/i.test((lang ?? "").trim());
      const attachServer = isC && !usedServerVerify ? verified : undefined;
      if (isC) usedServerVerify = true;
      blocks.push(
        <CodeBlock
          key={`code-${i}`}
          lang={lang ?? ""}
          code={code.replace(/\n$/, "")}
          serverVerified={attachServer}
        />,
      );
    }
  }

  return <div className="space-y-1 whitespace-pre-wrap break-words">{blocks}</div>;
}
