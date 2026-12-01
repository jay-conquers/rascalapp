import { screenTtsLine, type BuiltinTtsSettings } from "../../shared/tts-builtin";
import type { TtsItem, TtsState } from "../../shared/tts";

export interface SpokenLine {
  id: string;
  platform: string;
  user: string;
  text: string;
}

/**
 * One queue for built-in speech. External mode keeps using tts-queue instead.
 * The caller speaks `current` and then calls `finished`.
 */
export class BuiltinQueue {
  private paused = false;
  private hold = false;
  private current: SpokenLine | null = null;
  private queue: SpokenLine[] = [];
  private pending: SpokenLine[] = [];
  private lastAcceptedAt = 0;
  private seq = 0;
  readonly stats = { accepted: 0, blocked: 0, cooldown: 0, played: 0, skipped: 0, expired: 0, failed: 0 };
  readonly recent: { t: string; result: string; platform: string; user: string; text: string; reason: string }[] = [];

  constructor(private readonly settings: () => BuiltinTtsSettings) {}

  offer(input: { platform: string; user: string; text: string }, nowMs: number): { ok: true; id: string } | { ok: false; reason: string } {
    const settings = this.settings();
    const screened = screenTtsLine(input.text, settings, {
      queueLength: this.queue.length + (this.current ? 1 : 0),
      lastAcceptedAt: this.lastAcceptedAt,
      nowMs,
    });
    if (!screened.ok) {
      if (screened.reason === "cooldown") this.stats.cooldown += 1;
      else this.stats.blocked += 1;
      this.note(screened.reason, input.platform, input.user, input.text);
      return screened;
    }
    const line: SpokenLine = {
      id: `tts-${++this.seq}`,
      platform: input.platform,
      user: input.user,
      text: screened.text,
    };
    this.stats.accepted += 1;
    this.lastAcceptedAt = nowMs;
    if (this.hold) this.pending.push(line);
    else this.queue.push(line);
    this.pump();
    return { ok: true, id: line.id };
  }

  skip(): void {
    if (!this.current) return;
    this.stats.skipped += 1;
    this.note("skipped", this.current.platform, this.current.user, this.current.text);
    this.current = null;
    this.pump();
  }

  clear(): void {
    this.queue = [];
    this.pending = [];
    if (this.current) this.stats.skipped += 1;
    this.current = null;
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
    this.pump();
  }

  setHold(on: boolean): void {
    this.hold = on;
  }

  approve(id: string): boolean {
    const index = this.pending.findIndex((item) => item.id === id);
    if (index < 0) return false;
    const [line] = this.pending.splice(index, 1);
    if (line) this.queue.push(line);
    this.pump();
    return true;
  }

  reject(id: string): boolean {
    const index = this.pending.findIndex((item) => item.id === id);
    if (index < 0) return false;
    this.pending.splice(index, 1);
    this.stats.skipped += 1;
    return true;
  }

  approveNext(): boolean {
    const next = this.pending[0];
    if (!next) return false;
    return this.approve(next.id);
  }

  finished(id: string, ok: boolean): void {
    if (this.current?.id !== id) return;
    if (ok) this.stats.played += 1;
    else this.stats.failed += 1;
    this.note(ok ? "played" : "failed", this.current.platform, this.current.user, this.current.text);
    this.current = null;
    this.pump();
  }

  speaking(): SpokenLine | null {
    return this.current;
  }

  state(overlays: number): TtsState {
    return {
      paused: this.paused,
      hold: this.hold,
      status: { twitch: "", youtube: "", youtube_subs: "" },
      overlays_connected: overlays,
      current: this.current,
      queue: this.queue.map(asItem),
      pending: this.pending.map(asItem),
      stats: { ...this.stats },
      recent: this.recent.slice(-40),
    };
  }

  private pump(): void {
    if (this.paused || this.hold || this.current || this.queue.length === 0) return;
    this.current = this.queue.shift() ?? null;
  }

  private note(result: string, platform: string, user: string, text: string): void {
    this.recent.push({ t: new Date().toISOString(), result, platform, user, text, reason: result });
    if (this.recent.length > 80) this.recent.shift();
  }
}

function asItem(line: SpokenLine): TtsItem {
  return { id: line.id, platform: line.platform, user: line.user, text: line.text };
}
