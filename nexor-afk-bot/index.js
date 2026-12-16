const bedrock = require('bedrock-protocol');

const HOST = (process.env.MC_HOST || 'emeraldgate.progamer.me').trim();
const PORT = Number(process.env.MC_PORT || 49723);
const BOT_NAME = (process.env.BOT_NAME || 'Bot24').trim();
const RECONNECT_DELAY = 12_000;

let client = null;
let reconnectTimer = null;
let stopping = false;
let attempt = 0;

if (!HOST) {
  console.error('[NEXOR] MC_HOST is empty.');
  process.exit(1);
}

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error('[NEXOR] MC_PORT must be a valid port number.');
  process.exit(1);
}

function scheduleReconnect(reason) {
  if (stopping || reconnectTimer) return;

  console.log(`[NEXOR] Connection ended: ${reason}`);
  console.log(`[NEXOR] Reconnecting in ${RECONNECT_DELAY / 1000}s...`);
  client = null;

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, RECONNECT_DELAY);
}

function connect() {
  if (stopping) return;

  attempt += 1;
  console.log('----------------------------------------');
  console.log(`[NEXOR] Attempt #${attempt}`);
  console.log(`[NEXOR] Target: ${HOST}:${PORT}`);
  console.log(`[NEXOR] Username: ${BOT_NAME}`);
  console.log('[NEXOR] Connecting without Xbox Live authentication...');

  try {
    const current = bedrock.createClient({
      host: HOST,
      port: PORT,
      username: BOT_NAME,
      offline: true
    });

    client = current;

    current.on('connect', () => {
      console.log('[NEXOR] Network connection established.');
    });

    current.on('join', () => {
      console.log('[NEXOR] Join packet received.');
    });

    current.on('spawn', () => {
      console.log('[NEXOR] BOT IS ONLINE — spawned in the world.');
    });

    current.on('kick', (reason) => {
      console.log('[NEXOR] Server rejected/kicked the bot:', reason);
      scheduleReconnect('Server kick');
    });

    current.on('close', (reason) => {
      scheduleReconnect(reason ? String(reason) : 'Connection closed');
    });

    current.on('error', (error) => {
      console.error('[NEXOR] Client error:', error?.message || error);
      scheduleReconnect('Connection error');
    });
  } catch (error) {
    console.error('[NEXOR] Could not create client:', error.message);
    scheduleReconnect('Client creation failed');
  }
}

function shutdown(signal) {
  if (stopping) return;
  stopping = true;

  console.log(`[NEXOR] Received ${signal}; shutting down.`);

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  if (client) {
    try {
      client.close();
    } catch (error) {
      console.error('[NEXOR] Close error:', error.message);
    }
  }

  setTimeout(() => process.exit(0), 250);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (error) => {
  console.error('[NEXOR] Unhandled rejection:', error?.message || error);
});

console.log('========================================');
console.log('              NEXOR AI BOT');
console.log('         Minecraft Bedrock Edition');
console.log('========================================');

connect();
