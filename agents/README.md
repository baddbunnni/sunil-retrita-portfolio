# Dashboard agents

Small Python scripts that fill the private dashboard at `/admin`. They run on GitHub Actions
(`.github/workflows/agents.yml`) and write to Supabase. No AI calls, so no token costs.

| Agent | File | Runs (UTC) | Sources |
| --- | --- | --- | --- |
| Sneaker drops | `sneakers.py` | every 3 hours | Nike SNKRS GB launch calendar, release calendars from Sneaker News, Nice Kicks and Sneaker Files, Zellerfeld raffles and drops, Sneaker News / Hypebeast posts |
| AI news scout | `news.py` | every 4 hours | AI feeds from TechCrunch, The Verge, MIT Technology Review, Ars Technica, Hugging Face, Google, OpenAI |
| AI trend scout | `trends.py` | Mondays 08:00 | GitHub search, Hacker News |
| Job scout | `jobs.py` | daily 06:30 | Company careers pages with open APIs (Greenhouse, Lever, Ashby: edit `JOB_COMPANIES`), Reed and Adzuna (optional free keys), Remotive, Jobicy, Himalayas, Remote OK, Arbeitnow |
| Event scout | `events.py` | daily 05:50 | Devpost, MLH, a list of Meetup group pages (edit `MEETUP_GROUPS` in config.py) |
| GitHub coach | `github_coach.py` | Mondays 08:15 | GitHub REST API, public data only |
| Travel agent | `travel.py` | daily 07:10 and 19:10 | Travelpayouts (Aviasales) Data API, free partner token |
| Chief of Staff | `chief_of_staff.py` | daily 07:00 | the other agents' results |

Brands, sizes, feeds and keywords are in `config.py`.

## One-time setup

1. Supabase > SQL Editor: paste `schema.sql` and run it, then each file in `migrations/` in order.
2. GitHub > Settings > Secrets and variables > Actions: add `SUPABASE_URL` and
   `SUPABASE_SERVICE_ROLE_KEY` (the secret key). Optional: `NTFY_TOPIC`, `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `REED_API_KEY`
   (free from reed.co.uk/developers/jobseeker).
3. Vercel > Project > Settings > Environment Variables: add `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the publishable/anon key, never the secret key).
4. GitHub > Actions > Dashboard agents > Run workflow, with `all`, to fill the dashboard straight away.
5. Optional, for the office's "Refresh all agents" button: create a fine-grained GitHub token
   (Settings > Developer settings > Fine-grained tokens) for this repository only, with
   Actions: Read and write and nothing else. Add it in Vercel as `GH_DISPATCH_TOKEN` (not public:
   no `NEXT_PUBLIC_` prefix) and redeploy. Only a signed-in, authenticator-verified admin can use it,
   and it starts at most one manual run at a time.
6. Optional, for the travel agent: sign up free at travelpayouts.com, copy the API token from
   your profile (Tools > API) and add it as the GitHub secret `TRAVELPAYOUTS_TOKEN`. Set your price
   cap, dates, destinations and favourites in the dashboard under Settings > Travel. Its prices are fares
   other travellers found recently, so always check the live price before booking.

## Run one locally

```bash
cd agents
pip install -r requirements.txt
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... python news.py
```
