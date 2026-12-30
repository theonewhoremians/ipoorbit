import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#050507",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  title: "IPO Orbit — Discover what's next",
  description: "Explore upcoming Indian IPOs, issue details, key dates and company news in one place.",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg?v=2",
    shortcut: "/favicon.svg?v=2",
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
        <link rel="stylesheet" href="/ipoorbit-calendar.css?v=2" />
        <link rel="stylesheet" href="/ipoorbit-market.css?v=4" />
        <link rel="stylesheet" href="/ipoorbit-animations.css?v=6" />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
