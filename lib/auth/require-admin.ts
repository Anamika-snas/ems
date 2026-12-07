/**
 * lib/auth/require-admin.ts
 *
 * Server-only guard for /api/admin/* routes. The admin is the super admin:
 * it approves events, adds and removes clubs, and blocks accounts. The role
 * is read from public.users on every call, never trusted from the client.
 */

import type { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  forbidden,
  serverError,
  unauthorized,
  type ApiErrorBody,
} from "@/lib/api/response";

export type AdminUser = { id: string; email: string };

type Guard =
  | { admin: AdminUser; error?: undefined }
  | { admin?: undefined; error: NextResponse<ApiErrorBody> };

export async function requireAdmin(): Promise<Guard> {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) return { error: unauthorized("Not authenticated") };

  // select("*") on the server only: works before and after the is_active
  // column exists, and password_hash never leaves this function.
  const { data, error } = await supabaseAdmin
    .from("users")
    .select("*")
    .eq("email", email)
    .maybeSingle();

  if (error) {
    logger.error("[admin] role lookup error:", error.message);
    return { error: serverError("Could not verify admin access") };
  }
  if (!data || data.role !== "admin" || data.is_active === false) {
    return { error: forbidden("Admin access required") };
  }
  return { admin: { id: data.id, email: data.email } };
}
