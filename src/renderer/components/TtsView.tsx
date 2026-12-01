import { allows, api } from "../api";
import { useEffect, useState } from "react";
import { platformVisible, visiblePlatforms, type PlatformSelection } from "../../shared/platform/selection";
import { AlertOutputPicker } from "./AlertOutputPicker";
import { CheckRow } from "./CheckRow";
import { brand } from "../../shared/brand";
import { DEFAULT_BUILTIN_TTS } from "../../shared/tts-builtin";
import type { TtsPanel } from "../../shared/tts";

const EMPTY: TtsPanel = {
  baseUrl: "http://127.0.0.1:17761",
  ok: false,
  error: "",
  state: null,
  shortcuts: { enabled: false, supported: true, detail: "Checking shortcut support…" },
  mode: "external",
  builtin: DEFAULT_BUILTIN_TTS,
  speakers: [],
};

export function TtsView({ enabledIds }: { enabledIds?: readonly string[] } = {}) {
  const enabled = enabledIds ?? visiblePlatforms().map((entry) => entry.id);
  const selection = { confirmed: true, enabled: [...enabled] } satisfies PlatformSelection;
  const [panel, setPanel] = useState<TtsPanel>(EMPTY);
  const [baseUrl, setBaseUrl] = useState(EMPTY.baseUrl);
  const [testUser, setTestUser] = useState("viewer");
  const [testText, setTestText] = useState(`This is a test line from ${brand.displayName}.`);
  const [platform, setPlatform] = useState<"twitch" | "youtube">("twitch");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (enabled.includes(platform)) return;
    setPlatform(enabled.includes("youtube") ? "youtube" : "twitch");
  }, [enabled, platform]);

  useEffect(() => {
    let stopped = false;
    let timer = 0;
    async function tick(): Promise<void> {
      const bridge = api();
      if (!bridge) return;
      try {
        const next = await bridge.ttsState();
        if (stopped) return;
        setPanel(next);
        setBaseUrl((current) => (document.activeElement?.id === "tts-base" ? current : next.baseUrl));
      } catch (err) {
        if (stopped) return;
        setPanel((current) => ({
          ...current,
          ok: false,
          state: null,
          error: err instanceof Error ? err.message : "Could not reach tts-queue.",
        }));
      }
    }
    function arm(): void {
      window.clearInterval(timer);
      const hidden = document.visibilityState === "hidden";
      timer = window.setInterval(() => void tick(), hidden ? 4000 : 1000);
    }
    void tick();
    arm();
    document.addEventListener("visibilitychange", arm);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", arm);
    };
  }, []);

  async function run(work: () => Promise<TtsPanel>): Promise<void> {
    setBusy(true);
    try {
      setPanel(await work());
    } catch (err) {
      setPanel((current) => ({ ...current, error: err instanceof Error ? err.message : "TTS request failed." }));
    } finally {
      setBusy(false);
    }
  }

  const state = panel.state;
  const down = !panel.ok;

  if (!allows(api()?.capabilities, "localTts")) {
    return (
      <section className="tts-page">
        <header className="redeem-bar">
          <div>
            <h2>TTS</h2>
            <p>TTS controls for a service on this computer are not available in this client.</p>
          </div>
        </header>
      </section>
    );
  }

  return (
    <section className="tts-page">
      <header className="redeem-bar">
        <div>
          <h2>TTS</h2>
          <p>
            {panel.mode === "builtin"
              ? `Built-in speech. One OBS browser source at /overlay plays the audio and the text card. /overlay/tts is optional.`
              : `Controls an external tts-queue service. ${brand.displayName} does not replace that service while this mode is on.`}
          </p>
        </div>
        <p className={down ? "tts-down" : "tts-up"}>{down ? "Service down" : "Connected"}</p>
      </header>

      {panel.mode === "external" && !panel.builtin.dismissedBuiltinBanner ? (
        <div className="banner">
          <p>An external speech service is configured. Built-in speech can run in this app instead, and the combined overlay page plays it.</p>
          <button type="button" onClick={() => void run(() => api()!.saveTtsSettings({ mode: "builtin", dismissedBuiltinBanner: true }))}>Switch to built-in TTS</button>
          <button type="button" onClick={() => void run(() => api()!.saveTtsSettings({ dismissedBuiltinBanner: true }))}>Keep external</button>
        </div>
      ) : null}
      {panel.error ? (
        <div className="banner">
          <p>{panel.error}</p>
        </div>
      ) : null}

      <div className="form-actions">
        <button
          type="button"
          className={panel.mode === "builtin" ? "primary" : "ghost"}
          onClick={() => void run(() => api()!.saveTtsSettings({ mode: "builtin" }))}
        >
          Built-in
        </button>
        <button
          type="button"
          className={panel.mode === "external" ? "primary" : "ghost"}
          onClick={() => void run(() => api()!.saveTtsSettings({ mode: "external" }))}
        >
          External service
        </button>
      </div>
      {panel.mode === "builtin" ? <BuiltinFields panel={panel} busy={busy} run={run} /> : null}
      {panel.mode === "external" ? (
      <form
        className="tts-address"
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => api()!.saveTtsSettings({ baseUrl }));
        }}
      >
        <label>
          Service address
          <input id="tts-base" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} spellCheck={false} />
        </label>
        <button type="submit" className="ghost">
          Save address
        </button>
      </form>
      ) : null}

      <CheckRow
        checked={panel.shortcuts.enabled}
        disabled={busy}
        onChange={(shortcuts) => void run(() => api()!.saveTtsSettings({ shortcuts }))}
      >
        Global shortcuts
      </CheckRow>
      <p className="form-note">{panel.shortcuts.detail}</p>

      {down || !state ? (
        <p className="tts-wait">The queue, now playing, and recent log show up when tts-queue answers on that address.</p>
      ) : (
        <>
          <dl className="tts-status">
            {enabled.includes("twitch") ? <div><dt>Twitch</dt><dd>{state.status.twitch || "—"}</dd></div> : null}
            {enabled.includes("youtube") ? <div><dt>YouTube</dt><dd>{state.status.youtube || "—"}</dd></div> : null}
            {enabled.includes("youtube") ? <div><dt>YouTube subs</dt><dd>{state.status.youtube_subs || "—"}</dd></div> : null}
            <div><dt>OBS pages listening</dt><dd>{state.overlays_connected}</dd></div>
          </dl>

          <article className="tts-now">
            <h3>Now playing</h3>
            {state.current && platformVisible(state.current.platform, selection) ? <Line platform={state.current.platform} user={state.current.user} text={state.current.text} /> : <p>Idle</p>}
          </article>

          <div className="tts-actions">
            <button type="button" className="primary" disabled={busy} onClick={() => void run(() => api()!.ttsCommand("skip"))}>
              Skip
            </button>
            <button type="button" className="ghost" disabled={busy} onClick={() => void run(() => api()!.ttsCommand("clear"))}>
              Clear
            </button>
            <button type="button" className="ghost" disabled={busy} onClick={() => void run(() => api()!.ttsCommand(state.paused ? "resume" : "pause"))}>
              {state.paused ? "Resume" : "Pause"}
            </button>
            <button
              type="button"
              className={state.hold ? "text-button on" : "ghost"}
              aria-pressed={state.hold}
              disabled={busy}
              onClick={() => void run(() => api()!.ttsCommand(state.hold ? "hold-off" : "hold-on"))}
            >
              {state.hold ? "Holding for approval" : "Hold for approval"}
            </button>
            <button type="button" className="ghost" disabled={busy} onClick={() => void run(() => api()!.ttsCommand("approve-next"))}>
              Approve next
            </button>
          </div>

          <div className="tts-columns">
            <section>
              <h3>Queue</h3>
              {state.queue.length === 0 ? <p className="form-note">The play queue is empty.</p> : (
                <ul className="tts-list">
                  {state.queue.filter((item) => platformVisible(item.platform, selection)).map((item) => (
                    <li key={`q-${item.id}`}>
                      <Line platform={item.platform} user={item.user} text={item.text} />
                      <button type="button" className="ghost" disabled={busy} onClick={() => void run(() => api()!.ttsCommand("remove", item.id))}>Remove</button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section>
              <h3>Waiting for approval</h3>
              {state.pending.length === 0 ? <p className="form-note">Nothing is waiting for approval.</p> : (
                <ul className="tts-list">
                  {state.pending.filter((item) => platformVisible(item.platform, selection)).map((item) => (
                    <li key={`p-${item.id}`}>
                      <Line platform={item.platform} user={item.user} text={item.text} />
                      <div className="tts-item-actions">
                        <button type="button" className="primary" disabled={busy} onClick={() => void run(() => api()!.ttsCommand("approve", item.id))}>
                          Approve
                        </button>
                        <button type="button" className="ghost" disabled={busy} onClick={() => void run(() => api()!.ttsCommand("reject", item.id))}>
                          Reject
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <form
            className="tts-test"
            onSubmit={(event) => {
              event.preventDefault();
              void run(() => api()!.ttsInject({ platform, user: testUser, text: testText }));
            }}
          >
            <h3>Send a test line</h3>
            <div className="custom-offset">
              <label>
                Platform
                <select value={enabled.includes(platform) ? platform : enabled[0] === "youtube" ? "youtube" : "twitch"} onChange={(event) => setPlatform(event.target.value === "youtube" ? "youtube" : "twitch")}>
                  {enabled.includes("twitch") ? <option value="twitch">Twitch</option> : null}
                  {enabled.includes("youtube") ? <option value="youtube">YouTube</option> : null}
                </select>
              </label>
              <label>
                User
                <input value={testUser} onChange={(event) => setTestUser(event.target.value)} />
              </label>
            </div>
            <label>
              Text
              <input value={testText} onChange={(event) => setTestText(event.target.value)} />
            </label>
            <button type="submit" className="ghost" disabled={busy}>
              Queue test line
            </button>
          </form>

          <dl className="tts-stats">
            <div><dt>Accepted</dt><dd>{state.stats.accepted}</dd></div>
            <div><dt>Blocked</dt><dd>{state.stats.blocked}</dd></div>
            <div><dt>Cooldown</dt><dd>{state.stats.cooldown}</dd></div>
            <div><dt>Played</dt><dd>{state.stats.played}</dd></div>
            <div><dt>Skipped</dt><dd>{state.stats.skipped}</dd></div>
            <div><dt>Expired</dt><dd>{state.stats.expired}</dd></div>
            <div><dt>Failed</dt><dd>{state.stats.failed}</dd></div>
          </dl>

          <section className="tts-recent">
            <h3>Recent</h3>
            {state.recent.length === 0 ? <p className="form-note">No recent lines.</p> : (
              <ul>
                {state.recent.filter((item) => platformVisible(item.platform, selection)).map((item, index) => (
                  <li key={`${item.t}-${index}`}>
                    <span>{item.t}</span>
                    <strong>{item.result || "line"}</strong>
                    <em>{[item.platform, item.user].filter(Boolean).join(" · ")}</em>
                    <p>{item.text}</p>
                    {item.reason ? <small>{item.reason}</small> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </section>
  );
}

function BuiltinFields({
  panel,
  busy,
  run,
}: {
  panel: TtsPanel;
  busy: boolean;
  run: (work: () => Promise<TtsPanel>) => Promise<void>;
}) {
  const saved = panel.builtin;
  const [piperBin, setPiperBin] = useState(saved.piperBin);
  const [modelPath, setModelPath] = useState(saved.modelPath);
  const [speakerName, setSpeakerName] = useState(saved.speakerName);
  const [lengthScale, setLengthScale] = useState(String(saved.lengthScale));
  const [noiseScale, setNoiseScale] = useState(String(saved.noiseScale));
  const [noiseW, setNoiseW] = useState(String(saved.noiseW));
  const [sentenceSilence, setSentenceSilence] = useState(String(saved.sentenceSilence));
  const [cardFontPath, setCardFontPath] = useState(saved.cardFontPath);
  const [outputDeviceId, setOutputDeviceId] = useState(saved.outputDeviceId);
  const [words, setWords] = useState(saved.pronunciations.map((item) => `${item.from}=${item.to}`).join("\n"));
  const [blocked, setBlocked] = useState(saved.blockedWords.join(", "));

  return (
    <form
      className="tts-address"
      onSubmit={(event) => {
        event.preventDefault();
        const pronunciations = words.split("\n").map((line) => {
          const [from, ...rest] = line.split("=");
          return { from: (from ?? "").trim(), to: rest.join("=").trim() };
        }).filter((item) => item.from);
        void run(() => api()!.saveTtsSettings({
          mode: "builtin",
          piperBin,
          modelPath,
          speakerName,
          lengthScale: Number(lengthScale),
          noiseScale: Number(noiseScale),
          noiseW: Number(noiseW),
          sentenceSilence: Number(sentenceSilence),
          cardFontPath,
          outputDeviceId,
          pronunciations,
          blockedWords: blocked.split(",").map((item) => item.trim()).filter(Boolean),
        }));
      }}
    >
      <p className="form-note">Point this at a Piper program and a .onnx voice you already have. Speaker is the name in that voice's speaker_id_map. Length, noise, and pause match Piper's own flags.</p>
      <PathField label="Piper program" value={piperBin} onChange={setPiperBin} kind="piper" />
      <PathField label="Voice file" value={modelPath} onChange={setModelPath} kind="voice" />
      <label>
        Speaker name
        {panel.speakers.length > 0 ? (
          <select value={speakerName} onChange={(event) => setSpeakerName(event.target.value)}>
            <option value="">Default speaker</option>
            {panel.speakers.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        ) : (
          <input value={speakerName} onChange={(event) => setSpeakerName(event.target.value)} placeholder="Name from speaker_id_map" />
        )}
      </label>
      <div className="custom-offset">
        <label>length_scale<input value={lengthScale} onChange={(event) => setLengthScale(event.target.value)} /></label>
        <label>noise_scale<input value={noiseScale} onChange={(event) => setNoiseScale(event.target.value)} /></label>
        <label>noise_w<input value={noiseW} onChange={(event) => setNoiseW(event.target.value)} /></label>
        <label>sentence_silence<input value={sentenceSilence} onChange={(event) => setSentenceSilence(event.target.value)} /></label>
      </div>
      <PathField label="Text card font" value={cardFontPath} onChange={setCardFontPath} kind="font" />
      <AlertOutputPicker
        deviceId={outputDeviceId}
        onDeviceId={(id) => {
          setOutputDeviceId(id);
          void run(() => api()!.saveTtsSettings({ outputDeviceId: id }));
        }}
        onTest={(id) => {
          setOutputDeviceId(id);
          void run(() => api()!.saveTtsSettings({ outputDeviceId: id }));
        }}
      />
      <label>
        Pronunciations
        <textarea value={words} onChange={(event) => setWords(event.target.value)} placeholder={"word=spoken"} rows={4} />
      </label>
      <label>
        Skip lines containing
        <input value={blocked} onChange={(event) => setBlocked(event.target.value)} placeholder="comma separated" />
      </label>
      <CheckRow
        checked={saved.events}
        disabled={busy}
        onChange={(events) => void run(() => api()!.saveTtsSettings({ events }))}
      >
        Read selected thank-you lines
      </CheckRow>
      {(["follow", "sub", "resub", "subgift", "raid", "cheer", "redemption", "superchat"] as const).map((kind) => (
        <CheckRow
          key={kind}
          checked={saved.eventKinds.includes(kind)}
          disabled={busy}
          onChange={(on) => {
            const eventKinds = on ? [...saved.eventKinds, kind] : saved.eventKinds.filter((item) => item !== kind);
            void run(() => api()!.saveTtsSettings({ events: eventKinds.length > 0, eventKinds }));
          }}
        >
          {kind}
        </CheckRow>
      ))}
      <label>
        Engine
        <select
          value={saved.engine}
          onChange={(event) => void run(() => api()!.saveTtsSettings({ engine: event.target.value === "system" || event.target.value === "espeak" ? event.target.value : "piper" }))}
        >
          <option value="piper">Piper</option>
          <option value="system">System voice</option>
          <option value="espeak">espeak-ng</option>
        </select>
      </label>
      <CheckRow
        checked={saved.readSubMessage}
        disabled={busy}
        onChange={(readSubMessage) => void run(() => api()!.saveTtsSettings({ readSubMessage }))}
      >
        Read the subscriber's message
      </CheckRow>
      <p className="form-note">Gifted subs from the same person in a few seconds are read as one line. A new YouTube member is read only while that channel is live.</p>
      <p className="form-note">Mods can type !tts skip, !tts clear, or !tts followed by a line. The combined /overlay page plays the audio and shows the card. /overlay/tts is an extra page, not required.</p>
      <button type="submit" className="primary" disabled={busy}>Save built-in voice</button>
    </form>
  );
}

function PathField({
  label,
  value,
  onChange,
  kind,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  kind: "piper" | "voice" | "font";
}) {
  return (
    <label>
      {label}
      <span className="file-row">
        <input value={value} onChange={(event) => onChange(event.target.value)} spellCheck={false} />
        {allows(api()?.capabilities, "filePicker") ? (
          <button
            type="button"
            className="ghost"
            onClick={() => {
              void api()?.pickMediaFile(kind).then((file) => {
                if (file) onChange(file);
              });
            }}
          >
            Browse
          </button>
        ) : null}
      </span>
    </label>
  );
}

function Line({ platform, user, text }: { platform: string; user: string; text: string }) {
  const who = [platform, user].filter(Boolean).join(" · ");
  return (
    <p className="tts-line">
      {who ? <strong>{who}</strong> : null}
      <span>{text || "—"}</span>
    </p>
  );
}
