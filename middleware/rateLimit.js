// middleware/rateLimit.js
const rateLimit = require('express-rate-limit');

// Limit repeated login attempts from the same IP
const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // limit each IP to 10 login requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again later.' },
  handler: (req, res, _next, options) => {
    res.status(options.statusCode).json(options.message);
  }
});

module.exports = {
  loginRateLimiter
};
