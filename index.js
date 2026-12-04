const bedrock = require('bedrock-protocol');

const host = process.env.MC_HOST;
const port = Number(process.env.MC_PORT || 19132);
const username = process.env.BOT_USERNAME || 'GalacticGuard';

if (!host) {
  console.error('Missing MC_HOST environment variable.');
  process.exit(1);
}

let client = null;
let connecting = false;
let stopping = false;
let connectionEnded = false;

function connect() {
  if (stopping || connecting || client) return;

  connecting = true;
  console.log(`Starting GalacticGuard for ${host}:${port} as ${username}`);

  let bot;
  try {
    bot = bedrock.createClient({
      host,
      port,
      username,
      version: '1.26.45',
      offline: process.env.BEDROCK_OFFLINE_MODE === 'true',
      followPort: false,
      pingTimeout: 20000,
      connectTimeout: 30000,
    });
  } catch (error) {
    console.error('[GalacticGuard] Could not create Bedrock client:', error);
    connecting = false;
    process.exitCode = 1;
    return;
  }

  client = bot;

  bot.on('join', () => {
    console.log('[GalacticGuard] Connected to the Bedrock server.');
  });

  bot.on('spawn', () => {
    console.log('[GalacticGuard] Bot spawned in the world.');
    connecting = false;
  });

  let lastReplyAt = 0;

  function sendChat(message) {
    if (!client || client !== bot) return;
    try {
      bot.queue('text', {
        needs_translation: false,
        category: 'authored',
        chat: 'chat',
        whisper: 'whisper',
        announcement: 'announcement',
        type: 'chat',
        source_name: username,
        message,
        xuid: '0',
        platform_chat_id: '',
        has_filtered_message: false,
        filtered_message: ''
      });
      console.log('[GalacticGuard] Chat:', message);
    } catch (error) {
      console.warn('[GalacticGuard] Could not send chat message:', error.message);
    }
  }

  bot.on('add_player', (packet) => {
    const playerName = packet.username;
    if (!playerName || playerName === username) return;
    sendChat(`Привіт, ${playerName}! Я GalacticGuard 🌌`);
  });

  bot.on('text', (packet) => {
    if (!packet || !packet.source_name || packet.source_name === username) return;
    const message = String(packet.message || '');
    if (!/galacticguard|галактик/i.test(message)) return;

    const now = Date.now();
    if (now - lastReplyAt < 20000) return;
    lastReplyAt = now;

    const replies = [
      `Я тут, ${packet.source_name}! 🌌`,
      'GalacticGuard на зв’язку!',
      'Охороняю спавн і стежу за порядком 🙂'
    ];
    const reply = replies[Math.floor(Math.random() * replies.length)];
    sendChat(reply);
  });

  function endConnection(reason) {
    if (connectionEnded) return;
    connectionEnded = true;
    connecting = false;
    if (client === bot) client = null;
    console.warn('[GalacticGuard] Connection ended:', reason);
    console.warn('[GalacticGuard] Automatic reconnect is disabled. Start the server through Dawn, then restart this Railway service manually.');
  }

  bot.on('disconnect', (packet) => {
    console.warn('[GalacticGuard] Server disconnected the bot:', packet);
    endConnection('server disconnected the bot');
  });

  bot.on('close', () => {
    endConnection('connection closed');
  });

  bot.on('error', (error) => {
    console.error('[GalacticGuard] Bedrock connection error:', error);
    endConnection(error.message || 'Bedrock connection error');
  });
}

process.on('SIGTERM', () => {
  console.log('[GalacticGuard] Stopping...');
  stopping = true;
  const oldClient = client;
  client = null;
  if (oldClient) {
    try {
      oldClient.close();
    } catch {
      // Ignore errors during shutdown.
    }
  }
});

process.on('SIGINT', () => {
  stopping = true;
  if (client) {
    try {
      client.close();
    } catch {
      // Ignore errors during shutdown.
    }
  }
  process.exit(0);
});

connect();
