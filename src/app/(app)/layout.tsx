import { getSessionView } from "@/lib/auth";
import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const sv = await getSessionView();
  if (!sv) redirect("/login");
  return (
    <AppShell profile={sv.profile} realRol={sv.realRol} previewRol={sv.previewRol}>
      {children}
    </AppShell>
  );
}
