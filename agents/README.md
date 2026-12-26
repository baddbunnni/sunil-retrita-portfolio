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
| CV tailor | `tailor.py` | every 2 hours (only calls Gemini when there's a CV to tailor) | Gemini API free tier (optional free key) |
| Chief of Staff | `chief_of_staff.py` | daily 07:00 | the other agents' results |

Brands, sizes, feeds and keywords are in `config.py`.

Clothing deals (`/admin/deals`) isn't a scheduled agent. It links to trusted shops' sale pages, checks whether
a pasted link belongs to a trusted shop (`lib/admin/shops.ts`), and searches a few trusted
shops live when opened (`lib/admin/deals.ts`, `LIVE_SHOPS` in `shops.ts`). Flannels' terms don't allow copying its pages, and the Shopify catalog behind the live
search doesn't allow scheduled collection or stored prices.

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

## Tailored CVs (optional)

1. Run `migrations/007_tailored_cvs.sql`.
2. Get a free API key at aistudio.google.com (Get API key) and add it as the GitHub secret `GEMINI_API_KEY`.
3. Upload your CV as a Word (.docx) file in Settings, with Word headings for each section.
4. On the Jobs page press "Tailor my CV" on a role. Within about two hours (or straight away with Refresh)
   a Word copy is ready to download. Only the statement, key skills and current-role bullets change.

Privacy: the tailor sends your CV from the first heading on, with email, phone, postcode and links removed.
On Gemini's free tier Google may use what's sent to improve its products.

