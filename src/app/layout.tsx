import type { Metadata, Viewport } from "next";
import "./globals.css";

const title = "Squirrel Kombat";
const description =
  "Play Monkey Farm Software's 1999 Mac fighting game in your browser: 12 squirrel fighters, 48 special moves, rebuilt from the original art, sound and code.";

export const metadata: Metadata = {
  // On Vercel, Next.js falls back to the deployment URL; set NEXT_PUBLIC_SITE_URL for a custom domain.
  metadataBase: process.env.NEXT_PUBLIC_SITE_URL ? new URL(process.env.NEXT_PUBLIC_SITE_URL) : undefined,
  title,
  description,
  openGraph: { title, description, type: "website", siteName: title },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = { themeColor: "#000000" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
