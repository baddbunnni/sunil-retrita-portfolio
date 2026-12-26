// The agents, how often they run, and how late a run can be before it counts as missed.
// Keep in step with .github/workflows/agents.yml.
export const AGENTS = [
  { id: "chief_of_staff", name: "Chief of Staff", href: "/admin", every: "Daily 07:00", staleHours: 26, desc: "Reads every agent's findings each morning, writes your top priorities for the day, checks the team's health and clears out old data." },
  { id: "sneakers", name: "Sneaker drops", href: "/admin/sneakers", every: "Every 3 h", staleHours: 7, desc: "Watches Nike SNKRS, Zellerfeld and sneaker news for Nike, Jordan, Off-White and BAPE drops, and pings you about raffles in your size." },
  { id: "news", name: "AI news scout", href: "/admin/news", every: "Every 4 h", staleHours: 9, desc: "Scans AI news feeds and keeps the stories that matter for applied AI, data and FinTech." },
  { id: "trends", name: "AI trend scout", href: "/admin/trends", every: "Mondays 08:00", staleHours: 24 * 8, desc: "Tracks which AI topics are rising or cooling week to week." },
  { id: "jobs", name: "Job scout", href: "/admin/jobs", every: "Daily 06:30", staleHours: 26, desc: "Searches Reed, Adzuna, remote job boards and the careers pages of UK FinTech and AI companies for Birmingham, UK and remote roles, and scores each one against your CV." },
  { id: "events", name: "Event scout", href: "/admin/events", every: "Daily 05:50", staleHours: 26, desc: "Finds hackathons and tech meetups in Birmingham or online, from Devpost, MLH and Meetup, and scores how well each fits you." },
  { id: "github", name: "GitHub coach", href: "/admin/github", every: "Mondays 08:15", staleHours: 24 * 8, desc: "Looks over your public GitHub each week and gives a few concrete nudges: activity, profile, READMEs and repos worth adding to your portfolio." },
  { id: "travel", name: "Travel agent", href: "/admin/travel", every: "Daily 07:10, 19:10", staleHours: 14, desc: "Hunts for cheap return flights from Birmingham to anywhere in Europe, for day trips and weekends away, using the price cap, dates and places in your settings." },
  { id: "tailor", name: "CV tailor", href: "/admin/jobs", every: "Every 2 h", staleHours: 5, desc: "Rewrites your personal statement, key skills and current-role bullets for a job you pick, keeping your Word layout, using only facts from your CV." }
] as const;

export const NAV = [
  { href: "/admin", label: "Mission control", icon: "grid" },
  { href: "/admin/sneakers", label: "Sneaker calendar", icon: "shoe" },
  { href: "/admin/news", label: "AI news", icon: "news" },
  { href: "/admin/trends", label: "AI trends", icon: "trend" },
  { href: "/admin/jobs", label: "Job scout", icon: "job" },
  { href: "/admin/events", label: "Events", icon: "calendar" },
  { href: "/admin/github", label: "GitHub coach", icon: "code" },
  { href: "/admin/travel", label: "Travel deals", icon: "plane" },
  { href: "/admin/deals", label: "Clothing deals", icon: "tag" },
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
