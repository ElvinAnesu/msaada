"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { SessionUser } from "@/lib/types";
import { adminNav } from "@/lib/admin-nav";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/ui/states";

type NotificationTriggerKey =
  | "ticketCreated"
  | "statusChanged"
  | "ticketReassigned"
  | "reminderSent";

type SmtpConfiguration = {
  id: string;
  is_active: boolean;
  smtp_host: string;
  smtp_port: number;
  smtp_username: string;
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

const triggerItems: Array<{
  key: NotificationTriggerKey;
  label: string;
  description: string;
}> = [
  {
    key: "ticketCreated",
    label: "Ticket created",
    description: "Notify recipients when a new ticket is submitted.",
  },
  {
    key: "statusChanged",
    label: "Status changed",
    description: "Notify recipients when a ticket status changes.",
  },
  {
    key: "ticketReassigned",
    label: "Ticket reassigned",
    description: "Notify recipients when a ticket is assigned or reassigned.",
  },
  {
    key: "reminderSent",
    label: "Reminder sent",
    description: "Notify recipients when a customer sends a reminder.",
  },
];

const defaultTriggers: Record<NotificationTriggerKey, boolean> = {
  ticketCreated: true,
  statusChanged: true,
  ticketReassigned: true,
  reminderSent: true,
};

function mapConfigurationToState(configuration: SmtpConfiguration) {
  return {
    smtpHost: configuration.smtp_host,
    smtpPort: String(configuration.smtp_port),
    smtpUsername: configuration.smtp_username,
    smtpPassword: "",
    fromName: configuration.from_name,
    fromEmail: configuration.from_email,
    useTls: configuration.use_tls,
    adminRecipientEmail: configuration.admin_recipient_email,
    customerNotifications: configuration.notify_customers,
    agentNotifications: configuration.notify_agents,
    triggers: {
      ticketCreated: configuration.notify_ticket_created,
      statusChanged: configuration.notify_status_changed,
      ticketReassigned: configuration.notify_ticket_reassigned,
      reminderSent: configuration.notify_reminder_sent,
    },
  };
}

export default function AdminOptions({ user }: { user: SessionUser }) {
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpUsername, setSmtpUsername] = useState("");
  const [smtpPassword, setSmtpPassword] = useState("");
  const [fromName, setFromName] = useState("Hesu Help Desk");
  const [fromEmail, setFromEmail] = useState("");
  const [useTls, setUseTls] = useState(true);
  const [adminRecipientEmail, setAdminRecipientEmail] = useState("");
  const [customerNotifications, setCustomerNotifications] = useState(true);
  const [agentNotifications, setAgentNotifications] = useState(true);
  const [triggers, setTriggers] = useState<Record<NotificationTriggerKey, boolean>>(
    defaultTriggers
  );
  const [hasExistingConfiguration, setHasExistingConfiguration] = useState(false);
  const [testRecipientEmail, setTestRecipientEmail] = useState("");
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoadingSettings(true);
    try {
      const res = await fetch("/api/smtp-configurations");
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to load SMTP settings");
      }

      if (data.smtp_configuration) {
        setHasExistingConfiguration(true);
        const mapped = mapConfigurationToState(data.smtp_configuration as SmtpConfiguration);
        setSmtpHost(mapped.smtpHost);
        setSmtpPort(mapped.smtpPort);
        setSmtpUsername(mapped.smtpUsername);
        setSmtpPassword(mapped.smtpPassword);
        setFromName(mapped.fromName);
        setFromEmail(mapped.fromEmail);
        setUseTls(mapped.useTls);
        setAdminRecipientEmail(mapped.adminRecipientEmail);
        setCustomerNotifications(mapped.customerNotifications);
        setAgentNotifications(mapped.agentNotifications);
        setTriggers(mapped.triggers);
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load SMTP settings";
      toast.error(message);
    } finally {
      setLoadingSettings(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const canSave =
    smtpHost.trim() &&
    smtpPort.trim() &&
    smtpUsername.trim() &&
    fromName.trim() &&
    fromEmail.trim() &&
    adminRecipientEmail.trim();

  const selectedTriggers = useMemo(
    () => triggerItems.filter((item) => triggers[item.key]),
    [triggers]
  );

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!canSave) {
      toast.error("Please fill in all required fields");
      return;
    }

    const portNumber = Number(smtpPort);
    if (!Number.isInteger(portNumber) || portNumber <= 0) {
      toast.error("Please enter a valid SMTP port");
      return;
    }

    if (!smtpPassword.trim() && !hasExistingConfiguration) {
      toast.error("SMTP password is required when creating settings");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/smtp-configurations", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          smtp_host: smtpHost.trim(),
          smtp_port: portNumber,
          smtp_username: smtpUsername.trim(),
          smtp_password: smtpPassword.trim() || undefined,
          from_name: fromName.trim(),
          from_email: fromEmail.trim(),
          use_tls: useTls,
          admin_recipient_email: adminRecipientEmail.trim(),
          notify_customers: customerNotifications,
          notify_agents: agentNotifications,
          notify_ticket_created: triggers.ticketCreated,
          notify_status_changed: triggers.statusChanged,
          notify_ticket_reassigned: triggers.ticketReassigned,
          notify_reminder_sent: triggers.reminderSent,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save SMTP settings");
      }

      setHasExistingConfiguration(true);
      setSmtpPassword("");
      toast.success("SMTP settings saved");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to save SMTP settings";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleTestEmail() {
    if (!testRecipientEmail.trim()) {
      toast.error("Please enter a test recipient email");
      return;
    }

    setTesting(true);
    try {
      const res = await fetch("/api/smtp-configurations/test", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: testRecipientEmail.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to send test email");
      }
      toast.success("Test email sent");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to send test email";
      toast.error(message);
    } finally {
      setTesting(false);
    }
  }

  return (
    <DashboardLayout user={user} navItems={adminNav}>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Options</h1>
        <p className="text-sm text-slate-600">
          Configure SMTP and notification recipients for ticket email alerts
        </p>
      </div>

      {loadingSettings ? (
        <LoadingSpinner />
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>SMTP Configuration</CardTitle>
            </CardHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="SMTP Host"
                placeholder="smtp.example.com"
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
              />
              <Input
                label="SMTP Port"
                type="number"
                placeholder="587"
                value={smtpPort}
                onChange={(e) => setSmtpPort(e.target.value)}
              />
              <Input
                label="SMTP Username"
                placeholder="user@example.com"
                value={smtpUsername}
                onChange={(e) => setSmtpUsername(e.target.value)}
              />
              <Input
                label="SMTP Password"
                type="password"
                placeholder="Leave blank to keep current password"
                value={smtpPassword}
                onChange={(e) => setSmtpPassword(e.target.value)}
              />
              <Input
                label="From Name"
                placeholder="Hesu Help Desk"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
              />
              <Input
                label="From Email"
                type="email"
                placeholder="support@example.com"
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
              />
            </div>

            <label className="mt-4 flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={useTls}
                onChange={(e) => setUseTls(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
              />
              Use TLS / SSL
            </label>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Notification Recipients</CardTitle>
            </CardHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Admin recipient email"
                type="email"
                placeholder="admin@example.com"
                value={adminRecipientEmail}
                onChange={(e) => setAdminRecipientEmail(e.target.value)}
              />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="flex items-center gap-3 rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={customerNotifications}
                  onChange={(e) => setCustomerNotifications(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                />
                Send customer notifications
              </label>
              <label className="flex items-center gap-3 rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={agentNotifications}
                  onChange={(e) => setAgentNotifications(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                />
                Send agent notifications
              </label>
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Notification Triggers</CardTitle>
            </CardHeader>
            <div className="space-y-3">
              {triggerItems.map((item) => (
                <label
                  key={item.key}
                  className="flex items-start gap-3 rounded-lg border border-slate-200 px-4 py-3"
                >
                  <input
                    type="checkbox"
                    checked={triggers[item.key]}
                    onChange={(e) =>
                      setTriggers((current) => ({
                        ...current,
                        [item.key]: e.target.checked,
                      }))
                    }
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                  />
                  <span>
                    <span className="block text-sm font-medium text-slate-900">
                      {item.label}
                    </span>
                    <span className="block text-sm text-slate-500">
                      {item.description}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </Card>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
            Active triggers: {selectedTriggers.length > 0 ? selectedTriggers.map((item) => item.label).join(", ") : "None"}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Test Email</CardTitle>
            </CardHeader>
            <p className="mb-4 text-sm text-slate-600">
              Sends a plain message saying &quot;TEST EMAIL from help desk&quot; using the
              saved SMTP settings.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Test recipient email"
                type="email"
                placeholder="you@example.com"
                value={testRecipientEmail}
                onChange={(e) => setTestRecipientEmail(e.target.value)}
              />
            </div>
          </Card>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={handleTestEmail}
              loading={testing}
              disabled={!hasExistingConfiguration}
            >
              Test Email
            </Button>
            <Button type="submit" loading={saving}>
              Save Settings
            </Button>
          </div>
        </form>
      )}
    </DashboardLayout>
  );
}
