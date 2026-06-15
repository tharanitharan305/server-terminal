// websocket/terminal.js
const pty = require('node-pty');
const url = require('url');
const cookie = require('cookie');

const { verifyTokenString } = require('../middleware/auth');
const { logCommand, logAuth } = require('../utils/logger');

const SESSION_INACTIVITY_TIMEOUT_MS =
  parseInt(process.env.SESSION_INACTIVITY_TIMEOUT_MS, 10) || 15 * 60 * 1000;

const SHELL = process.platform === 'win32' ? 'powershell.exe' : 'bash';

function getClientIp(req) {
  return (
    (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'unknown'
  );
}

/**
 * Attaches the terminal WebSocket handler to an existing WebSocket.Server
 * that has been configured with `noServer: true`.
 */
function setupTerminalWebSocket(wss) {
  wss.on('connection', (ws, request, user) => {
    console.log('SPAWNING PTY');
    const ip = getClientIp(request);

    // Spawn a new pty process running bash for this user session
    const ptyProcess = pty.spawn(SHELL, [], {
      name: 'xterm-256color',
      cols: 80,
      rows: 24,
      cwd: process.env.HOME || '/root',
      env: process.env
    });
    console.log('PTY PID:', ptyProcess.pid);
    logAuth({
      event: 'terminal_session_start',
      username: user.username,
      ip,
      success: true,
      message: `PTY spawned (pid ${ptyProcess.pid})`
    });

    let lastActivity = Date.now();
    ptyProcess.onData((data) => {
      console.log('PTY OUTPUT:', JSON.stringify(data));

      if (ws.readyState === ws.OPEN) {
        ws.send(JSON.stringify({ type: 'output', data }));
      }
    });

    ptyProcess.onExit(({ exitCode, signal }) => {
      if (ws.readyState === ws.OPEN) {
        ws.send(JSON.stringify({ type: 'exit', exitCode, signal }));
        ws.close();
      }
    });

    // Handle messages from the browser
    ws.on('message', (raw) => {
      lastActivity = Date.now();

      let msg;
      try {
        msg = JSON.parse(raw);
      } catch (err) {
        return; // ignore malformed messages
      }

      switch (msg.type) {
        case 'input':
          if (typeof msg.data === 'string') {
            ptyProcess.write(msg.data);
            logCommand({ username: user.username, ip, data: msg.data });
          }
          break;

        case 'resize':
          if (
            msg.cols &&
            msg.rows &&
            Number.isInteger(msg.cols) &&
            Number.isInteger(msg.rows)
          ) {
            try {
              ptyProcess.resize(msg.cols, msg.rows);
            } catch (err) {
              // ignore resize errors (e.g. pty already closed)
            }
          }
          break;

        default:
          break;
      }
    });

    // Inactivity timeout checker
    const inactivityInterval = setInterval(() => {
      if (Date.now() - lastActivity > SESSION_INACTIVITY_TIMEOUT_MS) {
        ws.send(
          JSON.stringify({
            type: 'output',
            data: '\r\n\r\n[Session terminated due to inactivity]\r\n'
          })
        );
        ws.close();
      }
    }, 30 * 1000);

    // Clean shutdown when the browser disconnects
    ws.on('close', () => {
      console.log('WS CLOSED BY SERVER');
      clearInterval(inactivityInterval);
      try {
        ptyProcess.kill();
      } catch (err) {
        // process may already be dead
      }
      logAuth({
        event: 'terminal_session_end',
        username: user.username,
        ip,
        success: true,
        message: `PTY killed (pid ${ptyProcess.pid})`
      });
    });

    ws.on('error', () => {
      clearInterval(inactivityInterval);
      try {
        ptyProcess.kill();
      } catch (err) {
        // ignore
      }
    });
  });
}

/**
 * Handles the HTTP -> WebSocket upgrade request.
 * Verifies the JWT (from cookie) before allowing the connection.
 */

function handleUpgrade(request, socket, head, wss) {

  console.log('WS Upgrade Request:', request.url);
  const { pathname } = url.parse(request.url);

  if (pathname !== '/terminal') {
    socket.destroy();
    return;
  }

  const cookies = cookie.parse(request.headers.cookie || '');
  const token = cookies.token;
  console.log('COOKIE TOKEN:', token ? 'FOUND' : 'MISSING');

  const user = token ? verifyTokenString(token) : null;

  console.log('WS USER:', user);

  if (!user) {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }
  console.log('UPGRADE SUCCESS');
  wss.handleUpgrade(request, socket, head, (ws) => {
    console.log('WS CONNECTED', user.username);
    wss.emit('connection', ws, request, user);
  });
}

module.exports = {
  setupTerminalWebSocket,
  handleUpgrade
};
