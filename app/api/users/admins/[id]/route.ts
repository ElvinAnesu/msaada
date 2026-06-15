import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuth, apiError, apiSuccess, zodFirstError } from "@/lib/api-helpers";
import { updateAdminSchema, setPasswordSchema } from "@/lib/validations/schemas";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireAuth(["admin"]);
  if (auth instanceof Response) return auth;

  const { id } = await context.params;
  const supabase = createAdminClient();

  const { data: admin, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .eq("role", "admin")
    .single();

  if (error || !admin) return apiError("Admin not found", 404);

  const body = await request.json();
  const { action } = body;

  if (action === "deactivate") {
    if (id === auth.user.id) return apiError("Cannot deactivate your own account");

    const { data: updated, error: updateError } = await supabase
      .from("profiles")
      .update({ active: false })
      .eq("id", id)
      .select()
      .single();

    if (updateError) return apiError(updateError.message);
    return apiSuccess({ admin: updated });
  }

  if (action === "reactivate") {
    const { data: updated, error: updateError } = await supabase
      .from("profiles")
      .update({ active: true })
      .eq("id", id)
      .select()
      .single();

    if (updateError) return apiError(updateError.message);
    return apiSuccess({ admin: updated });
  }

  if (action === "set-password") {
    const parsed = setPasswordSchema.safeParse(body);
    if (!parsed.success) return apiError(zodFirstError(parsed.error));

    const { error: pwError } = await supabase.auth.admin.updateUserById(id, {
      password: parsed.data.password,
    });

    if (pwError) return apiError(pwError.message);
    return apiSuccess({ message: "Password updated" });
  }

  if (action === "update") {
    const parsed = updateAdminSchema.safeParse(body);
    if (!parsed.success) return apiError(zodFirstError(parsed.error));

    const { username, full_name, email, phone } = parsed.data;

    if (username !== admin.username) {
      const { data: existing } = await supabase
        .from("profiles")
        .select("id")
        .eq("username", username)
        .maybeSingle();

      if (existing) return apiError("Username already taken");
    }

    const { data: updated, error: updateError } = await supabase
      .from("profiles")
      .update({ username, full_name, email, phone })
      .eq("id", id)
      .select()
      .single();

    if (updateError) return apiError(updateError.message);

    if (email !== admin.email) {
      await supabase.auth.admin.updateUserById(id, { email });
    }

    return apiSuccess({ admin: updated });
  }

  return apiError("Invalid action", 400);
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const auth = await requireAuth(["admin"]);
  if (auth instanceof Response) return auth;

  const { id } = await context.params;

  if (id === auth.user.id) return apiError("Cannot delete your own account");

  const supabase = createAdminClient();

  const { data: admin, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", id)
    .eq("role", "admin")
    .single();

  if (error || !admin) return apiError("Admin not found", 404);

  const { error: deleteError } = await supabase.auth.admin.deleteUser(id);
  if (deleteError) return apiError(deleteError.message);

  return apiSuccess({ message: "Admin deleted" });
}
