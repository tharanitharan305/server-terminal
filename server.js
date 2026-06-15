// server.js
require('dotenv').config();

const express = require('express');
const path = require('path');
const http = require('http');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const WebSocket = require('ws');

const { authenticateToken } = require('./middleware/auth');
const authRoutes = require('./routes/auth');
const profileRoutes = require('./routes/profile');
const { setupTerminalWebSocket, handleUpgrade } = require('./websocket/terminal');

const PORT = process.env.PORT || 4000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || true;

const app = express();
app.set('trust proxy', 1);
// --- Security middleware ---
// app.use(
//   helmet({
//     contentSecurityPolicy: {
//       directives: {
//         defaultSrc: ["'self'"],
//         scriptSrc: ["'self'"],
//         styleSrc: ["'self'", "'unsafe-inline'"],
//         connectSrc: ["'self'", 'wss:', 'ws:'],
//         imgSrc: ["'self'", 'data:'],
//         fontSrc: ["'self'"]
//       }
//     }
//   })
// );

app.use(
  cors({
    origin: CORS_ORIGIN,
    credentials: true
  })
);

app.use(express.json());
app.use(cookieParser());

// --- Static frontend ---
app.use(express.static(path.join(__dirname, 'public')));

// --- API routes ---
app.use('/', authRoutes);
app.use('/', profileRoutes);

// GET /health - public health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// --- Protected page route ---
// Serve terminal.html only to authenticated users.
// (login.html and static assets are served by express.static above)
app.get('/terminal.html', authenticateToken, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'terminal.html'));
});

// Root redirect
app.get('/', (req, res) => {
  res.redirect('/login.html');
});

// --- HTTP + WebSocket server ---
const server = http.createServer(app);

const wss = new WebSocket.Server({ noServer: true });
setupTerminalWebSocket(wss);

server.on('upgrade', (request, socket, head) => {
  handleUpgrade(request, socket, head, wss);
});

server.listen(PORT, () => {
  console.log(`Terminal Server listening on port ${PORT}`);
});
