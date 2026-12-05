import type { Metadata } from "next";
import "./globals.css";
import { Frame } from "../src/frame";

export const metadata: Metadata = {
  title: "GNOPORT — Launch. Connect. Grow.",
  description: "The gateway to the Gno.land economy. Independent distribution infrastructure for projects, widgets, and liquidity.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@420;560;650&family=Space+Grotesk:wght@500;650&display=swap" rel="stylesheet" />
      </head>
      <body>
        <Frame>{children}</Frame>
      </body>
    </html>
  );
}
