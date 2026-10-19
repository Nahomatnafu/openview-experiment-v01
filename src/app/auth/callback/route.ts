import type { NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { handleCodeCallback } from "@/lib/auth/routes";

export function GET(request: NextRequest) {
  return handleCodeCallback(request, getSupabaseConfig());
}
