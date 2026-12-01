import { overlayAsset } from "../../shared/overlay-address";

export type OverlayLayer = "both" | "chat" | "alerts" | "tts";

/**
 * One browser source for chat, alerts, and speech.
 * Alert audio and TTS audio stay in the top document, which is what OBS controls.
 * Chat is the same page as /overlay/chat, framed behind the alerts.
 * layer=chat and layer=alerts return those pages unchanged.
 * layer=tts is an optional extra page. The default combined page already includes speech.
 */
export function buildCombinedOverlay(input: {
  alertsHtml: string;
  chatHtml: string;
  layer: OverlayLayer;
  preset: string;
  /** Empty on the desktop, so the iframe address stays /overlay/chat. */
  prefix?: string;
}): string {
  const prefix = input.prefix ?? "";
  if (input.layer === "tts") return buildTtsOverlayPage(prefix);
  if (input.layer === "chat" || !input.alertsHtml) return input.chatHtml;
  if (input.layer === "alerts") return input.alertsHtml;
  const query = input.preset ? `?preset=${encodeURIComponent(input.preset)}` : "";
  const frame =
    `<iframe title="Chat" src="${overlayAsset(prefix, "/overlay/chat")}${query}" allow="autoplay" ` +
    `style="position:absolute;left:0;top:0;width:1920px;height:1080px;border:0;background:transparent;pointer-events:none"></iframe>`;
  const withChat = input.alertsHtml.includes("<body>")
    ? input.alertsHtml.replace("<body>", `<body>${frame}`)
    : `${frame}${input.alertsHtml}`;
  return withChat.includes("</body>")
    ? withChat.replace("</body>", `${ttsLayerMarkup(prefix)}</body>`)
    : `${withChat}${ttsLayerMarkup(prefix)}`;
}

export function overlayLayer(value: string | null): OverlayLayer {
  const layer = (value ?? "").toLowerCase();
  if (layer === "chat" || layer === "alerts" || layer === "tts") return layer;
  return "both";
}

/** Optional page. OBS does not need it when /overlay is already added. */
export function buildTtsOverlayPage(prefix = ""): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Cache-Control" content="no-store" />
  <title>Speech</title>
</head>
<body style="margin:0;background:transparent">${ttsLayerMarkup(prefix)}</body>
</html>`;
}

function ttsLayerMarkup(prefix: string): string {
  const socketPath = overlayAsset(prefix, "/ws/tts");
  const fontPath = overlayAsset(prefix, "/overlay/tts-font");
  return `<div id="tts-card" style="display:none;position:absolute;left:50%;top:8%;transform:translateX(-50%);max-width:70%;color:#fff;font:600 42px var(--tts-font, system-ui, sans-serif);text-align:center;text-shadow:0 2px 6px #000"></div>
<video id="tts-clip" style="display:none;position:absolute;left:50%;top:16%;width:40%;height:40%;object-fit:contain;transform:translateX(-50%);background:transparent" playsinline></video>
<script>
  const ttsCard = document.getElementById("tts-card");
  const ttsAudio = document.createElement("audio");
  const ttsClip = document.getElementById("tts-clip");
  document.body.append(ttsAudio);
  const ttsSocket = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "${socketPath}");
  ttsSocket.onmessage = function (event) {
    let message;
    try { message = JSON.parse(event.data); } catch (err) { return; }
    if (message.type === "tts-font" && message.url) {
      const face = document.createElement("style");
      face.textContent = "@font-face{font-family:tts-card;src:url(" + JSON.stringify("${fontPath}") + ")}";
      document.head.append(face);
      document.documentElement.style.setProperty("--tts-font", "tts-card");
      return;
    }
    if (message.type === "tts-show") {
      ttsCard.textContent = message.user ? message.user + ": " + message.text : message.text;
      ttsCard.style.display = "block";
      ttsAudio.volume = typeof message.volume === "number" ? Math.max(0, Math.min(1, message.volume)) : 1;
      ttsAudio.src = message.audio || "";
      const done = function () {
        ttsCard.style.display = "none";
        if (ttsSocket.readyState === 1) ttsSocket.send(JSON.stringify({ type: "tts-done", id: message.id || "" }));
      };
      ttsAudio.onended = done;
      ttsAudio.onerror = done;
      if (message.audio) ttsAudio.play().catch(done);
      else done();
      return;
    }
    if (message.type === "clip-show" && message.url) {
      ttsClip.src = message.url;
      ttsClip.style.display = "block";
      ttsClip.onended = function () { ttsClip.style.display = "none"; ttsClip.removeAttribute("src"); };
      ttsClip.play().catch(function () { ttsClip.style.display = "none"; });
    }
  };
</script>`;
}
