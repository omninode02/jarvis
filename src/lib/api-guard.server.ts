type RateLimitBindingName = "AI_RATE_LIMITER" | "LIVE_RATE_LIMITER";

type RateLimiterBinding = {
  limit(options: { key: string; delta?: number }): Promise<{ success: boolean }>;
};

type WorkerEnv = Partial<Record<RateLimitBindingName, RateLimiterBinding>>;

type NitroRuntimeRequest = Request & {
  runtime?: {
    cloudflare?: {
      env?: WorkerEnv;
    };
  };
};

export type ApiGuardOptions = {
  scope: string;
  binding?: RateLimitBindingName | undefined;
  allowMissingOrigin?: boolean | undefined;
  json?: boolean | undefined;
};

function getWorkerEnv(request: Request): WorkerEnv | undefined {
  const reqEnv = (request as NitroRuntimeRequest).runtime?.cloudflare?.env;
  if (reqEnv) return reqEnv;
  // Nitro's cloudflare-module handler populates globalThis.__env__ per request.
  return (globalThis as { __env__?: WorkerEnv }).__env__;
}

function getClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return "anonymous";
}

function guardErrorResponse(
  message: string,
  status: number,
  json: boolean,
  retryAfter?: string,
): Response {
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (retryAfter) headers["Retry-After"] = retryAfter;
  if (json) {
    return Response.json({ error: message }, { status, headers });
  }
  return new Response(message, { status, headers });
}

/** Rejects cross-origin browser requests while allowing same-origin and non-browser API calls unless configured otherwise. */
export function validateRequestOrigin(
  request: Request,
  options: {
    allowMissingOrigin?: boolean | undefined;
    json?: boolean | undefined;
    errorMessage?: string | undefined;
  } = {},
): Response | null {
  const json = options.json ?? true;
  const message = options.errorMessage ?? "Cross-origin request rejected";
  const origin = request.headers.get("origin");
  if (origin !== null) {
    if (origin !== new URL(request.url).origin) {
      return guardErrorResponse(message, 403, json);
    }
    return null;
  }
  if (options.allowMissingOrigin === false) {
    return guardErrorResponse(message, 403, json);
  }
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return guardErrorResponse(message, 403, json);
  }
  return null;
}

/** Enforces the configured Cloudflare Workers Rate Limiting binding for the given endpoint scope and client IP. */
export async function enforceRateLimit(
  request: Request,
  options: {
    scope: string;
    binding?: RateLimitBindingName | undefined;
    json?: boolean | undefined;
  },
): Promise<Response | null> {
  const bindingName = options.binding ?? "AI_RATE_LIMITER";
  const limiter = getWorkerEnv(request)?.[bindingName];
  if (!limiter) return null;

  const key = `${options.scope}:${getClientIp(request)}`;
  const { success } = await limiter.limit({ key });
  if (success) return null;

  return guardErrorResponse(
    "Too many requests. Please wait a moment and try again.",
    429,
    options.json ?? true,
    "60",
  );
}

/** Runs origin validation followed by Workers rate limiting for an API route. */
export async function guardApiRequest(
  request: Request,
  options: ApiGuardOptions,
): Promise<Response | null> {
  const originRejected = validateRequestOrigin(request, {
    allowMissingOrigin: options.allowMissingOrigin,
    json: options.json,
  });
  if (originRejected) return originRejected;
  return enforceRateLimit(request, {
    scope: options.scope,
    binding: options.binding,
    json: options.json,
  });
}
