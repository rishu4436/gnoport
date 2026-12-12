import { Orbit, Sparkles, CircleDollarSign, Hexagon, Tangent, Waves } from "lucide-react";
import type { CSSProperties } from "react";
import type { WidgetView } from "./purchase";
import { Mark } from "./mark";

export function brandStyle({ primaryColor = "#c5acff" }: Pick<WidgetView, "primaryColor">) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(primaryColor.slice(i, i + 2), 16) / 255)
    .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4));
  const light = 0.2126 * r! + 0.7152 * g! + 0.0722 * b! > 0.179;
  return {
    "--brand": primaryColor,
    "--on-brand": light ? "#050508" : "#fff",
    "--accent": light ? primaryColor : "color-mix(in srgb, " + primaryColor + " 48%,white)",
  } as CSSProperties;
}

export function Coin({ symbol, src, size = 27 }: { symbol: string; src?: string; size?: number }) {
  return (
    <span className="coin" aria-hidden="true" data-token={symbol} style={{ width: size, height: size }}>
      {src ? (
        <img alt="" src={src} />
      ) : symbol === "VPTS" ? (
        <Mark size={size * 0.65} />
      ) : symbol === "GNOT" || symbol === "wugnot" ? (
        <Orbit size={size * 0.72} strokeWidth={1.7} />
      ) : symbol==="GNS" ? (
        <Waves size={size*0.65} strokeWidth={2.6} />
      ) : symbol==="ASTRO" ? (
        <Sparkles size={size*0.65} />
      ) : symbol==="tUSD" ? (
        <CircleDollarSign size={size*0.72} />
      ) : symbol==="DXV" ? (
        <Hexagon size={size*0.67} strokeWidth={2.7} />
      ) : symbol==="TAPX" ? (
        <Tangent size={size*0.62} />
      ) : (
        <span style={{ fontSize: size * 0.43 }}>{symbol.slice(0, 2)}</span>
      )}
    </span>
  );
}
