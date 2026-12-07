import type { Metadata } from "next";
import "./globals.css";
import { Frame } from "../src/frame";

export const metadata: Metadata = {
  title: "VELPORT · Build on Gno.land",
  description: "Launch a project and distribute tokens with GnoSwap liquidity on VELPORT.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400..700&family=Space+Grotesk:wght@400..700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <Frame>{children}</Frame>
      </body>
    </html>
  );
}
