const TelegramBot = require('node-telegram-bot-api');

// Fail fast with a clear message if the token is missing
if (!process.env.TELEGRAM_BOT_TOKEN) {
  console.error('❌ TELEGRAM_BOT_TOKEN is not set in environment');
  process.exit(1);
}

// Force IPv4 + keepAlive to avoid EFATAL AggregateError on hosts with broken IPv6
const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN, {
  polling: {
    interval: 3000,
    autoStart: true,
    params: { timeout: 10 }
  },
  request: {
    agentOptions: {
      keepAlive: true,
      family: 4
    }
  }
});

// Prevent unhandled 'polling_error' from crashing the process
let pollErrorCount = 0;
let restarting = false;

bot.on('polling_error', (err) => {
  pollErrorCount++;
  const code = err.code || err.message;
  console.error(`⚠️ Telegram polling_error (#${pollErrorCount}):`, code);

  // After repeated failures, restart polling gracefully instead of crashing
  if (pollErrorCount >= 5 && !restarting) {
    restarting = true;
    console.warn('🔄 Too many polling errors — restarting polling...');
    pollErrorCount = 0;

    setTimeout(() => {
      try {
        bot.stopPolling({ cancel: true })
          .then(() => bot.startPolling())
          .then(() => {
            restarting = false;
            console.log('✅ Polling restarted successfully');
          })
          .catch(e => {
            restarting = false;
            console.error('Restart polling failed:', e.message);
          });
      } catch (e) {
        restarting = false;
        console.error('stopPolling failed:', e.message);
      }
    }, 2000);
  }
});

// Catch webhook errors so they don't bubble up as uncaught exceptions
bot.on('webhook_error', (err) => {
  console.error('⚠️ Telegram webhook_error:', err.message);
});

// Catch any other bot-level errors (e.g. network issues during sendMessage)
bot.on('error', (err) => {
  console.error('⚠️ Telegram bot error:', err.message);
});

// Escape Markdown special chars to prevent injection
function esc(str) {
  if (str === undefined || str === null) return '';
  return String(str).replace(/[_*[\]()~`>#+\-=|{}.!]/g, '\\$&');
}

function safeSend(chatId, text, options) {
  return bot.sendMessage(chatId, text, options).catch(err => {
    console.error('sendMessage failed:', err.message);
  });
}

// Verify the connection at startup (non-blocking, just for logging)
bot.getMe()
  .then(me => console.log(`✅ Telegram bot connected as @${me.username}`))
  .catch(err => console.error('❌ Telegram getMe failed:', err.message));

module.exports = { bot, esc, safeSend };