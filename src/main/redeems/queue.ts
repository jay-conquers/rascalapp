import type { VideoPlacement } from "../../shared/redeems";

export interface AlertJob {
  id: string;
  rewardId: string;
  title: string;
  action: "video" | "sound";
  filePath: string;
  volume: number;
  maxDurationMs: number | null;
  placement?: VideoPlacement;
  redemptionId?: string;
  owned: boolean;
  userName: string;
}

export interface QueueSnapshot {
  current: AlertJob | null;
  pending: AlertJob[];
}

/** Plays one alert at a time. Skip drops the current item. Clear drops everything. */
export class AlertQueue {
  current: AlertJob | null = null;
  readonly pending: AlertJob[] = [];

  find(id: string): AlertJob | null {
    if (!id) return null;
    if (this.current?.id === id) return this.current;
    return this.pending.find((job) => job.id === id) ?? null;
  }

  enqueue(job: AlertJob): boolean {
    const started = this.current === null;
    if (started) this.current = job;
    else this.pending.push(job);
    return started;
  }

  /** Finish the current job if the id matches. Returns the job that should start next. */
  complete(id: string): AlertJob | null {
    if (!this.current || this.current.id !== id) return null;
    this.current = this.pending.shift() ?? null;
    return this.current;
  }

  skip(): AlertJob | null {
    this.current = this.pending.shift() ?? null;
    return this.current;
  }

  /** Drop waiting alerts for one reward. The current alert is left for the caller. */
  dropPending(rewardId: string): boolean {
    const before = this.pending.length;
    for (let index = this.pending.length - 1; index >= 0; index -= 1) {
      if (this.pending[index]?.rewardId === rewardId) this.pending.splice(index, 1);
    }
    return this.pending.length !== before;
  }

  clear(): void {
    this.pending.length = 0;
    this.current = null;
  }

  snapshot(): QueueSnapshot {
    return {
      current: this.current ? { ...this.current } : null,
      pending: this.pending.map((job) => ({ ...job })),
    };
  }
}
