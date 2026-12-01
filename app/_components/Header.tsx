import Image from "next/image";
import { content } from "@/lib/content";
import { Button } from "./Button";

export function Header() {
  const { site, header } = content;
  return (
    <header className="site-header on-court">
      <div className="container site-header-inner">
        <span className="wordmark">
          <Image src="/logo.svg" alt="" width={30} height={30} priority />
          {site.name}
        </span>
        <nav className="site-nav" aria-label={header.navLabel}>
          <ul className="nav-links">
            {header.nav.map((item) => (
              <li key={item.href}>
                <a className="nav-link" href={item.href}>
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
          <Button variant="ball" href="#waitlist">
            {header.cta}
          </Button>
        </nav>
      </div>
    </header>
  );
}
