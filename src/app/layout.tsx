import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Squirrel Kombat",
  description: "A web remake of Monkey Farm Software's 1999 Mac fighting game Squirrel Kombat, rebuilt from the original resources and code.",
};

export const viewport: Viewport = { themeColor: "#000000" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
