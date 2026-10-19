import type { NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { refreshSession } from "@/lib/supabase/proxy";

export function proxy(request: NextRequest) {
  return refreshSession(request, getSupabaseConfig());
}

export const config = {
  matcher: [
    // Everything except build assets and static files.
    "/((?!_next/static|_next/image|vendor/|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|gif|svg|ico|css|js|map|txt)$).*)",
  ],
};
