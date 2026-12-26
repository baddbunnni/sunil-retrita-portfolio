"""What the agents look for. Edit this file to change brands, sizes, feeds or job keywords."""

# ---------------------------------------------------------------- sneakers
SIZES_EU = ["42", "42.5"]

# Brand detected from a shoe's name. Order matters: the first match wins.
BRANDS = [
    ("Off-White", ["off-white", "off white", "virgil abloh", "v.a.a", " vaa "]),  # VAA = Virgil Abloh Archive
    ("BAPE", ["bape", "a bathing ape", "bapesta", "bape sta"]),
    ("Zellerfeld", ["zellerfeld"]),
    ("Jordan", ["jordan", "air jordan", "aj1", "aj4", "aj11"]),
    ("Nike", ["nike", "air max", "air force", "dunk", "sb dunk", "vomero", "acg", "pegasus"]),
]
FAVOURITE_BRANDS = {"Nike", "Jordan", "Zellerfeld", "Off-White", "BAPE"}
# A shoe also counts as a favourite when it is a collab with one of these.
COLLAB_PARTNERS = ["nike", "off-white", "off white", "virgil abloh", "v.a.a", " vaa ", "bape", "a bathing ape"]

SNEAKER_FEEDS = [
    ("Sneaker News", "https://sneakernews.com/feed/"),
    ("Hypebeast", "https://hypebeast.com/footwear/feed"),
]
# Sneaker News' feed holds only its last 7 posts, fewer than it publishes between runs on a busy day,
# so read a few more pages (?paged=2...; robots.txt allows it).
SNEAKER_FEED_PAGES = {"Sneaker News": 4}
# Zellerfeld's homepage lists its open raffles and drop countdowns.
ZELLERFELD_URL = "https://www.zellerfeld.com/"
ZELLERFELD_HOURS_UTC = {6, 18}  # scheduled runs that check Zellerfeld (the sneaker agent runs at :15 every 3 hours)
# Zellerfeld sizes in US men's; EU 42 is about US 8.5 and EU 42.5 about US 9.
ZELLERFELD_US_SIZES = {"42": "USM 8.5", "42.5": "USM 9"}

# Nike's SNKRS launch calendar for Great Britain. The page carries its launch data, so the
# agent reads the same page a browser does (robots.txt allows it). EU 42 = UK 7.5, EU 42.5 = UK 8.
NIKE_LAUNCH_URL = "https://www.nike.com/gb/launch?s=upcoming"
NIKE_UK_SIZES = {"42": "7.5", "42.5": "8"}

# Sneaker News' release-date calendar (all brands, with pictures and where to buy).
# This is the endpoint its own "load more" uses; robots.txt allows it.
SNEAKERNEWS_CALENDAR = ("https://sneakernews.com/wp-admin/admin-ajax.php?action=release_date_load_more"
                        "&nextpage={page}&category_name=sneaker-release&start_from=0&page_id=225762&last_month_box=&type=undefined")
SNEAKERNEWS_PAGES = 12
# Sneaker News started refusing the calendar endpoint (403) in Dec 2026, so it's switched off;
# their RSS feed is still read. Set True to try again if they open it back up.
SNEAKERNEWS_CALENDAR_ON = False
# Nice Kicks' release calendar (robots.txt allows it; its /feed is off-limits, so no RSS from there).
NICEKICKS_CALENDAR = "https://www.nicekicks.com/sneaker-release-dates/"
NICEKICKS_PAGES = 4
# Sneaker Files' release-date page (one long page, robots.txt allows it).
SNEAKERFILES_CALENDAR = "https://www.sneakerfiles.com/release-dates/"

# ---------------------------------------------------------------- news
NEWS_FEEDS = [
    ("TechCrunch", "https://techcrunch.com/category/artificial-intelligence/feed/"),
    ("The Verge", "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml"),
    ("MIT Technology Review", "https://www.technologyreview.com/topic/artificial-intelligence/feed"),
    ("Ars Technica", "https://arstechnica.com/ai/feed/"),
    ("Hugging Face", "https://huggingface.co/blog/feed.xml"),
    ("Google AI", "https://blog.google/technology/ai/rss/"),
    ("OpenAI", "https://openai.com/news/rss.xml"),
]
# Keyword -> (tag, points). A story's score is the sum of its matches.
NEWS_KEYWORDS = {
    "agent": ("Agents", 3), "agentic": ("Agents", 3),
    "fintech": ("FinTech", 4), "bank": ("FinTech", 2), "finance": ("FinTech", 3), "trading": ("FinTech", 2),
    "forecast": ("Forecasting", 4), "time series": ("Forecasting", 4),
    "uk ": ("UK", 3), "britain": ("UK", 3), "london": ("UK", 2), "ofcom": ("UK", 2), "fca": ("UK", 3),
    "open source": ("Open source", 2), "open-source": ("Open source", 2), "open model": ("Open source", 2), "open-weight": ("Open source", 2),
    "regulation": ("Policy", 2), "eu ai act": ("Policy", 3), "policy": ("Policy", 1),
    "launch": ("Launch", 1), "release": ("Launch", 1),
    "benchmark": ("Research", 1), "paper": ("Research", 1),
    "job": ("Jobs", 1), "hiring": ("Jobs", 2),
}
NEWS_MUST_READ_SCORE = 7

# ---------------------------------------------------------------- trends
TREND_TOPICS = {
    "AI agents": '"ai agent"',
    "Model Context Protocol": '"mcp server"',
    "Small language models": '"small language model"',
    "RAG": '"retrieval augmented"',
    "Voice agents": '"voice agent"',
    "AI in finance": '"llm" finance',
    "Time-series forecasting": '"time series" forecasting',
    "Computer vision": '"computer vision"',
    "Synthetic data": '"synthetic data"',
    "3D-printed footwear": '"3d printed" shoe',
}

# ---------------------------------------------------------------- jobs
JOB_SEARCHES = ["ai", "machine learning", "data analyst", "data scientist", "python", "fintech"]
JOB_SKILLS = {  # keyword -> points
    "python": 12, "machine learning": 12, "artificial intelligence": 10, " ai ": 8, "llm": 8,
    "data analyst": 10, "data scientist": 10, "analytics": 6, "sql": 6, "forecast": 8,
    "fintech": 12, "finance": 6, "financial services": 8, "power bi": 4, "dashboard": 4,
    "swift": 4, "ios": 3, "erp": 5, "solutions": 5, "acumatica": 6, "it support": 5, "reporting": 4,
}
JOB_PENALTIES = {"principal": -10, "head of": -15, "director": -20, "vp": -20, "chief": -20}  # on top of the senior penalty
JOB_PLACES = {"birmingham": 20, "west midlands": 15, "remote": 10, "united kingdom": 10, "uk": 8, "london": 4, "hybrid": 4}
JOB_MIN_SCORE = 55
JOB_MAX_AGE_DAYS = 30  # older postings are usually filled or expired
# A role's title must name one of these kinds of work, or it loses points: this keeps out
# roles that only mention Python or AI somewhere in the description.
JOB_TITLE_WORDS = [
    "data", "analyst", "analytics", "insight", "reporting", "report", "bi", "business intelligence", "ai", "artificial intelligence",
    "machine learning", "ml", "python", "developer", "software", "engineer", "automation", "systems", "system", "it",
    "support", "technical", "erp", "acumatica", "crm", "application", "solutions", "product", "fintech", "finance systems",
    "digital", "technology", "power bi", "sql", "database", "research", "graduate", "junior", "trainee", "intern", "placement",
]
JOB_LEVEL_BONUS = {"graduate": 12, "junior": 10, "entry level": 10, "entry-level": 10, "trainee": 10, "associate": 5,
                   "intern": 6, "internship": 6, "placement": 6, "apprentice": 4}
JOB_YEARS_LIMIT = 4
JOB_GENERIC_WORDS = {"and", "the", "for", "with", "role", "remote", "hybrid", "london", "birmingham", "senior", "junior", "graduate",
                     "data", "analyst", "engineer", "developer", "manager", "uk", "team", "lead", "associate", "contract", "permanent"}  # roles asking for more years of experience than this lose points
# Reed (UK) searches, near Birmingham. Needs the free REED_API_KEY secret.
JOB_REED_SEARCHES = ["data analyst", "machine learning", "artificial intelligence", "python developer", "fintech", "graduate data"]
JOB_REED_DISTANCE = 30  # miles from Birmingham
# Company career pages that publish an open job-board API (Greenhouse, Lever, Ashby). Only UK or
# remote roles are kept. Add a company with its board name from its careers page URL.
JOB_COMPANIES = {
    "greenhouse": {"monzo": "Monzo", "gocardless": "GoCardless", "tide": "Tide", "cleo": "Cleo", "deliveroo": "Deliveroo",
                   "anthropic": "Anthropic", "stabilityai": "Stability AI"},
    "lever": {"zopa": "Zopa", "palantir": "Palantir"},
    "ashby": {"faculty": "Faculty", "synthesia": "Synthesia", "elevenlabs": "ElevenLabs", "wayve": "Wayve", "oaknorth": "OakNorth",
              "multiverse": "Multiverse", "marshmallow": "Marshmallow", "paddle": "Paddle", "primer": "Primer", "snyk": "Snyk",
              "cohere": "Cohere", "openai": "OpenAI", "n8n": "n8n", "lovable": "Lovable", "granola": "Granola"},
}

# ---------------------------------------------------------------- CV matching
# Languages you can work in. Roles that need fluency in any other language are skipped.
OK_LANGUAGES = {"english"}
OTHER_LANGUAGES = ["german", "french", "dutch", "spanish", "italian", "polish", "swedish", "danish", "norwegian",
                   "finnish", "portuguese", "czech", "japanese", "mandarin", "cantonese", "korean", "arabic", "turkish", "russian"]
# Skills the scout looks for in your CV and then in each job. Add any that are missing.
SKILL_VOCAB = [
    "python", "sql", "pandas", "numpy", "scikit-learn", "pytorch", "tensorflow", "keras", "machine learning",
    "deep learning", "artificial intelligence", "generative ai", "llm", "nlp", "natural language processing",
    "computer vision", "time series", "forecasting", "statistics", "regression", "data analysis", "data analytics",
    "data visualisation", "data visualization", "power bi", "tableau", "excel", "dashboards", "etl", "data pipelines",
    "data science", "big data", "spark", "aws", "azure", "gcp", "docker", "git", "github", "api", "rest",
    "javascript", "typescript", "react", "next.js", "node", "html", "css", "tailwind", "supabase", "postgres",
    "swift", "swiftui", "ios", "mobile", "erp", "netsuite", "sap", "acumatica", "system administration", "it support", "technical support", "reporting", "dynamics", "crm", "salesforce",
    "process improvement", "automation", "business analysis", "requirements", "stakeholder", "project management",
    "agile", "scrum", "product", "ux", "finance", "fintech", "financial services", "accounting", "management accounting",
    "risk", "banking", "investment", "portfolio", "trading", "economics", "cima", "mba", "strategy", "marketing",
    "leadership", "operations", "supply chain", "logistics", "hackathon", "prototyping", "testing", "qa",
]
SKILL_LABELS = {"power bi": "Power BI", "next.js": "Next.js", "swiftui": "SwiftUI", "netsuite": "NetSuite", "pytorch": "PyTorch",
                "tensorflow": "TensorFlow", "scikit-learn": "scikit-learn", "github": "GitHub", "javascript": "JavaScript",
                "typescript": "TypeScript", "fintech": "FinTech", "llm": "LLM", "nlp": "NLP", "erp": "ERP", "cima": "CIMA",
                "mba": "MBA", "sql": "SQL", "aws": "AWS", "gcp": "GCP", "ux": "UX", "qa": "QA", "ios": "iOS", "crm": "CRM",
                "etl": "ETL", "acumatica": "Acumatica", "it support": "IT support", "sap": "SAP", "api": "API", "generative ai": "Generative AI"}


def skill_label(s: str) -> str:
    return SKILL_LABELS.get(s, s[:1].upper() + s[1:])

# --- Event scout: Birmingham in person, or online/remote anywhere ---
EVENT_NEARBY = ["birmingham", "solihull", "coventry", "wolverhampton", "west bromwich", "walsall", "dudley",
                "west midlands", "warwick", "leamington", "lichfield", "redditch", "bromsgrove", "aston", "edgbaston"]
DEVPOST_API = "https://devpost.com/api/hackathons"
DEVPOST_PAGES = 8
MLH_SEASON_URL = "https://www.mlh.com/seasons/{season}/events"
# Meetup group pages (the group's home page lists its next events). Add or remove slugs freely.
# Groups outside Birmingham only count when the event is online.
MEETUP_GROUPS = [
    "birmingham-tech-network",
    "birmingham-databricks-meetup-group",
    "birmingham-dotnet-and-xamarin-user-group",
    "fizzpop-birminghams-makerspace",
    "d365ppug",
    "agent-builders",
    "london-machine-learning-meetup-group",
    "microsoft-reactor-london",
    "databricks-practitioners-uk",
]
EVENT_KEYWORDS = {  # keyword -> points, matched on title, themes and organiser
    "ai": 12, "artificial intelligence": 12, "machine learning": 12, "ml ": 6, "llm": 12, "agent": 10, "genai": 10,
    "data": 8, "python": 8, "fintech": 12, "finance": 6, "databricks": 6, "cloud": 4, "azure": 4, "startup": 4,
    "hackathon": 10, "student": 6, "beginner": 4, "career": 4, "networking": 4, "tech": 3,
}
EVENT_ALERT_SCORE = 60
EVENT_DAYS_AHEAD = 120

# --- GitHub coach ---
GITHUB_USER = "baddbunnni"
PORTFOLIO_REPO = "baddbunnni/sunil-retrita-portfolio"
PORTFOLIO_PROJECTS_PATH = "sunil-retrita-portfolio/lib/projects.ts"
GITHUB_STALE_DAYS = 120

# --- Travel agent: cheap return flights from Birmingham within Europe ---
# Prices come from the Travelpayouts (Aviasales) Data API: free for partners, needs
# TRAVELPAYOUTS_TOKEN as a GitHub secret. They are fares other travellers found in the last
# few days, so always check the live price before booking.
TRAVEL_ORIGIN = "BHX"
TRAVEL_API = "https://api.travelpayouts.com/aviasales/v3/prices_for_dates"
TRAVEL_CITIES = "https://api.travelpayouts.com/data/en/cities.json"
TRAVEL_AIRPORTS = "https://api.travelpayouts.com/data/en/airports.json"
TRAVEL_AIRLINES = "https://api.travelpayouts.com/data/en/airlines.json"
TRAVEL_DEFAULTS = {"max_price": 100, "min_nights": 0, "max_nights": 4, "direct_only": False, "days_ahead": 90}
TRAVEL_MARKET = "uk"
EUROPE = {
    "AL", "AD", "AT", "BA", "BE", "BG", "CH", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FO", "FR", "GB", "GI", "GR",
    "HR", "HU", "IE", "IS", "IT", "LI", "LT", "LU", "LV", "MC", "MD", "ME", "MK", "MT", "NL", "NO", "PL", "PT", "RO",
    "RS", "SE", "SI", "SK", "SM", "VA", "XK",
}
TRAVEL_ALERT_PRICE = 50

# --- CV tailor (Gemini API free tier; GEMINI_API_KEY from aistudio.google.com as a GitHub secret) ---
GEMINI_MODEL = ""            # leave empty to use the newest free Flash model; or set e.g. "gemini-flash-latest"
TAILOR_AUTO_SCORE = 85       # also tailor new matches scoring at least this, without being asked
TAILOR_AUTO_PER_DAY = 2
TAILOR_MAX_PER_RUN = 6       # requests from the Jobs page are done first
