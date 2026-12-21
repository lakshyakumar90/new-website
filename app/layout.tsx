import type { Metadata } from "next";
import { Geist_Mono, Inter_Tight } from "next/font/google";
import "./globals.css";

const interTight = Inter_Tight({
  variable: "--font-inter-tight",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.ophanimtechnologies.com"),
  title:
    "Ophanim Technologies — Web Development, SEO, Local SEO & AI Automation",
  description:
    "Ophanim Technologies helps ambitious businesses in the USA and Canada grow with technical SEO, Local SEO, AI automation, autonomous AI agents, custom web development, and high-converting e-commerce.",
  openGraph: {
    title: "Ophanim Technologies — Built to Rank. Ready to Scale.",
    description:
      "Full-stack growth systems: Web Development, SEO, Local SEO, AI Automation, AI Agents, and Paid Ads for the USA & Canada.",
    url: "https://www.ophanimtechnologies.com",
    siteName: "Ophanim Technologies",
    type: "website",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${interTight.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
