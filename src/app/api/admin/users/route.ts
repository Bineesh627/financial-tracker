import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Creating logins needs the service-role key, which must never reach the browser.
// This route runs on the server only and checks the caller is an Owner/Admin first.

export const dynamic = "force-dynamic";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  if (!url || !anon) return fail("Supabase is not configured.", 400);
  if (!service) return fail("SUPABASE_SERVICE_ROLE_KEY is not set on the server. Add it to .env.local (or your host's environment variables) and restart.", 500);

  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return fail("Not signed in.", 401);

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  if (whoErr || !who.user?.email) return fail("Your session has expired. Sign in again.", 401);

  // only Owner/Admin may do this (an empty app_users table means the first user is the Owner)
  const { data: users, error: usersErr } = await admin.from("app_users").select("email, role, active");
  if (usersErr) return fail(usersErr.message, 500);
  const me = users.find((u) => u.email.toLowerCase() === who.user!.email!.toLowerCase());
  const role = me?.active === false ? "Viewer" : me?.role ?? (users.length === 0 ? "Owner" : "Viewer");
  if (role !== "Owner" && role !== "Admin") return fail("Only owners and admins can manage logins.", 403);

  let body: { action?: string; email?: string; password?: string };
  try { body = await req.json(); } catch { return fail("Invalid request.", 400); }
  const email = body.email?.trim().toLowerCase();
  const password = body.password ?? "";
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) return fail("Enter a valid email.", 400);
  if (password.length < 8) return fail("Password must be at least 8 characters.", 400);

  if (body.action === "create") {
    const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) return fail(error.message, 400);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "set-password") {
    let id: string | undefined;
    for (let page = 1; page <= 20 && !id; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
      if (error) return fail(error.message, 500);
      id = data.users.find((u) => u.email?.toLowerCase() === email)?.id;
      if (data.users.length < 200) break;
    }
    if (id) {
      const { error } = await admin.auth.admin.updateUserById(id, { password });
      if (error) return fail(error.message, 400);
    } else {
      // listed in the app but has no login yet: create it
      const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) return fail(error.message, 400);
    }
    return NextResponse.json({ ok: true });
  }

  return fail("Unknown action.", 400);
}
