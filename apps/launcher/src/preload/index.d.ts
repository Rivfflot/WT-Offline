import type { PreloadApi } from './index.ts';

declare global {
  interface Window {
    wto: PreloadApi;
  }
}

export {};
