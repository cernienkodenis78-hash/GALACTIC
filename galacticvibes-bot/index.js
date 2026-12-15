const bedrock = require('bedrock-protocol');

const host = process.env.MC_HOST;
const port = Number(process.env.MC_PORT || 19132);
const username = process.env.BOT_USERNAME || 'GalacticVibes';
const version = process.env.MC_VERSION || '1.26.45';

if (!host) {
  console.error('[GalacticVibes] MC_HOST is missing.');
  process.exit(1);
}

console.log('[GalacticVibes] Starting Bedrock client...');
console.log('[GalacticVibes] Server:', host + ':' + port);
console.log('[GalacticVibes] Requested game version:', version);
console.log('[GalacticVibes] Microsoft sign-in may print a device code/link below. Complete it only on the official Microsoft page.');

const client = bedrock.createClient({
  host,
  port,
  username,
  version,
  auth: 'microsoft',
  profilesFolder: './profiles',
  skipPing: false
});

client.on('join', () => {
  console.log('[GalacticVibes] Joined the server successfully.');
});

client.on('spawn', () => {
  console.log('[GalacticVibes] Spawned in the world.');
  setTimeout(() => {
    try {
      client.queue('text', {
        type: 'chat',
        needs_translation: false,
        source_name: username,
        xuid: '',
        platform_chat_id: '',
        message: 'Привіт! Я GalacticVibes 🤖'
      });
    } catch (err) {
      console.error('[GalacticVibes] Greeting could not be sent:', err.message);
    }
  }, 2500);
});

client.on('text', (packet) => {
  if (packet?.message) console.log('[Server chat]', packet.message);
});

client.on('disconnect', (packet) => {
  console.log('[GalacticVibes] Disconnected:', packet);
});

client.on('close', () => {
  console.log('[GalacticVibes] Connection closed.');
});

client.on('error', (err) => {
  console.error('[GalacticVibes] Connection error:', err.message || err);
});

process.on('SIGTERM', () => {
  console.log('[GalacticVibes] Stopping...');
  try { client.close(); } catch {}
  process.exit(0);
});
