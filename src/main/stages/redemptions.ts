import { RedeemEngine } from "../redeems/engine";
import type { AppContext, StageModule } from "./types";

export const redemptionsStage: StageModule = {
  id: "redemptions",
  async start(ctx: AppContext) {
    ctx.host.redeems = new RedeemEngine(ctx);
    await ctx.host.redeems.start();
  },
  async stop(ctx: AppContext) {
    await ctx.host.redeems?.stop();
    ctx.host.redeems = null;
  },
};
