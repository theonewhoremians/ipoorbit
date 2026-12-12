import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IPO Orbit — Discover what's next",
  description: "Explore upcoming Indian IPOs, issue details, key dates and company news in one place.",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="/ipoorbit-calendar.css" />
        <link rel="stylesheet" href="/ipoorbit-market.css?v=1" />
        <link rel="stylesheet" href="/ipoorbit-animations.css?v=5" />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
