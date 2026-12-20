import { NextResponse, type NextRequest } from "next/server";
import { getAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Starts the "Dashboard agents" GitHub Actions workflow on demand.
// The middleware already blocks anyone without a password + authenticator
// session; this route checks again, rejects cross-site requests, and keeps
// the GitHub token on the server (Vercel env GH_DISPATCH_TOKEN, a fine-grained
// token limited to this repository with Actions: read and write only).
const REPO = process.env.GH_DISPATCH_REPO || "baddbunnni/sunil-retrita-portfolio";
const WORKFLOW = "agents.yml";
const AGENTS = new Set(["all", "sneakers", "news", "trends", "jobs", "events", "github_coach", "travel", "tailor", "chief_of_staff"]);

const reply = (body: Record<string, unknown>, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let sameSite = false;
  try {
    sameSite = !!origin && !!host && new URL(origin).host === host;
  } catch {
    sameSite = false;
  }
  if (!sameSite || !req.headers.get("content-type")?.startsWith("application/json")) {
    return reply({ error: "Request refused." }, 403);
  }

  const { user } = await getAdmin();
  if (!user) return reply({ error: "Sign in again." }, 401);

  const token = process.env.GH_DISPATCH_TOKEN;
  if (!token) return reply({ error: "Refresh isn't set up yet: add GH_DISPATCH_TOKEN in Vercel and redeploy." }, 503);

  let agent = "all";
  try {
    const body = (await req.json()) as { agent?: unknown };
    if (typeof body.agent === "string") agent = body.agent;
  } catch {
    // empty body means all agents
  }
  if (!AGENTS.has(agent)) return reply({ error: "Unknown agent." }, 400);

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "portfolio-admin"
  };
  const base = `https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}`;

  // One manual run at a time, and at most one every two minutes.
  const runs = await fetch(`${base}/runs?event=workflow_dispatch&per_page=5`, { headers, cache: "no-store" });
  if (runs.ok) {
    const { workflow_runs = [] } = (await runs.json()) as { workflow_runs?: { status: string; created_at: string }[] };
    const busy = workflow_runs.some((r) => r.status !== "completed" && Date.now() - Date.parse(r.created_at) < 30 * 60e3);
    const recent = workflow_runs.some((r) => Date.now() - Date.parse(r.created_at) < 2 * 60e3);
    if (busy || recent) return reply({ error: "The agents are already on it. Give them a few minutes.", busy: true }, 429);
  } else if (runs.status === 401 || runs.status === 403 || runs.status === 404) {
    return reply({ error: "GitHub refused the token. It needs Actions: read and write on this repository." }, 502);
  }

  const res = await fetch(`${base}/dispatches`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ ref: "main", inputs: { agent } }),
    cache: "no-store"
  });
  if (!res.ok) {
    const auth = res.status === 401 || res.status === 403 || res.status === 404;
    return reply({ error: auth ? "GitHub refused the token. It needs Actions: read and write on this repository." : `GitHub said ${res.status}. Try again shortly.` }, 502);
  }
  return reply({ ok: true, agent });
}
