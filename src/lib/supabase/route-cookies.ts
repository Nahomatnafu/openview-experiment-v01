import type { NextRequest, NextResponse } from "next/server";
import type { CookieAdapter } from "./clients";
import { authStorageKey, type SupabaseConfig } from "./config";
import { authCookieOptions } from "./clients";

/** Route handlers: read from the request, write to the given response. */
export function routeCookies(request: NextRequest, response: () => NextResponse): CookieAdapter {
  return {
    getAll: () => request.cookies.getAll(),
    setAll(list, headers) {
      const target = response();
      for (const { name, value, options } of list) target.cookies.set(name, value, options);
      for (const [key, value] of Object.entries(headers)) target.headers.set(key, value);
    },
  };
}

/** Expire every auth cookie chunk the browser sent, whatever the SDK did. */
export function expireAuthCookies(request: NextRequest, response: NextResponse, config: SupabaseConfig) {
  const key = authStorageKey(config);
  for (const { name } of request.cookies.getAll()) {
    if (name === key || name.startsWith(`${key}.`) || name === `${key}-code-verifier`)
      response.cookies.set(name, "", { ...authCookieOptions, maxAge: 0 });
  }
}
