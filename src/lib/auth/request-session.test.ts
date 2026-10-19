import { afterEach, describe, expect, it, vi } from "vitest";

const cookies = vi.fn(async () => ({ getAll: () => [] }));
vi.mock("next/headers", () => ({ cookies }));

describe("getVerifiedRequestSession", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    cookies.mockClear();
  });

  it("reads request cookies even when unconfigured, so auth pages are never prerendered", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const { getVerifiedRequestSession } = await import("./request-session");
    expect(await getVerifiedRequestSession()).toBeNull();
    expect(cookies).toHaveBeenCalledTimes(1);
  });

  it("uses the given Request instead of ambient cookies", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const { getVerifiedRequestSession } = await import("./request-session");
    expect(await getVerifiedRequestSession(new Request("https://app.test/", { headers: { cookie: "a=b" } }))).toBeNull();
    expect(cookies).not.toHaveBeenCalled();
  });

  it("does not let Next's dynamic-rendering signal be swallowed", async () => {
    const signal = new Error("Dynamic server usage: cookies");
    cookies.mockRejectedValueOnce(signal);
    const { getVerifiedRequestSession } = await import("./request-session");
    await expect(getVerifiedRequestSession()).rejects.toBe(signal);
  });
});
