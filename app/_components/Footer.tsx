import { content } from "@/lib/content";

export function Footer() {
  const { footer } = content;
  return (
    <footer className="site-footer">
      <div className="container site-footer-inner">
        <p className="footer-legal">{footer.legal}</p>
        <ul className="footer-links">
          <li>
            <a className="footer-link" href="#faq">
              {footer.faq}
            </a>
          </li>
          <li>
            <a className="footer-link" href={`mailto:${footer.email}`}>
              {footer.email}
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
