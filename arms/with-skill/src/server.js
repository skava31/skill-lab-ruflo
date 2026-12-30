import { fileURLToPath } from 'node:url';
import { createStore } from './store.js';
import { createServer } from './app.js';

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST || '127.0.0.1';
const file = process.env.DATA_FILE || fileURLToPath(new URL('../data/db.json', import.meta.url));

const store = createStore({ file });
const server = createServer({ store });

server.listen(port, host, () => {
  const actual = server.address().port;
  console.log(`PM System running at http://localhost:${actual}`);
});

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
