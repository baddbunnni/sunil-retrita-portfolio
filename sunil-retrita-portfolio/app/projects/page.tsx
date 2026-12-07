import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { projects } from "@/lib/projects";
import { ProjectGallery } from "@/components/project-gallery";

export const metadata: Metadata = { title: "Projects", description: "Software, AI, data and product projects by Sunil Mangtani Retrita, shown as a gallery: one project per wall." };

export default function ProjectsPage() {
  return (
    <>
      <section className="gal-head">
        <div className="container gal-head-in">
          <div>
            <Link href="/" className="gal-back"><ArrowLeft size={15} /> Back home</Link>
            <p className="section-label">The gallery</p>
            <h1 className="section-title">Projects & <span className="gradient-text">experiments.</span></h1>
          </div>
        </div>
      </section>
      <ProjectGallery projects={projects} />
      <section className="container gal-index" aria-labelledby="index-title">
        <h2 id="index-title" className="mono">Index</h2>
        <ol>
          {projects.map((p) => (
            <li key={p.slug}>
              <Link href={`/projects/${p.slug}`}><span>{p.title}</span><small>{p.status}</small><ArrowUpRight size={15} /></Link>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
