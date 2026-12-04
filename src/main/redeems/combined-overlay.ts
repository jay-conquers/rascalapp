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
  const cardPath = overlayAsset(prefix, "/overlay/tts-card");
  return `<div id="tts-card" style="display:none;position:absolute;left:50%;top:8%;transform:translateX(-50%);max-width:70%;color:#fff;font:600 42px var(--tts-font, system-ui, sans-serif);text-align:center;text-shadow:0 2px 6px #000"></div>
<video id="tts-clip" style="display:none;position:absolute;left:50%;top:16%;width:40%;height:40%;object-fit:contain;transform:translateX(-50%);background:transparent" playsinline></video>
<script>
  const ttsCard = document.getElementById("tts-card");
  const ttsAudio = document.createElement("audio");
  const ttsClip = document.getElementById("tts-clip");
  const ttsArt = document.createElement("img");
  const ttsText = document.createElement("div");
  ttsArt.id = "tts-card-art";
  ttsArt.alt = "";
  ttsText.id = "tts-card-text";
  document.body.append(ttsAudio);
  var ttsLegacyStyle = "display:none;position:absolute;left:50%;top:8%;transform:translateX(-50%);max-width:70%;color:#fff;font:600 42px var(--tts-font, system-ui, sans-serif);text-align:center;text-shadow:0 2px 6px #000";
  var ttsCustom = false;
  var ttsCardStyle = null;

  function ttsNum(value, fallback, min, max) {
    var numeric = Number(value);
    if (!Number.isFinite(numeric)) return fallback;
    return Math.max(min, Math.min(max, numeric));
  }

  function ttsAlign(value) {
    return value === "left" || value === "right" ? value : "center";
  }

  function ttsColor(value) {
    return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#ffffff";
  }

  function applyTtsCard(card) {
    var shown = ttsCard.style.display === "block";
    ttsCardStyle = card || null;
    if (!card || card.legacy) {
      ttsCustom = false;
      if (ttsArt.parentNode) ttsArt.remove();
      if (ttsText.parentNode) ttsText.remove();
      ttsArt.removeAttribute("src");
      ttsCard.setAttribute("style", ttsLegacyStyle);
      if (shown) ttsCard.style.display = "block";
      return;
    }
    ttsCustom = true;
    var x = ttsNum(card.x, 50, 0, 100);
    var y = ttsNum(card.y, 8, 0, 90);
    var align = ttsAlign(card.align);
    ttsCard.style.position = "absolute";
    ttsCard.style.left = x + "%";
    ttsCard.style.top = y + "%";
    ttsCard.style.width = ttsNum(card.width, 70, 10, 100) + "%";
    ttsCard.style.maxWidth = "none";
    ttsCard.style.transform = "translateX(" + (-x) + "%)";
    ttsCard.style.margin = "0";
    ttsCard.style.color = ttsColor(card.color);
    ttsCard.style.font = "600 " + ttsNum(card.fontSize, 42, 12, 160) + "px var(--tts-font, system-ui, sans-serif)";
    ttsCard.style.textAlign = align;
    ttsCard.style.textShadow = "0 2px 6px #000";
    ttsCard.style.lineHeight = "1.2";
    if (card.image) {
      ttsCard.textContent = "";
      ttsArt.style.display = "block";
      ttsArt.style.width = "100%";
      ttsArt.style.height = "auto";
      ttsArt.src = "${cardPath}?v=" + encodeURIComponent(card.rev || "");
      ttsCard.append(ttsArt);
      var textX = ttsNum(card.textX, 50, 0, 100);
      var textY = ttsNum(card.textY, 50, 0, 100);
      ttsText.style.position = "absolute";
      ttsText.style.left = textX + "%";
      ttsText.style.top = textY + "%";
      ttsText.style.width = ttsNum(card.textWidth, 90, 10, 100) + "%";
      ttsText.style.transform = "translate(" + (-textX) + "%, " + (-textY) + "%)";
      ttsText.style.textAlign = align;
      ttsText.style.textShadow = "0 2px 6px #000";
      if (!ttsText.parentNode) ttsCard.append(ttsText);
    } else {
      if (ttsArt.parentNode) ttsArt.remove();
      if (ttsText.parentNode) ttsText.remove();
      ttsArt.removeAttribute("src");
    }
  }

  function paintTtsLine(line) {
    if (ttsCustom && ttsCardStyle && ttsCardStyle.image) ttsText.textContent = line;
    else ttsCard.textContent = line;
  }

  const ttsSocket = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "${socketPath}");
  ttsSocket.onmessage = function (event) {
    let message;
    try { message = JSON.parse(event.data); } catch (err) { return; }
    if (message.type === "tts-font") {
      var oldFace = document.getElementById("tts-font-face");
      if (oldFace) oldFace.remove();
      if (!message.url) {
        document.documentElement.style.removeProperty("--tts-font");
        return;
      }
      var face = document.createElement("style");
      face.id = "tts-font-face";
      face.textContent = "@font-face{font-family:tts-card;src:url(" + JSON.stringify("${fontPath}?v=" + (message.rev || "")) + ")}";
      document.head.append(face);
      document.documentElement.style.setProperty("--tts-font", "tts-card");
      return;
    }
    if (message.type === "tts-card") {
      applyTtsCard(message);
      return;
    }
    if (message.type === "tts-volume") {
      if (typeof message.volume === "number") ttsAudio.volume = Math.max(0, Math.min(1, message.volume));
      return;
    }
    if (message.type === "tts-show") {
      if (message.card) applyTtsCard(message.card);
      paintTtsLine(message.user ? message.user + ": " + message.text : message.text);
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
