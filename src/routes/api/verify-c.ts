import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/verify-c")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { guardApiRequest } = await import("@/lib/api-guard.server");
        const blocked = await guardApiRequest(request, { scope: "verify-c" });
        if (blocked) return blocked;

        let code: unknown;
        try {
          code = (await request.json())?.code;
        } catch {
          return Response.json({ error: "Invalid request body" }, { status: 400 });
        }
        if (typeof code !== "string" || !code.trim()) {
          return Response.json({ error: "C source code is required" }, { status: 400 });
        }
        const { verifyCCode } = await import("@/lib/c-verifier.server");
        const result = await verifyCCode(code);
        return Response.json(result, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
