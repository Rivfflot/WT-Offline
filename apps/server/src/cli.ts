/**
 * Development entry point of the local server.
 *
 *   node apps/server/src/cli.ts --game <game folder> --data <data folder> --port <n>
 *
 * The port must match the one the game copy was built with (packages/patcher). The launcher
 * will start the service the same way. Stops on Ctrl+C.
 */
import { parseArgs } from 'node:util';
import { LOOPBACK, startServer } from './server.ts';

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      game: { type: 'string' },
      data: { type: 'string' },
      port: { type: 'string' },
    },
  });
  const port = Number(values.port);
  if (!values.game || !values.data || !Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('usage: cli.ts --game <game folder> --data <data folder> --port <n>');
    return 2;
  }
  let service;
  try {
    service = await startServer({ gameFolder: values.game, dataFolder: values.data, port, report: (line) => console.log(line) });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    console.error(code === 'EADDRINUSE' ? `port ${port} is already in use; choose another port` : String(error));
    return 1;
  }
  console.log(`local server listening on ${LOOPBACK}:${port}`);
  console.log(`traffic log: ${service.logFolder}`);
  const running = service;
  await new Promise<void>((resolve) => process.once('SIGINT', resolve));
  await running.close();
  return 0;
}

process.exitCode = await main();
