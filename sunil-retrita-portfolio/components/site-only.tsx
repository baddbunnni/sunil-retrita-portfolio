"use client";

import { usePathname } from "next/navigation";

/** Hides the public site's navbar, footer and search on the private /admin pages. */
export function SiteOnly({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (path === "/admin" || path?.startsWith("/admin/")) return null;
  return <>{children}</>;
}
