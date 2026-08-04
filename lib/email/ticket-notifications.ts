import { TicketStatus } from "@/lib/types";
import { formatStatusLabel, formatTicketNumber } from "@/lib/utils";
import { getSmtpConfiguration, sendMail } from "@/lib/email/smtp";

type TicketCreatedInput = {
  ticketNumber: number;
  subject: string;
  customerEmail: string | null | undefined;
};

type TicketPartiesInput = {
  ticketNumber: number;
  subject: string;
  customerEmail?: string | null;
  agentEmail?: string | null;
  agentName?: string | null;
};

type TicketStatusUpdatedInput = TicketPartiesInput & {
  status: Extract<TicketStatus, "in_progress" | "escalated">;
};

function normalizeEmail(email: string | null | undefined): string | null {
  const value = email?.trim().toLowerCase();
  return value ? value : null;
}

async function sendSafely(input: {
  to: string;
  subject: string;
  text: string;
}) {
  try {
    await sendMail(input);
  } catch (error) {
    console.error(`Failed to send email to ${input.to}:`, error);
  }
}

async function sendUniqueEmails(
  messages: Array<{
    to: string | null | undefined;
    subject: string;
    text: string;
  }>
) {
  const sent = new Set<string>();

  for (const message of messages) {
    const to = normalizeEmail(message.to);
    if (!to || sent.has(to)) continue;
    await sendSafely({
      to,
      subject: message.subject,
      text: message.text,
    });
    sent.add(to);
  }
}

export async function notifyTicketCreated(input: TicketCreatedInput) {
  try {
    const config = await getSmtpConfiguration();
    if (!config || !config.notify_ticket_created) {
      return;
    }

    const ticketLabel = formatTicketNumber(input.ticketNumber);
    const subject = input.subject;

    await sendUniqueEmails([
      {
        to: input.customerEmail,
        subject,
        text: `Your ticket ${ticketLabel} has been created.`,
      },
      {
        to: config.admin_recipient_email,
        subject,
        text: `A new ticket ${ticketLabel} has been created.`,
      },
    ]);
  } catch (error) {
    console.error("Failed to send ticket-created notification:", error);
  }
}

export async function notifyTicketAssigned(input: TicketPartiesInput) {
  try {
    const config = await getSmtpConfiguration();
    if (!config || !config.notify_status_changed) {
      return;
    }

    const ticketLabel = formatTicketNumber(input.ticketNumber);
    const subject = input.subject;
    const agentName = input.agentName?.trim() || "an agent";

    await sendUniqueEmails([
      {
        to: config.admin_recipient_email,
        subject,
        text: `Ticket number ${ticketLabel} has been assigned to ${agentName}.`,
      },
      {
        to: input.agentEmail,
        subject,
        text: `You have been assigned ticket number ${ticketLabel}.`,
      },
      {
        to: input.customerEmail,
        subject,
        text: `Your ticket ${ticketLabel} has been assigned to agent ${agentName}.`,
      },
    ]);
  } catch (error) {
    console.error("Failed to send ticket-assigned notification:", error);
  }
}

export async function notifyTicketStatusUpdated(input: TicketStatusUpdatedInput) {
  try {
    const config = await getSmtpConfiguration();
    if (!config || !config.notify_status_changed) {
      return;
    }

    const ticketLabel = formatTicketNumber(input.ticketNumber);
    const subject = input.subject;
    const statusLabel = formatStatusLabel(input.status);

    await sendUniqueEmails([
      {
        to: config.admin_recipient_email,
        subject,
        text: `Ticket number ${ticketLabel} has been updated to ${statusLabel}.`,
      },
      {
        to: input.agentEmail,
        subject,
        text: `Ticket number ${ticketLabel} assigned to you has been updated to ${statusLabel}.`,
      },
      {
        to: input.customerEmail,
        subject,
        text: `Your ticket ${ticketLabel} has been updated to ${statusLabel}.`,
      },
    ]);
  } catch (error) {
    console.error("Failed to send ticket-status-updated notification:", error);
  }
}

export async function notifyTicketClosed(input: TicketPartiesInput) {
  try {
    const config = await getSmtpConfiguration();
    if (!config || !config.notify_status_changed) {
      return;
    }

    const ticketLabel = formatTicketNumber(input.ticketNumber);
    const subject = input.subject;

    await sendUniqueEmails([
      {
        to: config.admin_recipient_email,
        subject,
        text: `Ticket number ${ticketLabel} has been closed.`,
      },
      {
        to: input.agentEmail,
        subject,
        text: `Ticket number ${ticketLabel} assigned to you has been closed.`,
      },
      {
        to: input.customerEmail,
        subject,
        text: `Your ticket ${ticketLabel} has been closed.`,
      },
    ]);
  } catch (error) {
    console.error("Failed to send ticket-closed notification:", error);
  }
}
