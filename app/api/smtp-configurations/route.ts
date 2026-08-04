import { NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, apiSuccess, requireAuth, zodFirstError } from "@/lib/api-helpers";

const smtpConfigurationSchema = z.object({
  smtp_host: z.string().trim().min(1, "SMTP host is required"),
  smtp_port: z.coerce.number().int().positive("SMTP port must be a positive number"),
  smtp_username: z.string().trim().min(1, "SMTP username is required"),
  smtp_password: z.string().optional(),
  from_name: z.string().trim().min(1, "From name is required"),
  from_email: z.string().trim().email("From email must be a valid email address"),
  use_tls: z.boolean(),
  admin_recipient_email: z
    .string()
    .trim()
    .email("Admin recipient email must be a valid email address"),
  notify_customers: z.boolean(),
  notify_agents: z.boolean(),
  notify_ticket_created: z.boolean(),
  notify_status_changed: z.boolean(),
  notify_ticket_reassigned: z.boolean(),
  notify_reminder_sent: z.boolean(),
});

type SmtpConfigurationRecord = {
  id: string;
  is_active: boolean;
  smtp_host: string;
  smtp_port: number;
  smtp_username: string;
  smtp_password: string;
  from_name: string;
  from_email: string;
  use_tls: boolean;
  admin_recipient_email: string;
  notify_customers: boolean;
  notify_agents: boolean;
  notify_ticket_created: boolean;
  notify_status_changed: boolean;
  notify_ticket_reassigned: boolean;
  notify_reminder_sent: boolean;
  created_at: string;
  updated_at: string;
};

function sanitizeConfiguration(configuration: SmtpConfigurationRecord) {
  const { smtp_password, ...safeConfiguration } = configuration;
  return {
    ...safeConfiguration,
    has_smtp_password: Boolean(smtp_password),
  };
}

async function getLatestConfiguration() {
  const supabase = createAdminClient();
  return supabase
    .from("smtp_configurations")
    .select(
      `
      id,
      is_active,
      smtp_host,
      smtp_port,
      smtp_username,
      smtp_password,
      from_name,
      from_email,
      use_tls,
      admin_recipient_email,
      notify_customers,
      notify_agents,
      notify_ticket_created,
      notify_status_changed,
      notify_ticket_reassigned,
      notify_reminder_sent,
      created_at,
      updated_at
    `
    )
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
}

export async function GET() {
  const auth = await requireAuth(["admin"]);
  if (auth instanceof Response) return auth;

  const { data, error } = await getLatestConfiguration();
  if (error) return apiError(error.message, 500);

  if (!data) {
    return apiSuccess({
      smtp_configuration: null,
    });
  }

  return apiSuccess({
    smtp_configuration: sanitizeConfiguration(data as SmtpConfigurationRecord),
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAuth(["admin"]);
  if (auth instanceof Response) return auth;

  const body = await request.json();
  const parsed = smtpConfigurationSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(zodFirstError(parsed.error));
  }

  const supabase = createAdminClient();
  const { data: existing, error: fetchError } = await getLatestConfiguration();

  if (fetchError) return apiError(fetchError.message, 500);

  const hasPassword = Boolean(parsed.data.smtp_password?.trim());
  if (!existing && !hasPassword) {
    return apiError("SMTP password is required when creating settings");
  }

  const payload = {
    is_active: true,
    smtp_host: parsed.data.smtp_host,
    smtp_port: parsed.data.smtp_port,
    smtp_username: parsed.data.smtp_username,
    from_name: parsed.data.from_name,
    from_email: parsed.data.from_email,
    use_tls: parsed.data.use_tls,
    admin_recipient_email: parsed.data.admin_recipient_email,
    notify_customers: parsed.data.notify_customers,
    notify_agents: parsed.data.notify_agents,
    notify_ticket_created: parsed.data.notify_ticket_created,
    notify_status_changed: parsed.data.notify_status_changed,
    notify_ticket_reassigned: parsed.data.notify_ticket_reassigned,
    notify_reminder_sent: parsed.data.notify_reminder_sent,
    ...(hasPassword ? { smtp_password: parsed.data.smtp_password!.trim() } : {}),
  };

  let result;
  if (existing) {
    result = await supabase
      .from("smtp_configurations")
      .update(payload)
      .eq("id", (existing as SmtpConfigurationRecord).id)
      .select(
        `
        id,
        is_active,
        smtp_host,
        smtp_port,
        smtp_username,
        smtp_password,
        from_name,
        from_email,
        use_tls,
        admin_recipient_email,
        notify_customers,
        notify_agents,
        notify_ticket_created,
        notify_status_changed,
        notify_ticket_reassigned,
        notify_reminder_sent,
        created_at,
        updated_at
      `
      )
      .single();
  } else {
    result = await supabase
      .from("smtp_configurations")
      .insert(payload)
      .select(
        `
        id,
        is_active,
        smtp_host,
        smtp_port,
        smtp_username,
        smtp_password,
        from_name,
        from_email,
        use_tls,
        admin_recipient_email,
        notify_customers,
        notify_agents,
        notify_ticket_created,
        notify_status_changed,
        notify_ticket_reassigned,
        notify_reminder_sent,
        created_at,
        updated_at
      `
      )
      .single();
  }

  if (result.error) return apiError(result.error.message, 500);

  return apiSuccess({
    smtp_configuration: sanitizeConfiguration(result.data as SmtpConfigurationRecord),
  });
}
