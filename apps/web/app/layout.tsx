import type { Metadata } from "next";
import "@fontsource-variable/geist";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./globals.css";
import "./interface.css";
import "./site.css";
import "./rewards.css";
import "./markets.css";
import { Frame } from "../src/frame";

export const metadata: Metadata = {
  title: "VELPORT · Token swaps, anywhere",
  description: "Launch a project and distribute tokens with GnoSwap liquidity on VELPORT.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Frame>{children}</Frame>
      </body>
    </html>
  );
}
