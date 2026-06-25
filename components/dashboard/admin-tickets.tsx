"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { SessionUser, Ticket, Profile, Department, Category } from "@/lib/types";
import { adminNav } from "@/lib/admin-nav";
import { useRealtimeStream } from "@/lib/hooks/use-realtime-stream";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DropdownMenu } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { LoadingSpinner } from "@/components/ui/states";

const PAGE_SIZE = 10;

const statusLabels: Record<Ticket["status"], string> = {
  pending: "Pending",
  assigned: "Assigned",
  in_progress: "In Progress",
  escalated: "Escalated",
  closed: "Closed",
};

const statusClasses: Record<Ticket["status"], string> = {
  pending: "bg-amber-100 text-amber-800",
  assigned: "bg-sky-100 text-sky-800",
  in_progress: "bg-blue-100 text-blue-800",
  escalated: "bg-red-100 text-red-800",
  closed: "bg-slate-100 text-slate-700",
};

export default function AdminTickets({
  user,
  initialStatus = "",
}: {
  user: SessionUser;
  initialStatus?: string;
}) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [agents, setAgents] = useState<Profile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalTickets, setTotalTickets] = useState(0);
  const [actionBusyTicketId, setActionBusyTicketId] = useState<string | null>(
    null
  );
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [assignTicket, setAssignTicket] = useState<Ticket | null>(null);
  const [assignAgentId, setAssignAgentId] = useState("");
  const [filters, setFilters] = useState({
    status: initialStatus === "open" || initialStatus === "closed" ? initialStatus : "",
    search: "",
  });
  const [reassigning, setReassigning] = useState<string | null>(null);
  const [reopenId, setReopenId] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/users/agents").then((r) => r.json()),
      fetch("/api/departments").then((r) => r.json()),
      fetch("/api/categories").then((r) => r.json()),
    ]).then(([agentsData, deptsData, catsData]) => {
      setAgents(agentsData.agents || []);
      setDepartments(deptsData.departments || []);
      setCategories(catsData.categories || []);
    });
  }, []);

  const handleFilterChange = useCallback(
    (key: keyof typeof filters, value: string) => {
      setPage(1);
      setFilters((current) => ({ ...current, [key]: value }));
    },
    []
  );

  const loadTickets = useCallback(
    (showSpinner = false) => {
      if (showSpinner) setLoading(true);
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("page_size", String(PAGE_SIZE));
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params.set(k, v);
      });
      fetch(`/api/tickets?${params}`)
        .then(async (r) => {
          const data = await r.json();
          if (!r.ok) {
            throw new Error(data.error || "Failed to load tickets");
          }
          return data;
        })
        .then((data) => {
          setTickets(data.tickets || []);
          setTotalTickets(data.total || 0);
        })
        .catch(() => {
          toast.error("Failed to load tickets");
        })
        .finally(() => setLoading(false));
    },
    [filters, page]
  );

  useEffect(() => {
    loadTickets(true);
  }, [loadTickets]);

  useRealtimeStream((event) => {
    if (event.table === "tickets") loadTickets();
  });

  const totalPages = Math.max(1, Math.ceil(totalTickets / PAGE_SIZE));
  const visiblePages = useMemo(() => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, index) => index + 1);
    }

    const startPage = Math.max(1, Math.min(page - 2, totalPages - 4));
    return Array.from({ length: 5 }, (_, index) => startPage + index);
  }, [page, totalPages]);

  async function handleReassign(ticketId: string, agentId: string) {
    setReassigning(ticketId);
    try {
      const res = await fetch(`/api/tickets/${ticketId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reassign", agent_id: agentId }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to reassign");
        return;
      }
      toast.success("Ticket reassigned");
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? json.ticket : t))
      );
    } catch {
      toast.error("Failed to reassign");
    } finally {
      setReassigning(null);
    }
  }

  async function handleStatusChange(ticketId: string, status: "closed") {
    setActionBusyTicketId(ticketId);
    try {
      const res = await fetch(`/api/tickets/${ticketId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "status", status }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to update ticket");
        return;
      }
      toast.success("Ticket updated");
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? json.ticket : t))
      );
    } catch {
      toast.error("Failed to update ticket");
    } finally {
      setActionBusyTicketId(null);
    }
  }

  async function handleReopen(ticketId: string) {
    setActionBusyTicketId(ticketId);
    try {
      const res = await fetch(`/api/tickets/${ticketId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reopen" }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to reopen");
        return;
      }
      toast.success("Ticket reopened");
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? json.ticket : t))
      );
    } catch {
      toast.error("Failed to reopen");
    } finally {
      setActionBusyTicketId(null);
    }
  }

  function openAssignDialog(ticket: Ticket) {
    setAssignTicket(ticket);
    setAssignAgentId(ticket.agent_id || "");
    setAssignDialogOpen(true);
  }

  async function confirmAssign() {
    if (!assignTicket) return;
    if (!assignAgentId) {
      toast.error("Please select an agent");
      return;
    }

    setActionBusyTicketId(assignTicket.id);
    try {
      const res = await fetch(`/api/tickets/${assignTicket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reassign", agent_id: assignAgentId }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to assign ticket");
        return;
      }
      toast.success("Ticket assigned");
      setTickets((prev) =>
        prev.map((ticket) =>
          ticket.id === assignTicket.id ? json.ticket : ticket
        )
      );
      setAssignDialogOpen(false);
      setAssignTicket(null);
    } catch {
      toast.error("Failed to assign ticket");
    } finally {
      setActionBusyTicketId(null);
    }
  }

  return (
    <DashboardLayout user={user} navItems={adminNav}>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">All Tickets</h1>
        <p className="text-sm text-slate-600">Manage and monitor all support tickets</p>
      </div>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-3 lg:flex-nowrap">
        <div className="w-full lg:w-[48%]">
          <Input
            label="Search"
            placeholder="Customer, ticket #, subject..."
            value={filters.search}
            onChange={(e) =>
              handleFilterChange("search", e.target.value)
            }
          />
        </div>
        <div className="w-full lg:w-[24%]">
          <Select
            label="Status"
            options={[
              { value: "", label: "All" },
              { value: "open", label: "Open" },
              { value: "closed", label: "Closed" },
            ]}
            value={filters.status}
            onChange={(e) => handleFilterChange("status", e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          {tickets.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-slate-500">No tickets found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Ticket number
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Subject
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Submitted by
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Agent
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {tickets.map((ticket) => (
                    <tr key={ticket.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-4 text-sm font-medium text-slate-900">
                        <Link
                          href={`/dashboard/admin/tickets/${ticket.id}`}
                          className="hover:text-primary"
                        >
                          TKT-{ticket.ticket_number}
                        </Link>
                      </td>
                      <td className="px-4 py-4 text-sm text-slate-700">
                        <Link
                          href={`/dashboard/admin/tickets/${ticket.id}`}
                          className="font-medium text-slate-900 hover:text-primary"
                        >
                          {ticket.subject}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-sm">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClasses[ticket.status]}`}
                        >
                          {statusLabels[ticket.status]}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-sm text-slate-700">
                        {ticket.customer?.full_name || ticket.customer?.username || "Unknown"}
                      </td>
                      <td className="px-4 py-4 text-sm text-slate-700">
                        {ticket.agent?.full_name || "Unassigned"}
                      </td>
                      <td className="px-4 py-4 text-sm">
                        <DropdownMenu
                          items={[
                            {
                              label: "Assign",
                              onClick: () => openAssignDialog(ticket),
                            },
                            ticket.status === "closed"
                              ? {
                                  label: "Reopen",
                                  onClick: () => handleReopen(ticket.id),
                                  disabled: actionBusyTicketId === ticket.id,
                                }
                              : {
                                  label: "Close",
                                  onClick: () =>
                                    handleStatusChange(ticket.id, "closed"),
                                  disabled: actionBusyTicketId === ticket.id,
                                },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-600">
          {totalTickets === 0
            ? "No tickets to display"
            : `Showing ${Math.min((page - 1) * PAGE_SIZE + 1, totalTickets)}-${Math.min(page * PAGE_SIZE, totalTickets)} of ${totalTickets} tickets`}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((current) => Math.max(current - 1, 1))}
            disabled={page <= 1}
          >
            Previous
          </Button>
          {visiblePages.map((pageNumber) => (
            <Button
              key={pageNumber}
              variant={pageNumber === page ? "primary" : "outline"}
              size="sm"
              onClick={() => setPage(pageNumber)}
              disabled={pageNumber === page}
            >
              {pageNumber}
            </Button>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((current) => Math.min(current + 1, totalPages))}
            disabled={page >= totalPages}
          >
            Next
          </Button>
        </div>
      </div>

      <Dialog
        open={assignDialogOpen}
        onClose={() => {
          setAssignDialogOpen(false);
          setAssignTicket(null);
        }}
        title="Assign Ticket"
        className="max-w-lg"
      >
        <div className="space-y-5">
          <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
            <p className="font-medium text-slate-900">
              {assignTicket ? `TKT-${assignTicket.ticket_number}` : ""}
            </p>
            <p className="mt-1">{assignTicket?.subject}</p>
          </div>

          <Select
            label="Agent"
            options={agents
              .filter((agent) => agent.active)
              .map((agent) => ({
                value: agent.id,
                label: agent.full_name,
              }))}
            placeholder="Select an agent"
            value={assignAgentId}
            onChange={(e) => setAssignAgentId(e.target.value)}
          />

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setAssignDialogOpen(false);
                setAssignTicket(null);
              }}
              disabled={actionBusyTicketId === assignTicket?.id}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={confirmAssign}
              loading={actionBusyTicketId === assignTicket?.id}
            >
              Assign
            </Button>
          </div>
        </div>
      </Dialog>
    </DashboardLayout>
  );
}
