import type { HarnessConfig } from "./config.js";

export type FetchFn = typeof fetch;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export class HarnessApiClient {
  private readonly baseUrl: string;
  private readonly pat: string;
  private readonly fetchImpl: FetchFn;
  private readonly timeoutMs: number;

  constructor(
    config: HarnessConfig,
    fetchImpl: FetchFn = fetch,
    timeoutMs = 30_000
  ) {
    if (!config.pat) {
      throw new Error(
        "PAT tidak ditemukan. Set HARNESBOARD_PAT atau isi field 'pat' di harnesboard.config.json."
      );
    }
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.pat = config.pat;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;

    try {
      const parsed = new URL(this.baseUrl);
      if (
        parsed.protocol === "http:" &&
        !LOCAL_HOSTS.has(parsed.hostname.toLowerCase())
      ) {
        console.warn(
          "[WARN] Menggunakan HTTP non-TLS untuk host produksi/remote. Gunakan HTTPS agar PAT tidak terekspos."
        );
      }
    } catch {
      // Abaikan URL relatif / custom dalam pengujian
    }
  }

  async request<T>(
    endpoint: string,
    options: { method?: string; body?: unknown } = {}
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const res = await this.fetchImpl(url, {
      method: options.method ?? "GET",
      headers: {
        Authorization: `Bearer ${this.pat}`,
        ...(options.body !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
      },
      ...(options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      const rawText = (await res.text()).replace(/\s+/g, " ").trim().slice(0, 300);
      throw new Error(
        `API ${res.status} (${res.statusText || "NON_JSON"}): Respons bukan JSON — ${rawText || "(kosong)"}`
      );
    }

    const json = (await res.json()) as {
      data?: T;
      error?: string;
      code?: string;
    };

    if (!res.ok || json.data === undefined) {
      throw new Error(
        `API ${res.status} (${json.code ?? "ERROR"}): ${json.error ?? res.statusText}`
      );
    }

    return json.data;
  }
}
