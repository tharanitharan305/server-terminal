// routes/profile.js
const express = require('express');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// GET /profile - returns current authenticated user's info
router.get('/profile', authenticateToken, (req, res) => {
  res.json({
    id: req.user.id,
    username: req.user.username,
    role: req.user.role
  });
});

module.exports = router;
