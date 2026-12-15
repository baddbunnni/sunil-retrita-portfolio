import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Linkedin, Mail, Quote } from "lucide-react";
import { MetroMap } from "@/components/metro-map";
import { Ticket } from "@/components/ticket";
import { Peek } from "@/components/peek";
import { IntroOverlay } from "@/components/intro-overlay";
import { TickerTape, type Tick } from "@/components/ticker-tape";
import { Tilt } from "@/components/tilt";
import { TrackRecord, type Entry } from "@/components/track-record";
import { ZoomableImage } from "@/components/zoomable-image";
import { CopyEmail } from "@/components/copy-email";
import { BcuViz, CareViz, ChurnViz, GbpViz, JarvisViz, PodViz, PodiumViz, TokeViz } from "@/components/holding-viz";
import { projects } from "@/lib/projects";
import { milestones } from "@/lib/milestones";

const responsibleFuturesCertificate = { src: "/responsible-futures-certificate.jpg", alt: "NUS Responsible Futures certificate confirming that Sunil Mangtani Retrita attended auditor training from 28 to 30 April 2020", caption: "Responsible Futures auditor training certificate, April 2020", width: 1200, height: 1698 };
const futureBiteCertificate = projects.find((p) => p.slug === "futurebite-hackathon")?.certificate;

const ticks: Tick[] = [
  { sym: "POD", text: "Proof of Delivery app live on the App Store", tone: "up" },
  { sym: "GBPUSD", text: "Naive baseline wins: R² 0.982, no model beat it", tone: "flat" },
  { sym: "CHURN", text: "243,787 subscribers analysed · 18.1% cancel", tone: "up" },
  { sym: "JRVS", text: "Glasses assistant: idea to prototype in 2 days, stopped on evidence", tone: "down" },
  { sym: "TOKE", text: "Licensed-taxi booking for Las Palmas · in development", tone: "flat" },
  { sym: "BCUPG", text: "Postgraduate Society website live", tone: "up" },
  { sym: "FBITE", text: "Third place, FutureBite Hackathon", tone: "up" },
  { sym: "CARE", text: "Care Home Monitor: live IoT dashboard built in a day", tone: "up" },
  { sym: "CIMA", text: "Certificate in Business Accounting", tone: "up" },
  { sym: "MSC.AI", text: "MSc Artificial Intelligence, expected 2027", tone: "up" }
];

type Holding = { slug: string; span: string; pill: [string, string]; metric: string; viz: React.ReactNode };
const holdings: Holding[] = [
  { slug: "gbp-usd-forecasting", span: "h-wide", pill: ["research", "MSc research"], metric: "Best R² 0.982 belonged to the naive baseline", viz: <GbpViz /> },
  { slug: "proof-of-delivery-app", span: "h-mid", pill: ["live", "Live on the App Store"], metric: "Rebuilt in SwiftUI", viz: <PodViz /> },
  { slug: "subscription-churn-dashboard", span: "h-third", pill: ["live", "Live dashboard"], metric: "243,787 customers · 22.1 pp gap", viz: <ChurnViz /> },
  { slug: "jarvis-ai-glasses-assistant", span: "h-third", pill: ["closed", "Stopped on evidence"], metric: "150+ automated tests", viz: <JarvisViz /> },
  { slug: "toke-taxi-app", span: "h-third", pill: ["concept", "In development"], metric: "Las Palmas de Gran Canaria", viz: <TokeViz /> },
  { slug: "bcu-postgraduate-society-website", span: "h-third", pill: ["live", "Live"], metric: "Built as society president", viz: <BcuViz /> },
  { slug: "futurebite-hackathon", span: "h-third", pill: ["prize", "Third place"], metric: "Team 9 · Career Navigator", viz: <PodiumViz /> },
  { slug: "care-home-monitor", span: "h-third", pill: ["live", "Built in a day"], metric: "Live IoT feed · green, amber, red", viz: <CareViz /> }
];

const focusAreas = [
  { title: "Applied AI & solutions", text: "Practical software that uses AI to improve workflows, products and business decisions." },
  { title: "Machine learning & data", text: "Time-series evaluation, honest baselines and dashboards that make a large dataset readable." },
  { title: "FinTech", text: "Data and models in support of financial decisions, starting with whether interest rates can forecast GBP/USD." }
];

const mscModules = ["Computing for AI", "Machine Learning", "Generative AI for NLP", "Computer Vision", "Data Visualisation", "Impact of AI", "Individual Master’s Project"];
const mbaModules = ["Strategy and Sustainability in the Global Economy", "Strategic Resourcing and Talent Management", "Financial Decision Making for Managers", "Strategic Marketing in the Digital Economy", "International Operations Management", "Innovation, Entrepreneurship and Delivering Change", "Research Methods"];
const baModules = ["Business World", "Finance for Business", "Marketing Principles and Planning", "People Management in Organisations", "Enterprise Creation and Planning", "Entrepreneurial Leadership", "Logistics and Supply Chain Systems", "Responsible and Ethical Organisations", "Contemporary Issues in Organisations", "Human Resource Management & Development"];

const entries: Entry[] = [
  { when: "Sep 2026 – exp. 2027", kind: "Current study", title: "MSc Artificial Intelligence", org: "Birmingham City University", body: "AI, programming, data visualisation and machine learning, with a focus on applying AI to business and financial services. Alongside the course, I’m reading independently on risk management in FinTech and portfolio analysis.", modules: mscModules },
  { when: "Nov 2026 – present", kind: "Leadership", title: "President, BCU Postgraduate Society", org: "Birmingham City University", body: "Lead the society for postgraduate students across the university. Recruited its first committee and course presidents, and designed and built the society's website: volunteer roles, events and a curated board of graduate jobs, internships and funding in one place." },
  { when: "Jan 2025 – present", kind: "Current role", title: "Business Solutions Technician", org: "Business systems · Process improvement · Software development", body: "Support business operations through system and process improvements across cloud ERP workflows and internal tools. Rebuilt the company's iOS proof-of-delivery app in SwiftUI, adding QR-based shipment identification, recipient acknowledgement and delivery-record submission." },
  { when: "Sep 2022", kind: "Professional qualification", title: "CIMA Certificate in Business Accounting", org: "Chartered Institute of Management Accountants", body: "CIMA's foundation qualification in management accounting.", subjects: [{ code: "BA1", title: "Fundamentals of Business Economics" }, { code: "BA2", title: "Fundamentals of Management Accounting" }, { code: "BA3", title: "Fundamentals of Financial Accounting" }, { code: "BA4", title: "Fundamentals of Ethics, Corporate Governance and Business Law" }] },
  { when: "2020", kind: "Postgraduate education", title: "Master of Business Administration (MBA)", org: "University of Worcester", body: "A strategic, international view of business, completed with a dissertation on how streetwear brands position themselves as luxury.", modules: mbaModules },
  { when: "Jan – Mar 2020", kind: "Finance experience", title: "Finance Intern", org: "Southco Inc. · SAP environment", body: "Accounts Payable, Credit Control and General Ledger across multiple currencies in SAP. Completed as part of the MBA and closed with a presentation to the finance team and senior managers; the placement ended slightly early due to Covid-19." },
  { when: "Feb 2019", kind: "Leadership", title: "Co-founder and Vice President, Indian Society", org: "University of Worcester", body: "Co-founded the university's Indian Society and helped run its first events, including the launch event and a campus Holi celebration." },
  { when: "2018", kind: "Undergraduate education", title: "BA (Hons) Business Management", org: "Manchester Metropolitan University", body: "A broad grounding in how organisations run, from finance and marketing to people, operations and enterprise.", modules: baModules }
];

const testimonials = [
  { quote: "Sunil has a strong technical aptitude and consistently demonstrates the ability to learn new concepts quickly and apply them effectively.", role: "Finance Director", org: "FP Group", context: "Line manager since July 2022" },
  { quote: "Sunil is naturally inquisitive, the exact mindset a young software / hardware engineer requires.", role: "Operations Director", org: "FP Group", context: "Finance team, then IT" },
  { quote: "A very capable young man. Always asking questions and willing to learn.", role: "Line manager", org: "Southco Inc.", context: "Finance internship" },
  { quote: "He was able to make a worthy and significant contribution during his time there… I recommend him to you unreservedly.", role: "Work Placement Tutor", org: "University of Worcester", context: "Finance internship" },
  { quote: "The audit process… would not have been possible without the dedication and professionalism demonstrated by Sunil.", role: "Director of Education", org: "SOS-UK", context: "Responsible Futures audit" }
];

const toolkit = [
  { title: "Software development", items: ["SwiftUI", "iOS", "TypeScript", "Next.js", "Tailwind CSS"] },
  { title: "Machine learning", items: ["Python", "PyTorch", "scikit-learn", "Jupyter", "Google Colab", "Regression and tree models", "K-Means", "Baseline evaluation"] },
  { title: "Time-series analysis", items: ["Chronological splits", "Naive baselines", "Direction accuracy", "Distribution shift"] },
  { title: "Data & visualisation", items: ["pandas", "Streamlit", "Altair", "Matplotlib", "Linked dashboards"] },
  { title: "Data, backend & deployment", items: ["SQL", "Supabase", "APIs", "Git and GitHub", "Vercel", "Azure (learning)"] },
  { title: "Business & finance", items: ["SAP exposure", "Acumatica", "Process improvement", "Financial decisions", "CIMA Certificate"] }
];

export default function Home() {
  const byslug = Object.fromEntries(projects.map((p) => [p.slug, p]));
  return (
    <>
      <IntroOverlay />
      {/* ---------- Hero ---------- */}
      <section className="hero">
        <div className="container">
          <div className="hero-top">
            <div className="hero-id">
              <Image src="/sunil-profile.jpg" alt="Sunil Mangtani Retrita" width={64} height={64} className="hero-avatar" priority />
              <div>
                <span className="mono hero-sym">SMR <b>▲ {milestones.length} stations since 2018</b></span>
                <span className="hero-role">Business Solutions Technician · Applied AI, data and FinTech</span>
              </div>
            </div>
            <span className="eyebrow"><span className="eyebrow-dot" /> MSc Artificial Intelligence · Birmingham City University</span>
          </div>

          <div className="hero-grid">
            <div>
              <h1 className="hero-name">Sunil Mangtani <em>Retrita</em></h1>
              <p className="hero-line">I build software, data and AI tools for real business problems, and I test them honestly.</p>
              <div className="hero-acts">
                <a href="#holdings" className="btn-primary">See the holdings <ArrowRight size={16} /></a>
                <a href="https://www.linkedin.com/in/sunilretrita/" target="_blank" rel="noreferrer" className="btn-secondary">Let’s connect <Linkedin size={16} /></a>
              </div>
            </div>
            <Ticket />
          </div>

          <MetroMap />
        </div>
      </section>

      <TickerTape items={ticks} />

      {/* ---------- About ---------- */}
      <section id="about" className="section">
        <div className="container about">
          <div>
            <h2 className="section-title">Business context. <span className="gradient-text">Technical curiosity.</span></h2>
          </div>
          <div className="about-text">
            <p className="about-lead">My background is <mark>business and finance</mark>. My focus now is <mark>applied AI</mark>, software, machine learning and FinTech.</p>
            <p className="about-body">
              I turn real business needs into software people actually use, from <Peek slug="proof-of-delivery-app">an iPad app now on the App Store</Peek> to <Peek slug="bcu-postgraduate-society-website">the Postgraduate Society’s website</Peek>. With data, I test ideas honestly: <Peek slug="gbp-usd-forecasting">a forecasting model</Peek> is checked against a simple baseline, and <Peek slug="subscription-churn-dashboard">a dashboard</Peek> shows who is likely to cancel, not just how many.
            </p>
          </div>
          <div className="focus">
            {focusAreas.map((f) => <div key={f.title}><h3 className="serif">{f.title}</h3><p>{f.text}</p></div>)}
          </div>
        </div>
      </section>

      {/* ---------- Holdings ---------- */}
      <section id="holdings" className="section holdings-sec">
        <div className="container">
          <div className="sec-head">
            <div><p className="section-label">Holdings</p><h2 className="section-title">Eight positions, <span className="gradient-text">each one live.</span></h2></div>
            <p className="section-copy">Every card runs something real: the actual GBP/USD test data, the churn rates from the dashboard, the scan-and-sign flow of the delivery app. Statuses are honest, including the one I closed.</p>
          </div>
          <div className="holdings">
            {holdings.map((h) => {
              const p = byslug[h.slug];
              if (!p) return null;
              return (
                <Tilt key={h.slug} className={h.span}>
                  <div className="viz">{h.viz}</div>
                  <div className="h-body">
                    <div className="h-meta"><span className={`pill ${h.pill[0]}`}>{h.pill[1]}</span><span className="mono h-cat">{p.category}</span></div>
                    <h3><Link href={`/projects/${p.slug}`}>{p.title}</Link></h3>
                    <p>{p.summary}</p>
                    <div className="h-foot">
                      <span className="mono">{h.metric}</span>
                      <Link href={`/projects/${p.slug}`} className="h-link">Case study <ArrowUpRight size={15} /></Link>
                    </div>
                  </div>
                </Tilt>
              );
            })}
          </div>
          <div className="holdings-more">
            <Link href="/projects" className="btn-secondary">All projects <ArrowUpRight size={15} /></Link>
          </div>
        </div>
      </section>

      {/* ---------- Track record ---------- */}
      <section id="track-record" className="section">
        <div className="container tr-grid">
          <div className="tr-head">
            <p className="section-label">Track record</p>
            <h2 className="section-title">Experience <span className="gradient-text">& education.</span></h2>
            <p className="section-copy">Business systems, finance, student leadership and formal study in management and artificial intelligence, newest first.</p>
          </div>
          <TrackRecord entries={entries} />
        </div>
      </section>

      {/* ---------- Recognition ---------- */}
      <section id="recognition" className="section band">
        <div className="container">
          <p className="section-label">Recognition</p>
          <h2 className="section-title">Awards <span className="gradient-text">& achievements.</span></h2>
          <div className="awards">
            <article className="panel award">
              <div className="award-top"><Image src="/graduate-plus-bronze.png" alt="BCU Graduate+ Bronze Award badge" width={66} height={64} className="h-16 w-[66px] object-contain" /><span className="mono">Nov 2026</span></div>
              <h3 className="serif">Graduate+ Bronze Award</h3>
              <p className="award-org">Birmingham City University</p>
              <p>Recognition for employability and personal development activities completed alongside study.</p>
            </article>
            <article className="panel award">
              <div className="award-top"><span className="serif award-big">3rd</span><span className="mono">Oct 2026</span></div>
              <h3 className="serif">Third place, FutureBite Hackathon</h3>
              <p className="award-org">Mondelēz and the Food and Drink Federation</p>
              <p>Placed third with Team 9 for a Career Navigator concept that makes food engineering careers easier to discover.</p>
              <div className="award-links">{futureBiteCertificate && <ZoomableImage image={futureBiteCertificate} sizes="72px" label="View certificate" />}<Link href="/projects/futurebite-hackathon" className="h-link">See the project <ArrowUpRight size={14} /></Link></div>
            </article>
            <article className="panel award">
              <div className="award-top"><span className="serif award-big">Audit</span><span className="mono">Apr 2020</span></div>
              <h3 className="serif">Responsible Futures Student Auditor</h3>
              <p className="award-org">NUS and SOS-UK · University of Worcester</p>
              <p>Trained as an auditor for the national sustainability accreditation in education. In a three-day joint audit with Coventry University, led the documentary evidence review, interviewed staff and presented findings to university and students’ union leaders.</p>
              <div className="award-links"><ZoomableImage image={responsibleFuturesCertificate} sizes="72px" label="View certificate" /></div>
            </article>
          </div>
        </div>
      </section>

      {/* ---------- References ---------- */}
      <section id="references" className="section">
        <div className="container">
          <p className="section-label">References</p>
          <h2 className="section-title">In their <span className="gradient-text">words.</span></h2>
          <div className="refs-marquee">
            <div className="refs-track">
              {[0, 1].map((copy) => testimonials.map(({ quote, role, org, context }, i) => (
                <figure key={`${copy}-${i}`} className="ref" aria-hidden={copy === 1 ? true : undefined}>
                  <Quote size={20} className="ref-q" aria-hidden="true" />
                  <blockquote>“{quote}”</blockquote>
                  <figcaption><b>{role}</b>, {org}<span>{context}</span></figcaption>
                </figure>
              )))}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Toolkit ---------- */}
      <section id="toolkit" className="section band">
        <div className="container about">
          <div>
            <p className="section-label">Toolkit</p>
            <h2 className="section-title">Tools I use <span className="gradient-text">and am learning.</span></h2>
          </div>
          <div className="tools">
            {toolkit.map((t) => (
              <div key={t.title} className="tool">
                <h3>{t.title}</h3>
                <ul>{t.items.map((i) => <li key={i}>{i}</li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Contact ---------- */}
      <section id="contact" className="section">
        <div className="container">
          <div className="cta">
            <div>
              <p className="section-label">Contact</p>
              <h2 className="cta-title">Interested in building <em>something useful?</em></h2>
              <p className="section-copy">I’m keen to connect with people working across software, AI, data, finance and FinTech.</p>
            </div>
            <div className="cta-acts">
              <CopyEmail />
              <div className="flex flex-wrap gap-3">
                <a className="btn-primary" href="mailto:sunilretrita@gmail.com">Email me <Mail size={16} /></a>
                <a className="btn-secondary" href="https://www.linkedin.com/in/sunilretrita/" target="_blank" rel="noreferrer">LinkedIn <Linkedin size={16} /></a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
