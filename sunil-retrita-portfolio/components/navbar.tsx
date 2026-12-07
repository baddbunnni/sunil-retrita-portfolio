"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, X, ArrowUpRight, Search } from "lucide-react";
import { CV_MAIL } from "@/components/command-palette";

const links = [
  { href: "/#holdings", label: "Holdings" },
  { href: "/#track-record", label: "Track record" },
  { href: "/#toolkit", label: "Toolkit" },
  { href: "/#contact", label: "Contact" }
];

const openPalette = () => window.dispatchEvent(new Event("open-palette"));

export function Navbar() {
  const [open, setOpen] = useState(false);
  return (
    <header className="nav">
      <div className="container nav-in">
        <Link href="/" className="nav-brand" aria-label="Sunil Mangtani Retrita, home">
          <span className="nav-sym mono">SMR</span>
          <span className="nav-name">Sunil Mangtani Retrita</span>
        </Link>
        <nav className="nav-links" aria-label="Main">
          {links.map((link) => <Link key={link.href} className="nav-link" href={link.href}>{link.label}</Link>)}
        </nav>
        <button type="button" className="nav-k" onClick={openPalette} aria-label="Search and jump to (Command K)">
          <Search size={15} /><span>Jump to</span><kbd className="mono">⌘K</kbd>
        </button>
        <a className="btn-primary nav-cv" href={CV_MAIL}>Request CV <ArrowUpRight size={15} /></a>
        <button aria-label={open ? "Close navigation" : "Open navigation"} aria-expanded={open} onClick={() => setOpen(!open)} className="nav-burger">
          {open ? <X size={19} /> : <Menu size={19} />}
        </button>
      </div>
      {open && (
        <nav className="container nav-mobile" aria-label="Mobile">
          {links.map((link) => <Link key={link.href} onClick={() => setOpen(false)} className="nav-link" href={link.href}>{link.label}</Link>)}
          <button type="button" className="btn-secondary" onClick={() => { setOpen(false); openPalette(); }}><Search size={15} /> Jump to anything</button>
          <a className="btn-primary" href={CV_MAIL}>Request CV <ArrowUpRight size={15} /></a>
        </nav>
      )}
    </header>
  );
}
