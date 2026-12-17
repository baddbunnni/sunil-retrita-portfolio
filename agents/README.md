# Dashboard agents

Small Python scripts that fill the private dashboard at `/admin`. They run on GitHub Actions
(`.github/workflows/agents.yml`) and write to Supabase. No AI calls, so no token costs.

| Agent | File | Runs (UTC) | Sources |
| --- | --- | --- | --- |
| Sneaker drops | `sneakers.py` | every 3 hours | Nike SNKRS UK upcoming launches, Zellerfeld raffles and drops, Sneaker News, Nice Kicks, Hypebeast |
| AI news scout | `news.py` | every 4 hours | AI feeds from TechCrunch, The Verge, MIT Technology Review, Ars Technica, Hugging Face, Google, OpenAI |
| AI trend scout | `trends.py` | Mondays 08:00 | GitHub search, Hacker News |
| Job scout | `jobs.py` | daily 06:30 | Remotive, Arbeitnow, Adzuna (optional key) |
| Chief of Staff | `chief_of_staff.py` | daily 07:00 | the other agents' results |

Brands, sizes, feeds and keywords are in `config.py`.

## One-time setup

1. Supabase > SQL Editor: paste `schema.sql` and run it.
2. GitHub > Settings > Secrets and variables > Actions: add `SUPABASE_URL` and
   `SUPABASE_SERVICE_ROLE_KEY` (the secret key). Optional: `NTFY_TOPIC`, `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`.
3. Vercel > Project > Settings > Environment Variables: add `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the publishable/anon key, never the secret key).
4. GitHub > Actions > Dashboard agents > Run workflow, with `all`, to fill the dashboard straight away.

## Run one locally

```bash
cd agents
pip install -r requirements.txt
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... python news.py
```
