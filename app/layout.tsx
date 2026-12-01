import type { Metadata } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import { content } from "@/lib/content";
import "./globals.css";

// Variable font (covers the 600 and 800 weights the design uses) with the
// optical-size axis, so large headings get Bricolage's display cut.
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  axes: ["opsz"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: content.site.title,
  description: content.site.description,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bricolage.variable} ${inter.variable}`}>
      <body>{children}</body>
    </html>
  );
}
