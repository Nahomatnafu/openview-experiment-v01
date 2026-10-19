import type { NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { handleLogout, methodNotAllowed } from "@/lib/auth/routes";

export function POST(request: NextRequest) {
  return handleLogout(request, getSupabaseConfig());
}

// Signing out changes state, so a link or image GET must not do it.
export function GET() {
  return methodNotAllowed("POST");
}
