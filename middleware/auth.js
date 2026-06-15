// middleware/auth.js
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is not set. Please configure it in your .env file.');
}

/**
 * Express middleware: verifies JWT from HttpOnly cookie.
 * Attaches decoded user info to req.user on success.
 */
function authenticateToken(req, res, next) {
  const token = req.cookies && req.cookies.token;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }
    req.user = decoded;
    next();
  });
}

/**
 * Express middleware: requires the authenticated user to have role 'admin'.
 * Must be used after authenticateToken.
 */
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

/**
 * Verifies a JWT token string (used for WebSocket handshake).
 * Returns decoded payload or null if invalid/expired.
 */
function verifyTokenString(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return null;
  }
}

module.exports = {
  authenticateToken,
  requireAdmin,
  verifyTokenString,
  JWT_SECRET
};
