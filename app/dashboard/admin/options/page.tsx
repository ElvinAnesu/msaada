import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import AdminOptions from "@/components/dashboard/admin-options";

export default async function AdminOptionsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") {
    redirect(user.role === "agent" ? "/dashboard/agent" : "/dashboard/customer");
  }

  return <AdminOptions user={user} />;
}
