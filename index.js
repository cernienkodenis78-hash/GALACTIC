const bedrock = require('bedrock-protocol');
const fs = require('node:fs');
const path = require('node:path');

const host = process.env.MC_HOST;
const port = Number(process.env.MC_PORT || 19132);
const username = process.env.BOT_USERNAME || 'GalacticGuard';
const version = process.env.MC_VERSION || '1.26.45';

// Use a Railway Volume mounted at /data to keep Microsoft/Xbox tokens
// between deployments. The folder can be changed with MC_PROFILES_FOLDER.
const profilesFolder = path.resolve(process.env.MC_PROFILES_FOLDER || '/data/.minecraft');

if (!host) {
  console.error('Missing MC_HOST environment variable.');
  process.exit(1);
}

try {
  fs.mkdirSync(profilesFolder, { recursive: true });
} catch (error) {
  console.error('[GalacticGuard] Cannot create auth cache folder:', error.message);
  process.exit(1);
}

let client = null;
let reconnectTimer = null;
let reconnectAttempt = 0;
let connecting = false;
let stopping = false;

const BASE_RECONNECT_DELAY = 5000;
const MAX_RECONNECT_DELAY = 60000;

function scheduleReconnect(reason) {
  if (stopping || reconnectTimer) return;

  if (reason) {
    console.warn('[GalacticGuard] Connection lost:', reason);
  }

  const delay = Math.min(
    MAX_RECONNECT_DELAY,
    BASE_RECONNECT_DELAY * (2 ** Math.min(reconnectAttempt, 4))
  );
  reconnectAttempt += 1;
  connecting = false;

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, delay);

  const oldClient = client;
  client = null;
  if (oldClient) {
    try {
      oldClient.close();
    } catch {
      // The connection may already be closed.
    }
  }

  console.warn(
    `[GalacticGuard] Retrying in ${Math.round(delay / 1000)} seconds (attempt ${reconnectAttempt}).`
  );
}

function connect() {
  if (stopping || connecting || client) return;

  connecting = true;
  console.log(`Starting GalacticGuard for ${host}:${port} as ${username}`);
  console.log(`[GalacticGuard] Microsoft/Xbox authentication enabled. Auth cache: ${profilesFolder}`);

  let bot;
  try {
    bot = bedrock.createClient({
      host,
      port,
      username,
      version,
      offline: false,
      profilesFolder,
      onMsaCode: (data) => {
        console.log('[GalacticGuard] Microsoft sign-in is required.');
        if (data?.verification_uri) {
          console.log(`[GalacticGuard] Open this official Microsoft page: ${data.verification_uri}`);
        }
        if (data?.user_code) {
          console.log(`[GalacticGuard] Enter this one-time code: ${data.user_code}`);
        }
        console.log('[GalacticGuard] Complete sign-in yourself. Never share your password or one-time code in chat.');
      },
      followPort: false,
      pingTimeout: 20000,
      connectTimeout: 30000,
    });
  } catch (error) {
    console.error('[GalacticGuard] Could not create Bedrock client:', error);
    scheduleReconnect(error.message);
    return;
  }

  client = bot;

  bot.on('join', () => {
    console.log('[GalacticGuard] Authenticated and connected to the Bedrock server.');
  });

  bot.on('spawn', () => {
    console.log('[GalacticGuard] Bot spawned in the world.');
    connecting = false;
    reconnectAttempt = 0;
  });

  let lastReplyAt = 0;
  const greetedPlayers = new Map();
  const GREET_COOLDOWN_MS = 10 * 60 * 1000;
  const MAX_CHAT_LENGTH = 180;

  function sendChat(message) {
    if (!client || client !== bot) return;
    try {
      const safeMessage = String(message).slice(0, MAX_CHAT_LENGTH);
      bot.queue('text', {
        needs_translation: false,
        category: 'authored',
        chat: 'chat',
        whisper: 'whisper',
        announcement: 'announcement',
        type: 'chat',
        source_name: username,
        message: safeMessage,
        xuid: '0',
        platform_chat_id: '',
        has_filtered_message: false,
        filtered_message: ''
      });
      console.log('[GalacticGuard] Chat message sent.');
    } catch (error) {
      console.warn('[GalacticGuard] Could not send chat message:', error.message);
    }
  }

  bot.on('add_player', (packet) => {
    const playerName = String(packet?.username || '').trim();
    if (!playerName || playerName === username) return;

    const now = Date.now();
    const lastGreetedAt = greetedPlayers.get(playerName) || 0;
    if (now - lastGreetedAt < GREET_COOLDOWN_MS) return;

    greetedPlayers.set(playerName, now);
    // Keep the in-memory cache bounded on busy servers.
    if (greetedPlayers.size > 500) {
      const oldestName = greetedPlayers.keys().next().value;
      greetedPlayers.delete(oldestName);
    }

    console.log(`[GalacticGuard] Player appeared: ${playerName}`);
    sendChat(`Привіт, ${playerName}! Я GalacticGuard 🌌`);
  });

  bot.on('text', (packet) => {
    if (!packet || !packet.source_name || packet.source_name === username) return;
    const message = String(packet.message || '');
    if (message.length > 300 || !/galacticguard|галактик/i.test(message)) return;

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

  bot.on('disconnect', (packet) => {
    const detail = typeof packet === 'string' ? packet : JSON.stringify(packet);
    console.warn('[GalacticGuard] Server disconnected the bot:', detail);

    if (/already logged in/i.test(detail)) {
      console.error('[GalacticGuard] This Microsoft/Xbox account is already online. Log it out from the other Minecraft session, then restart this service.');
      stopping = true;
      return;
    }
    scheduleReconnect(detail || 'server disconnected the bot');
  });

  bot.on('close', () => {
    console.warn('[GalacticGuard] Connection closed.');
    scheduleReconnect('connection closed');
  });

  bot.on('error', (error) => {
    console.error('[GalacticGuard] Bedrock connection error:', error);
    scheduleReconnect(error.message || 'Bedrock connection error');
  });
}

process.on('SIGTERM', () => {
  console.log('[GalacticGuard] Stopping...');
  stopping = true;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = null;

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
  if (reconnectTimer) clearTimeout(reconnectTimer);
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
