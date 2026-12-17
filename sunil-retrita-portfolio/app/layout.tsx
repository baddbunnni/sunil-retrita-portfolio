import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { CommandPalette } from "@/components/command-palette";
import { introPrePaintScript } from "@/lib/intro";
import { SiteOnly } from "@/components/site-only";

const description = "Business Solutions Technician and MSc Artificial Intelligence student building software, data and AI tools for real business problems.";

export const metadata: Metadata = {
  title: {
    default: "Sunil Mangtani Retrita | Applied AI, Data, Finance & FinTech",
    template: "%s | Sunil Mangtani Retrita"
  },
  description,
  metadataBase: new URL("https://sunilretrita.co.uk"),
  icons: { icon: "/icon.svg", shortcut: "/icon.svg" },
  openGraph: {
    title: "Sunil Mangtani Retrita",
    description,
    type: "website",
    url: "https://sunilretrita.co.uk",
    siteName: "Sunil Mangtani Retrita"
  },
  twitter: { card: "summary_large_image", title: "Sunil Mangtani Retrita", description }
};

export const viewport: Viewport = { themeColor: "#07090f" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: introPrePaintScript }} />
      </head>
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        <SiteOnly><Navbar /></SiteOnly>
        <main id="main">{children}</main>
        <SiteOnly>
          <Footer />
          <CommandPalette />
        </SiteOnly>
      </body>
    </html>
  );
}
