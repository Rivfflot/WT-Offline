/**
 * The network hook library in the game copy: the exe patch
 * online/network-hook-library makes aces.exe load win64/wto_ws.dll, which reads the local
 * service port from win64/wto_ws.cfg. Both files are written next to the executable; the DLL is
 * built from native/wto-net (build.ps1).
 */
import type { LocalEndpoint } from './local-endpoint.ts';

export const NETWORK_HOOK_LIBRARY = 'wto_ws.dll';
const SETTINGS = 'wto_ws.cfg';

export function networkHookSettings(endpoint: LocalEndpoint): { name: string; content: Uint8Array } {
  return { name: SETTINGS, content: new TextEncoder().encode(`port=${endpoint.port}\n`) };
}
