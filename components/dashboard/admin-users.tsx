"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { SessionUser, Profile, Department } from "@/lib/types";
import {
  createAgentSchema,
  createAdminSchema,
  updateAgentSchema,
  updateAdminSchema,
  setPasswordSchema,
  CreateAgentInput,
  CreateAdminInput,
  UpdateAgentInput,
  UpdateAdminInput,
  SetPasswordInput,
} from "@/lib/validations/schemas";
import { adminNav } from "@/lib/admin-nav";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu } from "@/components/ui/dropdown";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { LoadingSpinner } from "@/components/ui/states";
import { cn } from "@/lib/utils";

type Tab = "agents" | "admins";
type DialogMode = "create" | "edit" | "set-password" | null;

export default function AdminUsersPage({ user }: { user: SessionUser }) {
  const [tab, setTab] = useState<Tab>("agents");
  const [agents, setAgents] = useState<Profile[]>([]);
  const [admins, setAdmins] = useState<Profile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);

  const [dialogMode, setDialogMode] = useState<DialogMode>(null);
  const [selectedUser, setSelectedUser] = useState<Profile | null>(null);

  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Profile | null>(null);

  const createAgentForm = useForm<CreateAgentInput>({ resolver: zodResolver(createAgentSchema) });
  const createAdminForm = useForm<CreateAdminInput>({ resolver: zodResolver(createAdminSchema) });
  const editAgentForm = useForm<UpdateAgentInput>({ resolver: zodResolver(updateAgentSchema) });
  const editAdminForm = useForm<UpdateAdminInput>({ resolver: zodResolver(updateAdminSchema) });
  const passwordForm = useForm<SetPasswordInput>({ resolver: zodResolver(setPasswordSchema) });

  function loadUsers() {
    Promise.all([
      fetch("/api/users/agents").then((r) => r.json()),
      fetch("/api/users/admins").then((r) => r.json()),
    ])
      .then(([agentsData, adminsData]) => {
        setAgents(agentsData.agents || []);
        setAdmins(adminsData.admins || []);
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadUsers();
    fetch("/api/departments")
      .then((r) => r.json())
      .then((data) => setDepartments(data.departments || []));
  }, []);

  function closeDialog() {
    setDialogMode(null);
    setSelectedUser(null);
    createAgentForm.reset();
    createAdminForm.reset();
    editAgentForm.reset();
    editAdminForm.reset();
    passwordForm.reset();
  }

  function openCreate() {
    setSelectedUser(null);
    setDialogMode("create");
  }

  function openEdit(person: Profile) {
    setSelectedUser(person);
    if (person.role === "agent") {
      editAgentForm.reset({
        username: person.username,
        full_name: person.full_name,
        email: person.email,
        phone: person.phone || "",
        department_id: person.department_id || "",
      });
    } else {
      editAdminForm.reset({
        username: person.username,
        full_name: person.full_name,
        email: person.email,
        phone: person.phone || "",
      });
    }
    setDialogMode("edit");
  }

  function openSetPassword(person: Profile) {
    setSelectedUser(person);
    passwordForm.reset();
    setDialogMode("set-password");
  }

  async function onCreateAgent(data: CreateAgentInput) {
    const res = await fetch("/api/users/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) { toast.error(json.error || "Failed to create agent"); return; }
    toast.success("Agent created");
    closeDialog();
    loadUsers();
  }

  async function onCreateAdmin(data: CreateAdminInput) {
    const res = await fetch("/api/users/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) { toast.error(json.error || "Failed to create admin"); return; }
    toast.success("Admin created");
    closeDialog();
    loadUsers();
  }

  async function onEditAgent(data: UpdateAgentInput) {
    if (!selectedUser) return;
    const res = await fetch(`/api/users/agents/${selectedUser.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update", ...data }),
    });
    const json = await res.json();
    if (!res.ok) { toast.error(json.error || "Failed to update agent"); return; }
    toast.success("Agent updated");
    closeDialog();
    loadUsers();
  }

  async function onEditAdmin(data: UpdateAdminInput) {
    if (!selectedUser) return;
    const res = await fetch(`/api/users/admins/${selectedUser.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update", ...data }),
    });
    const json = await res.json();
    if (!res.ok) { toast.error(json.error || "Failed to update admin"); return; }
    toast.success("Admin updated");
    closeDialog();
    loadUsers();
  }

  async function onSetPassword(data: SetPasswordInput) {
    if (!selectedUser) return;
    const endpoint = selectedUser.role === "agent"
      ? `/api/users/agents/${selectedUser.id}`
      : `/api/users/admins/${selectedUser.id}`;
    const res = await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set-password", ...data }),
    });
    const json = await res.json();
    if (!res.ok) { toast.error(json.error || "Failed to set password"); return; }
    toast.success("Password updated");
    closeDialog();
  }

  async function handleToggleActive(person: Profile) {
    const action = person.active ? "deactivate" : "reactivate";
    const endpoint = person.role === "agent"
      ? `/api/users/agents/${person.id}`
      : `/api/users/admins/${person.id}`;
    setActionLoading(`${action}-${person.id}`);
    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) { toast.error(json.error || `Failed to ${action}`); return; }
      toast.success(person.active ? "User deactivated" : "User reactivated");
      loadUsers();
    } catch {
      toast.error(`Failed to ${action}`);
    } finally {
      setActionLoading(null);
    }
  }

  function handleDelete(person: Profile) {
    setPendingDelete(person);
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const person = pendingDelete;
    const endpoint = person.role === "agent"
      ? `/api/users/agents/${person.id}`
      : `/api/users/admins/${person.id}`;
    setActionLoading(`delete-${person.id}`);
    try {
      const res = await fetch(endpoint, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) { toast.error(json.error || "Failed to delete"); return; }
      toast.success("User deleted");
      setPendingDelete(null);
      loadUsers();
    } catch {
      toast.error("Failed to delete");
    } finally {
      setActionLoading(null);
    }
  }

  function dialogTitle() {
    if (dialogMode === "set-password" && selectedUser) return `Set Password — ${selectedUser.full_name}`;
    if (dialogMode === "edit" && selectedUser)
      return `Edit ${selectedUser.role === "agent" ? "Agent" : "Admin"} — ${selectedUser.full_name}`;
    return tab === "agents" ? "Add New Agent" : "Add New Admin";
  }

  const list = tab === "agents" ? agents : admins;

  return (
    <DashboardLayout user={user} navItems={adminNav}>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">User Management</h1>
        <p className="text-sm text-slate-600">Manage agents and administrators</p>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex gap-2 border-b border-slate-200">
        {(["agents", "admins"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              "px-4 py-2 text-sm font-medium capitalize transition-colors",
              tab === t
                ? "border-b-2 border-primary text-primary"
                : "text-slate-500 hover:text-slate-700"
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Table card */}
      <Card className="p-0 overflow-hidden">
        {/* Table header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <p className="text-sm text-slate-500">
            {list.length} {tab === "agents" ? "agent" : "admin"}{list.length !== 1 ? "s" : ""}
          </p>
          <Button size="sm" onClick={openCreate}>
            + Add New {tab === "agents" ? "Agent" : "Admin"}
          </Button>
        </div>

        {/* Table */}
        {loading ? (
          <div className="py-12"><LoadingSpinner /></div>
        ) : list.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            No {tab} yet. Click &quot;Add New&quot; to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="px-6 py-3 text-left font-medium text-slate-500">Username</th>
                  <th className="px-6 py-3 text-left font-medium text-slate-500">Email</th>
                  <th className="px-6 py-3 text-left font-medium text-slate-500">Role</th>
                  <th className="px-6 py-3 text-left font-medium text-slate-500">Phone</th>
                  <th className="px-6 py-3 text-left font-medium text-slate-500">Status</th>
                  <th className="px-6 py-3 text-right font-medium text-slate-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((person) => {
                  const isSelf = person.id === user.id;

                  const menuItems = [
                    {
                      label: "Edit",
                      onClick: () => openEdit(person),
                    },
                    {
                      label: "Set Password",
                      onClick: () => openSetPassword(person),
                    },
                    ...(!isSelf
                      ? [
                          {
                            label: person.active ? "Deactivate" : "Reactivate",
                            onClick: () => handleToggleActive(person),
                          },
                          {
                            label: "Delete",
                            onClick: () => handleDelete(person),
                            variant: "danger" as const,
                          },
                        ]
                      : []),
                  ];

                  return (
                    <tr key={person.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-medium text-slate-900">@{person.username}</p>
                        <p className="text-xs text-slate-400">{person.full_name}{isSelf ? " · You" : ""}</p>
                      </td>
                      <td className="px-6 py-4 text-slate-600">{person.email}</td>
                      <td className="px-6 py-4">
                        <Badge variant={person.role === "admin" ? "purple" : "blue"}>
                          {person.role}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 text-slate-600">{person.phone || "—"}</td>
                      <td className="px-6 py-4">
                        <Badge variant={person.active ? "green" : "red"}>
                          {person.active ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <DropdownMenu items={menuItems} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Dialog */}
      <Dialog open={dialogMode !== null} onClose={closeDialog} title={dialogTitle()}>

        {/* SET PASSWORD */}
        {dialogMode === "set-password" && (
          <form onSubmit={passwordForm.handleSubmit(onSetPassword)} className="space-y-4">
            <p className="text-sm text-slate-500">
              Set a new password for <span className="font-medium text-slate-700">{selectedUser?.full_name}</span>.
            </p>
            <Input
              label="New Password"
              type="password"
              error={passwordForm.formState.errors.password?.message}
              {...passwordForm.register("password")}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={closeDialog}>Cancel</Button>
              <Button type="submit" loading={passwordForm.formState.isSubmitting}>Set Password</Button>
            </div>
          </form>
        )}

        {/* EDIT AGENT */}
        {dialogMode === "edit" && selectedUser?.role === "agent" && (
          <form onSubmit={editAgentForm.handleSubmit(onEditAgent)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input label="Username" error={editAgentForm.formState.errors.username?.message} {...editAgentForm.register("username")} />
              <Input label="Full Name" error={editAgentForm.formState.errors.full_name?.message} {...editAgentForm.register("full_name")} />
              <Input label="Email" type="email" error={editAgentForm.formState.errors.email?.message} {...editAgentForm.register("email")} />
              <Input label="Phone" error={editAgentForm.formState.errors.phone?.message} {...editAgentForm.register("phone")} />
              <div className="col-span-2">
                <Select
                  label="Department"
                  placeholder="Select department"
                  options={departments.map((d) => ({ value: d.id, label: d.name }))}
                  error={editAgentForm.formState.errors.department_id?.message}
                  {...editAgentForm.register("department_id")}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={closeDialog}>Cancel</Button>
              <Button type="submit" loading={editAgentForm.formState.isSubmitting}>Save Changes</Button>
            </div>
          </form>
        )}

        {/* EDIT ADMIN */}
        {dialogMode === "edit" && selectedUser?.role === "admin" && (
          <form onSubmit={editAdminForm.handleSubmit(onEditAdmin)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input label="Username" error={editAdminForm.formState.errors.username?.message} {...editAdminForm.register("username")} />
              <Input label="Full Name" error={editAdminForm.formState.errors.full_name?.message} {...editAdminForm.register("full_name")} />
              <Input label="Email" type="email" error={editAdminForm.formState.errors.email?.message} {...editAdminForm.register("email")} />
              <Input label="Phone" error={editAdminForm.formState.errors.phone?.message} {...editAdminForm.register("phone")} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={closeDialog}>Cancel</Button>
              <Button type="submit" loading={editAdminForm.formState.isSubmitting}>Save Changes</Button>
            </div>
          </form>
        )}

        {/* CREATE AGENT */}
        {dialogMode === "create" && tab === "agents" && (
          <form onSubmit={createAgentForm.handleSubmit(onCreateAgent)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input label="Username" error={createAgentForm.formState.errors.username?.message} {...createAgentForm.register("username")} />
              <Input label="Full Name" error={createAgentForm.formState.errors.full_name?.message} {...createAgentForm.register("full_name")} />
              <Input label="Email" type="email" error={createAgentForm.formState.errors.email?.message} {...createAgentForm.register("email")} />
              <Input label="Phone" error={createAgentForm.formState.errors.phone?.message} {...createAgentForm.register("phone")} />
              <Input label="Password" type="password" error={createAgentForm.formState.errors.password?.message} {...createAgentForm.register("password")} />
              <Select
                label="Department"
                placeholder="Select department"
                options={departments.map((d) => ({ value: d.id, label: d.name }))}
                error={createAgentForm.formState.errors.department_id?.message}
                {...createAgentForm.register("department_id")}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={closeDialog}>Cancel</Button>
              <Button type="submit" loading={createAgentForm.formState.isSubmitting}>Create Agent</Button>
            </div>
          </form>
        )}

        {/* CREATE ADMIN */}
        {dialogMode === "create" && tab === "admins" && (
          <form onSubmit={createAdminForm.handleSubmit(onCreateAdmin)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input label="Username" error={createAdminForm.formState.errors.username?.message} {...createAdminForm.register("username")} />
              <Input label="Full Name" error={createAdminForm.formState.errors.full_name?.message} {...createAdminForm.register("full_name")} />
              <Input label="Email" type="email" error={createAdminForm.formState.errors.email?.message} {...createAdminForm.register("email")} />
              <Input label="Phone" error={createAdminForm.formState.errors.phone?.message} {...createAdminForm.register("phone")} />
              <div className="col-span-2">
                <Input label="Password" type="password" error={createAdminForm.formState.errors.password?.message} {...createAdminForm.register("password")} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={closeDialog}>Cancel</Button>
              <Button type="submit" loading={createAdminForm.formState.isSubmitting}>Create Admin</Button>
            </div>
          </form>
        )}
      </Dialog>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete User"
        message={`Are you sure you want to delete ${pendingDelete?.full_name}? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={actionLoading === `delete-${pendingDelete?.id}`}
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </DashboardLayout>
  );
}
