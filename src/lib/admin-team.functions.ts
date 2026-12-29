import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const KNOWN_OWNER_EMAILS = [
  "hr152830@gmail.com",
  "info@sarvodayaadhyeta.in",
];

async function verifyAdminCaller(context: { userId: string; supabase: any }) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  let isAuthorized = false;
  let callerEmail = "";

  try {
    const { data: isAdminRpc } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (isAdminRpc) isAuthorized = true;
  } catch {
    // ignore
  }

  if (!isAuthorized) {
    const { data: roleRow } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (roleRow) isAuthorized = true;
  }

  try {
    const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    callerEmail = (authUser.user?.email ?? "").toLowerCase().trim();
    if (callerEmail && KNOWN_OWNER_EMAILS.includes(callerEmail)) {
      isAuthorized = true;
    }
  } catch {
    // ignore
  }

  if (!isAuthorized) {
    throw new Error("Unauthorized: Only administrators can manage team roles.");
  }

  return { supabaseAdmin, callerEmail };
}

export const getMyAdminStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: roles } = await (supabaseAdmin.from("user_roles") as any)
      .select("role, created_at")
      .eq("user_id", context.userId);

    const roleList = (roles ?? []).map((r: any) => String(r.role));
    let isAdmin = roleList.includes("admin");
    const isTeacher = roleList.includes("teacher");

    let isOwner = false;
    try {
      const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(context.userId);
      const callerEmail = (authUser.user?.email ?? "").toLowerCase().trim();
      const envOwners = (process.env.OWNER_EMAILS || "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
      if (callerEmail && (KNOWN_OWNER_EMAILS.includes(callerEmail) || envOwners.includes(callerEmail))) {
        isOwner = true;
        isAdmin = true;
      }
    } catch {
      // ignore
    }

    if (isAdmin && !isOwner) {
      const { data: earliestAdmin } = await (supabaseAdmin.from("user_roles") as any)
        .select("user_id")
        .eq("role", "admin")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (earliestAdmin && earliestAdmin.user_id === context.userId) {
        isOwner = true;
      }
    }

    return {
      userId: context.userId,
      isAdmin,
      isTeacher,
      isOwner,
    };
  });

async function listAllAuthUsers(supabaseAdmin: any) {
  const allUsers: any[] = [];
  let page = 1;
  while (page <= 25) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const batch = data?.users ?? [];
    allUsers.push(...batch);
    if (batch.length < 200) break;
    page += 1;
  }
  return allUsers;
}

const appointSchema = z
  .object({
    identifier: z.string().min(1, "Enter an email, phone number, name, or User ID"),
  })
  .strict();

const revokeSchema = z
  .object({
    role_id: z.string().uuid().optional(),
    user_id: z.string().uuid(),
  })
  .strict();

const searchSchema = z
  .object({
    query: z.string().optional().default(""),
  })
  .strict();

const toggleSchema = z
  .object({
    user_id: z.string().uuid("Invalid user ID"),
    make_admin: z.boolean(),
  })
  .strict();

export const listAdminTeam = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await verifyAdminCaller(context);

    const { data: roles, error } = await supabaseAdmin
      .from("user_roles")
      .select("id, user_id, role, created_at")
      .eq("role", "admin")
      .order("created_at", { ascending: true });

    if (error) throw new Error(error.message);

    const userIds = [...new Set((roles ?? []).map((r: any) => r.user_id))];
    const [{ data: profiles }, authUsers] = await Promise.all([
      userIds.length > 0
        ? supabaseAdmin.from("profiles").select("id, full_name, phone").in("id", userIds)
        : Promise.resolve({ data: [] as any[] }),
      listAllAuthUsers(supabaseAdmin),
    ]);

    const profileMap = new Map((profiles ?? []).map((p: any) => [p.id, p]));
    const authMap = new Map(authUsers.map((u: any) => [u.id, u]));

    return (roles ?? []).map((r: any) => {
      const prof = profileMap.get(r.user_id);
      const authUser = authMap.get(r.user_id);
      const email = authUser?.email ?? "";
      const name = prof?.full_name || authUser?.user_metadata?.full_name || "";
      const phone = prof?.phone || authUser?.phone || "";
      const displayLabel = name
        ? email
          ? `${name} (${email})`
          : name
        : email || phone || `Admin (${String(r.user_id).slice(0, 8)}...)`;

      return {
        id: r.id,
        user_id: r.user_id,
        created_at: r.created_at,
        name,
        email,
        phone,
        display_label: displayLabel,
      };
    });
  });

export const searchUsersForAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => searchSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await verifyAdminCaller(context);

    const q = (data.query ?? "").trim().toLowerCase();
    const digits = q.replace(/\D/g, "");

    const [authUsers, { data: profiles }, { data: adminRoles }] = await Promise.all([
      listAllAuthUsers(supabaseAdmin),
      supabaseAdmin.from("profiles").select("id, full_name, phone"),
      supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin"),
    ]);

    const adminIds = new Set((adminRoles ?? []).map((r: any) => r.user_id));
    const profileMap = new Map((profiles ?? []).map((p: any) => [p.id, p]));

    const combined = authUsers.map((u: any) => {
      const prof = profileMap.get(u.id);
      return {
        id: u.id as string,
        email: (u.email ?? "") as string,
        full_name: (prof?.full_name || u.user_metadata?.full_name || "Unnamed User") as string,
        phone: (prof?.phone || u.phone || "") as string,
        is_admin: adminIds.has(u.id),
      };
    });

    const filtered = q
      ? combined.filter((u) => {
          if (u.id.toLowerCase() === q) return true;
          if (u.email.toLowerCase().includes(q)) return true;
          if (u.full_name.toLowerCase().includes(q)) return true;
          if (digits && u.phone.replace(/\D/g, "").includes(digits)) return true;
          return false;
        })
      : combined;

    return filtered.slice(0, 15);
  });

export const appointAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => appointSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await verifyAdminCaller(context);

    const raw = data.identifier.trim();
    const lower = raw.toLowerCase();
    const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw);
    const digits = raw.replace(/\D/g, "");
    const last10 = digits.length >= 10 ? digits.slice(-10) : "";

    let targetUserId: string | null = null;
    let resolvedLabel = raw;

    if (isUUID) {
      const { data: authRes, error: authErr } = await supabaseAdmin.auth.admin.getUserById(raw);
      if (authErr || !authRes?.user) {
        throw new Error(`No registered user found with User ID "${raw}". Please check the UUID or search by Email / Phone.`);
      }
      targetUserId = authRes.user.id;
      resolvedLabel = authRes.user.email || raw;
    } else {
      const [authUsers, { data: profiles }] = await Promise.all([
        listAllAuthUsers(supabaseAdmin),
        supabaseAdmin.from("profiles").select("id, full_name, phone"),
      ]);

      // 1. Exact email match in auth.users
      let matchedAuth = authUsers.find((u: any) => (u.email ?? "").toLowerCase() === lower);

      // 2. Phone match in profiles or auth.users (supports 10-digit, +91, spaces)
      if (!matchedAuth && (last10 || digits.length >= 6)) {
        const needle = last10 || digits;
        const profByPhone = (profiles ?? []).find((p: any) =>
          (p.phone ?? "").replace(/\D/g, "").endsWith(needle),
        );
        if (profByPhone) {
          targetUserId = profByPhone.id;
          const aUser = authUsers.find((u: any) => u.id === profByPhone.id);
          resolvedLabel = profByPhone.full_name || aUser?.email || profByPhone.phone || raw;
        } else {
          matchedAuth = authUsers.find((u: any) => (u.phone ?? "").replace(/\D/g, "").endsWith(needle));
        }
      }

      // 3. Exact or case-insensitive name match in profiles / auth metadata
      if (!targetUserId && !matchedAuth) {
        const profByName = (profiles ?? []).find((p: any) => (p.full_name ?? "").trim().toLowerCase() === lower);
        if (profByName) {
          targetUserId = profByName.id;
          resolvedLabel = profByName.full_name || raw;
        } else {
          matchedAuth = authUsers.find(
            (u: any) => (u.user_metadata?.full_name ?? "").trim().toLowerCase() === lower,
          );
        }
      }

      if (!targetUserId && matchedAuth) {
        targetUserId = matchedAuth.id;
        resolvedLabel = matchedAuth.user_metadata?.full_name || matchedAuth.email || raw;
      }
    }

    if (!targetUserId) {
      throw new Error(
        `No registered user found matching "${raw}". Make sure they have signed up, or pick them from the search suggestions below.`,
      );
    }

    // Check if already an admin (avoid duplicate key errors)
    const { data: existing } = await supabaseAdmin
      .from("user_roles")
      .select("id")
      .eq("user_id", targetUserId)
      .eq("role", "admin")
      .maybeSingle();

    if (existing) {
      return { ok: true, already_admin: true, user_id: targetUserId, label: resolvedLabel };
    }

    const { error: insertErr } = await supabaseAdmin.from("user_roles").insert({
      user_id: targetUserId,
      role: "admin",
    });
    if (insertErr) throw new Error(insertErr.message);

    return { ok: true, already_admin: false, user_id: targetUserId, label: resolvedLabel };
  });

export const revokeAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => revokeSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await verifyAdminCaller(context);

    if (data.user_id === context.userId) {
      throw new Error("You cannot revoke your own owner/admin role.");
    }

    const envOwners = (process.env.OWNER_EMAILS || "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    const { data: authTarget } = await supabaseAdmin.auth.admin.getUserById(data.user_id);
    const targetEmail = (authTarget?.user?.email ?? "").toLowerCase().trim();
    if (targetEmail && (KNOWN_OWNER_EMAILS.includes(targetEmail) || envOwners.includes(targetEmail))) {
      throw new Error("Primary founder/owner admin access cannot be revoked.");
    }

    const query = data.role_id
      ? supabaseAdmin.from("user_roles").delete().eq("id", data.role_id)
      : supabaseAdmin.from("user_roles").delete().eq("user_id", data.user_id).eq("role", "admin");

    const { error } = await query;
    if (error) throw new Error(error.message);

    return { ok: true };
  });

export const toggleUserAdminRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => toggleSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await verifyAdminCaller(context);

    if (!data.make_admin) {
      if (data.user_id === context.userId) {
        throw new Error("You cannot revoke your own admin role.");
      }
      const envOwners = (process.env.OWNER_EMAILS || "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
      const { data: authTarget } = await supabaseAdmin.auth.admin.getUserById(data.user_id);
      const targetEmail = (authTarget?.user?.email ?? "").toLowerCase().trim();
      if (targetEmail && (KNOWN_OWNER_EMAILS.includes(targetEmail) || envOwners.includes(targetEmail))) {
        throw new Error("Primary founder/owner admin access cannot be revoked.");
      }
    }

    if (data.make_admin) {
      const { data: existing } = await supabaseAdmin
        .from("user_roles")
        .select("id")
        .eq("user_id", data.user_id)
        .eq("role", "admin")
        .maybeSingle();

      if (!existing) {
        const { error } = await supabaseAdmin.from("user_roles").insert({
          user_id: data.user_id,
          role: "admin",
        });
        if (error) throw new Error(error.message);
      }
    } else {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", data.user_id)
        .eq("role", "admin");
      if (error) throw new Error(error.message);
    }

    return { ok: true };
  });
