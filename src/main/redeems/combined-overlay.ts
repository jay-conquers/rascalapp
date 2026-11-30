import { overlayAsset } from "../../shared/overlay-address";

export type OverlayLayer = "both" | "chat" | "alerts";

/**
 * One browser source for chat and alerts.
 * Alert audio stays in the top document, which is what OBS controls.
 * Chat is the same page as /overlay/chat, framed behind the alerts.
 * layer=chat and layer=alerts return those pages unchanged.
 */
export function buildCombinedOverlay(input: {
  alertsHtml: string;
  chatHtml: string;
  layer: OverlayLayer;
  preset: string;
  /** Empty on the desktop, so the iframe address stays /overlay/chat. */
  prefix?: string;
}): string {
  if (input.layer === "chat" || !input.alertsHtml) return input.chatHtml;
  if (input.layer === "alerts") return input.alertsHtml;
  const query = input.preset ? `?preset=${encodeURIComponent(input.preset)}` : "";
  const frame =
    `<iframe title="Chat" src="${overlayAsset(input.prefix ?? "", "/overlay/chat")}${query}" allow="autoplay" ` +
    `style="position:absolute;left:0;top:0;width:1920px;height:1080px;border:0;background:transparent;pointer-events:none"></iframe>`;
  if (input.alertsHtml.includes("<body>")) return input.alertsHtml.replace("<body>", `<body>${frame}`);
  return `${frame}${input.alertsHtml}`;
}

export function overlayLayer(value: string | null): OverlayLayer {
  const layer = (value ?? "").toLowerCase();
  if (layer === "chat" || layer === "alerts") return layer;
  return "both";
}
