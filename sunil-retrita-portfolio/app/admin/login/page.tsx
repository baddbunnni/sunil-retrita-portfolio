import { LoginForm } from "@/components/admin/login-form";
import { supabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default function AdminLogin() {
  return (
    <section className="a-login">
      <LoginForm configured={supabaseConfigured} />
    </section>
  );
}
