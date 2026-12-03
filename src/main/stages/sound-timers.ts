import path from "node:path";
import { SoundTimerEngine } from "../sound-timers/engine";
import type { AppContext, StageModule } from "./types";

export const soundTimersStage: StageModule = {
  id: "sound-timers",
  start(ctx: AppContext) {
    const engine = new SoundTimerEngine({
      dir: path.dirname(ctx.settings.file),
      server: ctx.server,
      log: ctx.log,
      emit: ctx.emit,
      version: ctx.version,
      media: ctx.host.media,
      guard: ctx.host.files,
    });
    ctx.host.soundTimers = engine;
    engine.start();
  },
  stop(ctx: AppContext) {
    ctx.host.soundTimers?.stop();
    ctx.host.soundTimers = null;
  },
};
