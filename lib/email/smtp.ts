import nodemailer from "nodemailer";
import { createAdminClient } from "@/lib/supabase/admin";

export type SmtpConfiguration = {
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
};

export type SendMailInput = {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
};

export async function getSmtpConfiguration(): Promise<SmtpConfiguration | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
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
      notify_reminder_sent
    `
    )
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data || !data.is_active) {
    return null;
  }

  return data as SmtpConfiguration;
}

function createTransporter(config: SmtpConfiguration) {
  return nodemailer.createTransport({
    host: config.smtp_host,
    port: config.smtp_port,
    secure: config.smtp_port === 465,
    requireTLS: config.use_tls && config.smtp_port !== 465,
    auth: {
      user: config.smtp_username,
      pass: config.smtp_password,
    },
  });
}

export async function sendMail(input: SendMailInput) {
  const config = await getSmtpConfiguration();

  if (!config) {
    throw new Error("SMTP is not configured. Save SMTP settings first.");
  }

  if (!config.smtp_password) {
    throw new Error("SMTP password is missing from the saved configuration.");
  }

  const transporter = createTransporter(config);
  const result = await transporter.sendMail({
    from: `"${config.from_name}" <${config.from_email}>`,
    to: Array.isArray(input.to) ? input.to.join(", ") : input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
  });

  return {
    messageId: result.messageId,
    accepted: result.accepted,
    rejected: result.rejected,
  };
}
