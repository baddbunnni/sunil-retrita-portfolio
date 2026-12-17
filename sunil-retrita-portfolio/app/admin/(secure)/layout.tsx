import { redirect } from "next/navigation";
import { Shell } from "@/components/admin/shell";
import { getAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Second check after the middleware: no page in here renders without a
// verified password + authenticator session.
export default async function SecureLayout({ children }: { children: React.ReactNode }) {
  const { user } = await getAdmin();
  if (!user) redirect("/admin/login");
  return <Shell>{children}</Shell>;
}
