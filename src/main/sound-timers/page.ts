import { brand } from "../../shared/brand";
import { overlayAsset } from "../../shared/overlay-address";
import { SOUND_TIMER_MEDIA, SOUND_TIMER_SOCKET } from "../../shared/sound-timers";
import { bakeOverlayPage } from "../redeems/overlay-page";

/** A blank page that only plays Sound Timers audio. It does not load the alerts socket. */
export function buildSoundTimerPage(version: string, prefix = ""): { html: string; hash: string } {
  return bakeOverlayPage(pageTemplate(prefix), version);
}

function pageTemplate(prefix: string): string {
  const socketPath = overlayAsset(prefix, SOUND_TIMER_SOCKET);
  const mediaPath = overlayAsset(prefix, SOUND_TIMER_MEDIA);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Cache-Control" content="no-store" />
  <title>${brand.displayName} sound timers</title>
  <style>
    html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: transparent; }
    audio { display: none; }
  </style>
</head>
<body>
  <audio id="timer-audio"></audio>
  <script>
    const OVERLAY_HASH = "__HASH__";
    const OVERLAY_VERSION = "__VERSION__";
    const audio = document.getElementById("timer-audio");
    let queue = [];
    let busy = false;
    let token = 0;
    let reloading = false;

    function stop() {
      token += 1;
      queue = [];
      busy = false;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }

    function enqueue(message) {
      if (!message || typeof message.id !== "string" || !/^[a-f0-9]{32}$/.test(message.id)) return;
      if (queue.length >= 8) queue.shift();
      queue.push(message);
      if (!busy) next();
    }

    function next() {
      const message = queue.shift();
      token += 1;
      const mine = token;
      if (!message) {
        busy = false;
        audio.removeAttribute("src");
        return;
      }
      busy = true;
      const advance = function () {
        if (mine === token) next();
      };
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.volume = Math.max(0, Math.min(1, Number(message.volume) || 0));
      audio.src = "${mediaPath}" + message.id;
      audio.onended = advance;
      audio.onerror = advance;
      audio.play().catch(advance);
    }

    function connect() {
      const socket = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "${socketPath}");
      socket.onmessage = function (event) {
        if (reloading) return;
        let message;
        try { message = JSON.parse(event.data); } catch (err) { return; }
        if (message.type === "hello") {
          if (message.overlayHash && message.overlayHash !== OVERLAY_HASH) {
            reloading = true;
            location.reload();
            return;
          }
          socket.send(JSON.stringify({ type: "overlay-hello", version: OVERLAY_VERSION, overlayHash: OVERLAY_HASH }));
          return;
        }
        if (message.type === "sound-timer-stop") stop();
        if (message.type === "sound-timer-play") enqueue(message);
      };
      socket.onclose = function () { if (!reloading) setTimeout(connect, 1000); };
    }
    connect();
  </script>
</body>
</html>`;
}
