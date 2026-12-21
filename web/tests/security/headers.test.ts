import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

describe("Next.js Production Config & HTTP Security Headers", () => {
  it("mengaktifkan output standalone dan menonaktifkan X-Powered-By", () => {
    expect(nextConfig.output).toBe("standalone");
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(nextConfig.reactStrictMode).toBe(true);
  });

  it("mendefinisikan seluruh HTTP security headers & CSP pada route /(.*)", async () => {
    expect(nextConfig.headers).toBeDefined();
    const rules = (await nextConfig.headers?.()) ?? [];
    const rootRule = rules.find((r) => r.source === "/(.*)");
    expect(rootRule).toBeDefined();

    const headerMap = new Map(
      (rootRule?.headers ?? []).map((h) => [h.key.toLowerCase(), h.value])
    );

    expect(headerMap.get("x-content-type-options")).toBe("nosniff");
    expect(headerMap.get("x-frame-options")).toBe("DENY");
    expect(headerMap.get("referrer-policy")).toBe(
      "strict-origin-when-cross-origin"
    );
    expect(headerMap.get("permissions-policy")).toContain("camera=()");
    const csp = headerMap.get("content-security-policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });
});
