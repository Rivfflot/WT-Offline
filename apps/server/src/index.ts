/**
 * The local server: emulates Gaijin's servers on this machine so the unmodified game logic
 * signs in, loads the profile and sends player actions as it would online.
 */
export { LOOPBACK, startServer, type ServerOptions, type RunningServer } from './server.ts';
export { HEALTH_PATH } from './transport/http-listener.ts';
export { multiVehiclePackIds } from './store/store-pack-ids.ts';
