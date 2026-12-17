// The agents, how often they run, and how late a run can be before it counts as missed.
// Keep in step with .github/workflows/agents.yml.
export const AGENTS = [
  { id: "chief_of_staff", name: "Chief of Staff", href: "/admin", every: "Daily 07:00", staleHours: 26 },
  { id: "sneakers", name: "Sneaker drops", href: "/admin/sneakers", every: "Every 3 h", staleHours: 7 },
  { id: "news", name: "AI news scout", href: "/admin/news", every: "Every 4 h", staleHours: 9 },
  { id: "trends", name: "AI trend scout", href: "/admin/trends", every: "Mondays 08:00", staleHours: 24 * 8 },
  { id: "jobs", name: "Job scout", href: "/admin/jobs", every: "Daily 06:30", staleHours: 26 },
  { id: "tailor", name: "CV tailor", href: "/admin/jobs", every: "Daily, after the job scout", staleHours: 26 }
] as const;

export const NAV = [
  { href: "/admin", label: "Mission control", icon: "grid" },
  { href: "/admin/sneakers", label: "Sneaker calendar", icon: "shoe" },
  { href: "/admin/news", label: "AI news", icon: "news" },
  { href: "/admin/trends", label: "AI trends", icon: "trend" },
  { href: "/admin/jobs", label: "Job scout", icon: "job" },
  { href: "/admin/settings", label: "Settings", icon: "cog" }
] as const;

export function ago(iso: string | null, now = Date.now()) {
  if (!iso) return "never";
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.floor(h / 24)} days ago`;
}

export function londonDate(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(d);
}
