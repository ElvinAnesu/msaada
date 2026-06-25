import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import AdminTickets from "@/components/dashboard/admin-tickets";

export default async function AdminTicketsPage({
  searchParams,
}: {
  searchParams?: Promise<{ status?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") {
    redirect(user.role === "agent" ? "/dashboard/agent" : "/dashboard/customer");
  }
  const params = (await searchParams) || {};
  return <AdminTickets user={user} initialStatus={params.status || ""} />;
}
