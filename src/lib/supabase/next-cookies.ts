import { cookies } from "next/headers";
import type { CookieAdapter } from "./clients";

/** For Server Actions only, where Next allows writing cookies. */
export async function actionCookies(): Promise<CookieAdapter> {
  const store = await cookies();
  return {
    getAll: () => store.getAll(),
    setAll(list) {
      for (const { name, value, options } of list) store.set(name, value, options);
    },
  };
}

/** For Server Components: reads only. Refreshing belongs to the proxy. */
export async function readOnlyCookies(): Promise<CookieAdapter> {
  const store = await cookies();
  return {
    getAll: () => store.getAll(),
    setAll() {
      // Server Components cannot set cookies; the proxy already refreshed.
    },
  };
}
