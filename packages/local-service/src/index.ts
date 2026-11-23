/**
 * The local service: emulates Gaijin's servers on this machine so the unmodified game logic
 * signs in, loads the profile and sends player actions as it would online.
 */
export { LOOPBACK, startLocalService, type LocalServiceOptions, type RunningLocalService } from './local-service.ts';
export { HEALTH_PATH } from './server/http-listener.ts';
