import type { BotHandle } from "../../packages/bot/src/index.ts";
import { ConfigGuard } from "../shared/config-guard";
import { localAlertMedia, type AlertMedia } from "./alert-media";
import { ActionClips } from "./actions/overlay-sound";
import type { ChatOverlayEngine, ShortcutHooks } from "./stages/chat";
import type { RedeemEngine } from "./redeems/engine";
import type { SoundTimerEngine } from "./sound-timers/engine";
import type { AppContext } from "./stages/types";

/**
 * Everything one desk keeps in memory. A second desk in the same process gets its own host,
 * so engines, alert clips, and file notices do not cross.
 */
export class DeskHost {
  readonly files = new ConfigGuard();
  readonly clips = new ActionClips();
  readonly media: AlertMedia;

  constructor(media: AlertMedia = localAlertMedia()) {
    this.media = media;
  }
  bot: BotHandle | null = null;
  chat: ChatOverlayEngine | null = null;
  redeems: RedeemEngine | null = null;
  soundTimers: SoundTimerEngine | null = null;
  shortcuts: ShortcutHooks | null = null;
  /** The context the embedded bot was started with. */
  botContext: AppContext | null = null;
  botAuth: (() => void) | null = null;
}
