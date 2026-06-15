// routes/auth.js
const express = require('express');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const { loginRateLimiter } = require('../middleware/rateLimit');
const { JWT_SECRET } = require('../middleware/auth');
const { logAuth } = require('../utils/logger');

const router = express.Router();

const USERS_FILE = path.join(__dirname, '..', 'users.json');
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';

function loadUsers() {
  try {
    const data = fs.readFileSync(USERS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Failed to read users.json:', err.message);
    return [];
  }
}

function getClientIp(req) {
  return (
    req.headers['x-forwarded-for']?.split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'unknown'
  );
}

// POST /login
router.post('/login', loginRateLimiter, (req, res) => {
  const { username, password } = req.body || {};
  const ip = getClientIp(req);

  if (!username || !password) {
    logAuth({ event: 'login', username: username || 'unknown', ip, success: false, message: 'Missing credentials' });
    return res.status(400).json({ error: 'Username and password are required' });
  }

  const users = loadUsers();
  const user = users.find((u) => u.username === username);

  if (!user) {
    logAuth({ event: 'login', username, ip, success: false, message: 'User not found' });
    return res.status(401).json({ error: 'Invalid username or password' });
  }

  bcrypt.compare(password, user.password, (err, match) => {
    if (err) {
      logAuth({ event: 'login', username, ip, success: false, message: 'bcrypt error: ' + err.message });
      return res.status(500).json({ error: 'Internal server error' });
    }

    if (!match) {
      logAuth({ event: 'login', username, ip, success: false, message: 'Incorrect password' });
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const payload = {
      id: user.id,
      username: user.username,
      role: user.role
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: parseExpiryToMs(JWT_EXPIRES_IN)
    });

    logAuth({ event: 'login', username, ip, success: true, message: 'Login successful' });

    res.json({
      success: true,
      user: { username: user.username, role: user.role }
    });
  });
});

// POST /logout
router.post('/logout', (req, res) => {
  const ip = getClientIp(req);
  const username = req.user ? req.user.username : 'unknown';

  res.clearCookie('token', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict'
  });

  logAuth({ event: 'logout', username, ip, success: true, message: 'User logged out' });

  res.json({ success: true });
});

// Converts strings like '8h', '15m', '1d' to milliseconds. Falls back to 8 hours.
function parseExpiryToMs(expiry) {
  const match = /^(\d+)([smhd])$/.exec(expiry);
  if (!match) return 8 * 60 * 60 * 1000;

  const value = parseInt(match[1], 10);
  const unit = match[2];

  switch (unit) {
    case 's': return value * 1000;
    case 'm': return value * 60 * 1000;
    case 'h': return value * 60 * 60 * 1000;
    case 'd': return value * 24 * 60 * 60 * 1000;
    default: return 8 * 60 * 60 * 1000;
  }
}

module.exports = router;
