const bedrock = require('bedrock-protocol');

const HOST = (process.env.MC_HOST || 'emeraldgate.progamer.me').trim();
const PORT = Number(process.env.MC_PORT || 49723);
const BOT_NAME = (process.env.BOT_NAME || 'RailwayBot_1').trim();
const CLIENT_VERSION = '1.26.45.1';

const NORMAL_RECONNECT_DELAY = 12_000;
const DUPLICATE_NAME_RECONNECT_DELAY = 30_000;

let client = null;
let reconnectTimer = null;
let stopping = false;
let attempt = 0;
let closingClient = false;
let nextReconnectDelay = NORMAL_RECONNECT_DELAY;

if (!HOST) {
  console.error('[NEXOR] MC_HOST is empty.');
  process.exit(1);
}

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error('[NEXOR] MC_PORT must be a valid port number.');
  process.exit(1);
}

if (!BOT_NAME) {
  console.error('[NEXOR] BOT_NAME is empty.');
  process.exit(1);
}

function scheduleReconnectAfterClose() {
  if (stopping || reconnectTimer || client || closingClient) return;

  const delay = nextReconnectDelay;
  console.log(`[NEXOR] Повторне підключення через ${delay / 1000} секунд...`);

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    nextReconnectDelay = NORMAL_RECONNECT_DELAY;
    connect();
  }, delay);
}

function requestReconnect(reason, delay = NORMAL_RECONNECT_DELAY) {
  if (stopping) return;

  // Ignore duplicate kick/error/close notifications for the same connection.
  if (closingClient || reconnectTimer) return;

  nextReconnectDelay = delay;
  console.log(`[NEXOR] З'єднання завершується: ${reason}`);

  if (!client) {
    scheduleReconnectAfterClose();
    return;
  }

  closingClient = true;

  try {
    // A new client is not created until this client's "close" event arrives.
    client.close();
  } catch (error) {
    console.error('[NEXOR] Помилка під час закриття клієнта:', error?.message || error);
    // Do not start another client while the previous socket's state is unknown.
  }
}

function getDisconnectText(reason) {
  if (typeof reason === 'string') return reason;
  if (reason && typeof reason === 'object') {
    return [
      reason.message,
      reason.reason,
      reason.filteredMessage,
      JSON.stringify(reason)
    ].filter(Boolean).join(' ');
  }
  return String(reason ?? '');
}

function connect() {
  if (stopping || client || closingClient || reconnectTimer) return;

  attempt += 1;
  console.log('----------------------------------------');
  console.log(`[NEXOR] Спроба №${attempt}`);
  console.log(`[NEXOR] Ціль: ${HOST}:${PORT}`);
  console.log(`[NEXOR] Ім'я користувача: ${BOT_NAME}`);
  console.log(`[NEXOR] Версія клієнта: ${CLIENT_VERSION}`);
  console.log('[NEXOR] Підключення без автентифікації Xbox Live...');

  let current;

  try {
    current = bedrock.createClient({
      host: HOST,
      port: PORT,
      username: BOT_NAME,
      offline: true,
      skipPing: true,
      version: CLIENT_VERSION
    });

    client = current;

    current.on('connect', () => {
      console.log('[NEXOR] Мережеве з’єднання встановлено.');
    });

    current.on('join', () => {
      console.log('[NEXOR] Отримано пакет приєднання.');
    });

    current.on('spawn', () => {
      console.log('[NEXOR] БОТ У ГРІ — успішно з’явився у світі.');
    });

    current.on('kick', (reason) => {
      const message = getDisconnectText(reason);
      console.log('[NEXOR] Сервер відхилив/виключив бота:', reason);

      if (/already logged in|вже увійшов у систему|already connected|duplicate/i.test(message)) {
        requestReconnect('Конфлікт імені гравця', DUPLICATE_NAME_RECONNECT_DELAY);
      } else {
        requestReconnect('Відключення сервером', NORMAL_RECONNECT_DELAY);
      }
    });

    current.on('error', (error) => {
      console.error('[NEXOR] Помилка клієнта:', error?.message || error);
      requestReconnect('Помилка з’єднання', NORMAL_RECONNECT_DELAY);
    });

    current.on('close', (reason) => {
      if (client !== current) return;

      const message = getDisconnectText(reason) || 'З’єднання закрито';
      console.log(`[NEXOR] З’єднання закрито: ${message}`);

      client = null;
      closingClient = false;

      // If the server reports a duplicate username in the close reason,
      // use the longer cooldown even if the kick event was not emitted.
      if (/already logged in|вже увійшов у систему|already connected|duplicate/i.test(message)) {
        nextReconnectDelay = DUPLICATE_NAME_RECONNECT_DELAY;
      }

      scheduleReconnectAfterClose();
    });
  } catch (error) {
    console.error('[NEXOR] Не вдалося створити клієнт:', error?.message || error);

    // No client was successfully assigned, so it is safe to schedule a retry.
    client = null;
    closingClient = false;
    nextReconnectDelay = NORMAL_RECONNECT_DELAY;
    scheduleReconnectAfterClose();
  }
}

function shutdown(signal) {
  if (stopping) return;
  stopping = true;

  console.log(`[NEXOR] Отримано ${signal}; завершення роботи.`);

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  if (client && !closingClient) {
    closingClient = true;
    try {
      client.close();
    } catch (error) {
      console.error('[NEXOR] Помилка закриття:', error?.message || error);
    }
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (error) => {
  console.error('[NEXOR] Необроблена помилка Promise:', error?.message || error);
});

console.log('========================================');
console.log('              NEXOR AI BOT');
console.log('         Minecraft Bedrock Edition');
console.log('========================================');

connect();
