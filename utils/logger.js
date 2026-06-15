// utils/logger.js
const fs = require('fs');
const path = require('path');

const LOG_DIR = path.join(__dirname, '..', 'logs');

if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

const AUTH_LOG = path.join(LOG_DIR, 'auth.log');
const COMMANDS_LOG = path.join(LOG_DIR, 'commands.log');

function timestamp() {
  return new Date().toISOString();
}

function writeLine(filePath, line) {
  fs.appendFile(filePath, line + '\n', (err) => {
    if (err) {
      console.error(`Failed to write log to ${filePath}:`, err.message);
    }
  });
}

function logAuth({ event, username, ip, success, message }) {
  const line = JSON.stringify({
    timestamp: timestamp(),
    event,
    username,
    ip,
    success,
    message: message || ''
  });
  writeLine(AUTH_LOG, line);
}

function logCommand({ username, ip, data }) {
  const line = JSON.stringify({
    timestamp: timestamp(),
    username,
    ip,
    data
  });
  writeLine(COMMANDS_LOG, line);
}

module.exports = {
  logAuth,
  logCommand
};
