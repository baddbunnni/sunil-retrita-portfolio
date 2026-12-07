import Image from "next/image";
import Link from "next/link";
import { projects } from "@/lib/projects";

/** An inline link to a project that shows a small preview card on hover or keyboard focus. */
export function Peek({ slug, children }: { slug: string; children: React.ReactNode }) {
  const p = projects.find((x) => x.slug === slug);
  if (!p) return <>{children}</>;
  return (
    <Link href={`/projects/${p.slug}`} className="peek">
      {children}
      <span className="peek-card" aria-hidden="true">
        {p.image && <span className="peek-img"><Image src={p.image} alt="" fill sizes="260px" /></span>}
        <span className="peek-t">{p.title}</span>
        <span className="peek-s">{p.status}</span>
      </span>
    </Link>
  );
}
