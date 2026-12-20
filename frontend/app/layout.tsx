import type { Metadata } from "next";
import Link from "next/link";
import { demonstrationVisible } from "@wos/backend";
import { LogoMark } from "@/components/Logo";
import "./globals.css";

// Indexing stays OFF until the founder approves public launch (WOS_ALLOW_INDEXING=true).
const allowIndexing = process.env.WOS_ALLOW_INDEXING === "true";

export const metadata: Metadata = {
  title: { default: "WOS — The Human Casualty Register", template: "%s · WOS" },
  description:
    "A public record of who died, what happened, who was responsible where evidence establishes it, and where the information comes from.",
  robots: allowIndexing ? { index: true, follow: true } : { index: false, follow: false },
};

const NAV = [
  ["/archive", "Historical Archive"],
  ["/daily-register", "Daily Register"],
  ["/search", "Search"],
  ["/submit", "Submit"],
  ["/methodology", "Methodology"],
  ["/about", "About"],
] as const;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const showDemoStrip = demonstrationVisible();
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        {showDemoStrip ? (
          <aside className="site-demo-strip" aria-label="Environment notice">
            Development build — demonstration records may appear and are labelled DEMONSTRATION
            DATA.
          </aside>
        ) : null}
        <header className="site-header">
          <div className="wrap">
            <Link href="/" className="brand">
              <LogoMark />
              <span>
                <span className="brand-name">WOS</span>
                <span className="brand-sub">The Human Casualty Register</span>
              </span>
            </Link>
            <nav className="site-nav" aria-label="Main">
              <ul>
                {NAV.map(([href, label]) => (
                  <li key={href}>
                    <Link href={href}>{label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </header>
        <main id="main">
          <div className="wrap">{children}</div>
        </main>
        <footer className="site-footer">
          <div className="wrap">
            <div>
              <p className="motto">
                A public record. Evidence before attribution. History without erasure.
              </p>
              <p>WOS — Wall of Shame</p>
            </div>
            <div>
              <ul>
                <li>
                  <Link href="/methodology">Methodology</Link>
                </li>
                <li>
                  <Link href="/evidence-standards">Evidence standards</Link>
                </li>
                <li>
                  <Link href="/corrections">Corrections</Link>
                </li>
              </ul>
            </div>
            <div>
              <ul>
                <li>
                  <Link href="/learn">Educational resources</Link>
                </li>
                <li>
                  <Link href="/submit">Submit an incident</Link>
                </li>
                <li>
                  <Link href="/about">About WOS</Link>
                </li>
              </ul>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
