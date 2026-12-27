const VISITOR_DATA_PATTERN = /Cg[s-v][A-Za-z0-9_-]{20,}(?:%3D|=){0,2}/;
const SESSION_TTL_MS = 5.5 * 60 * 60 * 1000;

let cachedVisitorData: string | null = null;
let expiresAt = 0;
let pending: Promise<string> | null = null;

function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function parseVisitorData(swJsData: string): string | null {
  try {
    const body = swJsData.startsWith(")]}'")
      ? swJsData.slice(swJsData.indexOf("\n") + 1)
      : swJsData;
    const value = asArray(
      asArray(asArray(asArray(asArray(JSON.parse(body))[0])[2])[0])[0],
    )[13];
    if (typeof value === "string" && VISITOR_DATA_PATTERN.test(value)) {
      return value;
    }
  } catch {
    // Fallback to regex scan below
  }
  return swJsData.match(VISITOR_DATA_PATTERN)?.[0] ?? null;
}

export function resetVisitorData(): void {
  cachedVisitorData = null;
  expiresAt = 0;
}

export async function getVisitorData(): Promise<string> {
  if (cachedVisitorData && Date.now() < expiresAt) return cachedVisitorData;
  if (pending) return pending;

  pending = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch("https://www.youtube.com/sw.js_data", {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
        },
        signal: controller.signal,
      });
      if (!res.ok) return cachedVisitorData ?? "";
      const text = await res.text();
      const parsed = parseVisitorData(text);
      if (parsed) {
        cachedVisitorData = parsed;
        expiresAt = Date.now() + SESSION_TTL_MS;
        return parsed;
      }
      return cachedVisitorData ?? "";
    } catch {
      return cachedVisitorData ?? "";
    } finally {
      clearTimeout(timer);
      pending = null;
    }
  })();

  return pending;
}
