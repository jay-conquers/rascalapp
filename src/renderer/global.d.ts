import type { StreamClericApi } from "../shared/api";

declare global {
  interface Window {
    streamCleric?: StreamClericApi;
  }
}

export {};
