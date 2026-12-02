import type { RascalApi } from "../shared/api";

declare global {
  interface Window {
    streamCleric?: RascalApi;
  }
}

export {};
