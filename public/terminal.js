// public/terminal.js

const statusIndicator = document.getElementById('status-indicator');
const statusText = statusIndicator.querySelector('.status-text');
const usernameDisplay = document.getElementById('username-display');
const logoutButton = document.getElementById('logout-button');
const terminalContainer = document.getElementById('terminal-container');

let socket = null;
let reconnectAttempts = 0;
let reconnectTimer = null;
const MAX_RECONNECT_DELAY_MS = 10000;

// --- xterm.js setup ---
const term = new Terminal({
  cursorBlink: true,
  fontFamily: 'Menlo, Monaco, "Courier New", monospace',
  fontSize: 14,
  theme: {
    background: '#0d1117',
    foreground: '#c9d1d9',
    cursor: '#58a6ff',
    selectionBackground: '#264f78'
  }
});

// const fitAddon = new FitAddon.FitAddon();
// term.loadAddon(fitAddon);
term.open(terminalContainer);
// fitAddon.fit();

window.addEventListener('resize', () => {
  // fitAddon.fit();
  sendResize();
});

function setStatus(state, text) {
  statusIndicator.className = `status-indicator status-${state}`;
  statusText.textContent = text;
}

function sendResize() {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(
      JSON.stringify({
        type: 'resize',
        cols: term.cols,
        rows: term.rows
      })
    );
  }
}

function connect() {
  setStatus('connecting', 'Connecting...');

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}`;
  console.log(wsUrl);

  socket = new WebSocket(wsUrl);

socket.addEventListener('open', () => {
  console.log('WS OPEN');

  setStatus('connected', 'Connected');
  reconnectAttempts = 0;
  term.focus();
  sendResize();
});

  socket.addEventListener('message', (event) => {
    console.log('WS MESSAGE', event.data);
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch (err) {
      return;
    }

    if (msg.type === 'output') {
      term.write(msg.data);
    } else if (msg.type === 'exit') {
      term.write(`\r\n\r\n[Process exited with code ${msg.exitCode}]\r\n`);
    }
  });

socket.addEventListener('close', (event) => {
  console.log('WS CLOSED', event.code, event.reason);

  setStatus('disconnected', 'Disconnected');
  scheduleReconnect();
});

socket.addEventListener('error', (err) => {
  console.log('WS ERROR', err);
  setStatus('disconnected', 'Connection error');
});
}

function scheduleReconnect() {
  if (reconnectTimer) return;

  const delay = Math.min(1000 * Math.pow(2, reconnectAttempts), MAX_RECONNECT_DELAY_MS);
  reconnectAttempts += 1;

  setStatus('connecting', `Reconnecting in ${Math.round(delay / 1000)}s...`);

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, delay);
}

// Forward terminal input to the server
term.onData((data) => {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: 'input', data }));
  }
});

// --- Profile / logout ---
async function loadProfile() {
  try {
    const response = await fetch('/profile', { credentials: 'include' });
    if (!response.ok) {
      window.location.href = '/terminal/login.html';
      return;
    }
    const data = await response.json();
    usernameDisplay.textContent = `${data.username} (${data.role})`;
  } catch (err) {
    window.location.href = '/terminal/login.html';
  }
}

logoutButton.addEventListener('click', async () => {
  try {
    await fetch('/logout', { method: 'POST', credentials: 'include' });
  } catch (err) {
    // ignore network errors on logout
  } finally {
    window.location.href = '/terminal/login.html';
  }
});

// --- Init ---
loadProfile();
connect();
