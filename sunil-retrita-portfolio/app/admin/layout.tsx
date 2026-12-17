import type { Metadata } from "next";
import "./admin.css";

export const metadata: Metadata = {
  title: { absolute: "Admin" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } }
};

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return (
    <div className="adm">
      <div className="a-grid" aria-hidden="true" />
      {children}
    </div>
  );
}
