import Link from "next/link";
import { ArrowUpRight, Linkedin } from "lucide-react";

export function Footer() {
  return (
    <footer className="foot">
      <div className="container foot-in">
        <div>
          <p className="serif foot-name">Sunil Mangtani Retrita</p>
          <p className="foot-sub">Applied AI · Machine learning and data · Finance · FinTech</p>
        </div>
        <div className="foot-links">
          <Link href="/projects" className="nav-link">All projects</Link>
          <a aria-label="LinkedIn profile" href="https://www.linkedin.com/in/sunilretrita/" target="_blank" rel="noreferrer" className="nav-link inline-flex items-center gap-1.5"><Linkedin size={16} /> LinkedIn</a>
          <a href="mailto:sunilretrita@gmail.com" className="nav-link inline-flex items-center gap-1">Email <ArrowUpRight size={14} /></a>
        </div>
        <p className="foot-copy mono">© {new Date().getFullYear()} Sunil Mangtani Retrita</p>
      </div>
    </footer>
  );
}
