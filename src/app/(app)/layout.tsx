import { requireProfile } from "@/lib/auth";
import Nav from "@/components/Nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();
  return (
    <div className="md:flex min-h-screen">
      <Nav profile={profile} />
      <main className="flex-1 p-4 md:p-8 max-w-full overflow-x-hidden">{children}</main>
    </div>
  );
}
