import { startServer } from '@wto/server';

export type ServerWorkerStatus = 'listening' | 'port-busy' | 'failed';

async function serve(): Promise<void> {
  const [gameFolder, dataFolder, portText, loggingFlag] = process.argv.slice(2);
  const port = Number(portText);
  if (!gameFolder || !dataFolder || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid local server arguments.');
  }
  const loggingEnabled = loggingFlag !== '0';
  const server = await startServer({ gameFolder, dataFolder, port, loggingEnabled, report: console.info });
  if (server.logFolder) console.info('Traffic log:', server.logFolder);
  process.parentPort.once('message', () => {
    void server.close().then(() => process.exit(0)).catch((error: unknown) => {
      console.error('Could not close the local server:', error);
      process.exit(1);
    });
  });
  send('listening');
}

function send(status: ServerWorkerStatus): void {
  process.parentPort.postMessage(status);
}

void serve().catch((error: unknown) => {
  console.error('Could not start the local server:', error);
  send((error as NodeJS.ErrnoException).code === 'EADDRINUSE' ? 'port-busy' : 'failed');
});
