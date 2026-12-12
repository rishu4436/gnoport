import type { WidgetConfig } from "@velport/database";

// Studio re-encodes uploads locally. Never fetch remote images or accept active SVG content.
function image(value: unknown, limit: number) {
  if (value === "") return "";
  if (
    typeof value !== "string" ||
    value.length > limit ||
    !/^data:image\/webp;base64,[a-zA-Z0-9+/]+={0,2}$/.test(value)
  ) {
    throw new Error("Choose a smaller PNG, JPEG or WebP image in Studio.");
  }
  const bytes = Buffer.from(value.slice(23), "base64");
  if (
    bytes.length < 20 ||
    bytes.toString("ascii", 0, 4) !== "RIFF" ||
    bytes.readUInt32LE(4) + 8 !== bytes.length ||
    bytes.toString("ascii", 8, 15) !== "WEBPVP8"
  ) {
    throw new Error("Invalid image. Upload it again in Studio.");
  }
  return value;
}

export function widgetBrand(body: object) {
  const data = body as Record<string, unknown>;
  const changes: Partial<Pick<WidgetConfig, "primaryColor" | "logo" | "banner" | "launcher" | "placement" | "showBridge">> = {};
  if (data.showBridge !== undefined) {
    if (typeof data.showBridge !== "boolean") throw new Error("Choose whether to show bridge estimates.");
    changes.showBridge = data.showBridge;
  }
  if (data.primaryColor !== undefined) {
    if (typeof data.primaryColor !== "string" || !/^#[a-f0-9]{6}$/i.test(data.primaryColor))
      throw new Error("Choose a six-digit hex color.");
    changes.primaryColor = data.primaryColor;
  }
  if (data.logo !== undefined) changes.logo = image(data.logo, 60000);
  if (data.banner !== undefined) changes.banner = image(data.banner, 240000);
  if (data.launcher !== undefined) {
    if (data.launcher !== "pill" && data.launcher !== "outline" && data.launcher !== "icon")
      throw new Error("Unknown launcher style.");
    changes.launcher = data.launcher;
  }
  if (data.placement !== undefined) {
    if (data.placement !== "left" && data.placement !== "right") throw new Error("Unknown launcher position.");
    changes.placement = data.placement;
  }
  return changes;
}
