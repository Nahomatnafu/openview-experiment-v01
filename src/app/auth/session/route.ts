import type { NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { handleSessionInfo } from "@/lib/auth/routes";

export function GET(request: NextRequest) {
  return handleSessionInfo(request, getSupabaseConfig());
}
