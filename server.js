const express = require('express');
const path = require('path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const fs = require('fs');

const SECRET =
  'super-secret-terminal-key';
const app = express();

app.use(express.static('public'));

app.get('/health', (req, res) => {
  res.json({
    status: 'success',
    message: 'Terminal Server Running'
  });
});
app.use(express.json());
function verifyToken(req, res, next) {

  const auth =
    req.headers.authorization;

  if (!auth) {
    return res.status(401).json({
      error: 'Token required'
    });
  }

  const token =
    auth.split(' ')[1];

  try {

    const decoded =
      jwt.verify(
        token,
        SECRET
      );

    req.user = decoded;

    next();

  } catch {

    return res.status(401).json({
      error: 'Invalid token'
    });
  }
}
app.get(
  '/profile',
  verifyToken,
  (req, res) => {

    res.json({
      success: true,
      user: req.user
    });

  }
);
app.post('/login', async (req, res) => {

  const { username, password } = req.body;

  const users =
    JSON.parse(
      fs.readFileSync(
  path.join(__dirname, 'users.json')
)
    );

  const user =
    users.find(
      u => u.username === username
    );

  if (!user) {
    return res.status(401).json({
      error: 'Invalid username'
    });
  }

  const valid =
    await bcrypt.compare(
      password,
      user.password
    );

  if (!valid) {
    return res.status(401).json({
      error: 'Invalid password'
    });
  }

  const token =
    jwt.sign(
      {
        username
      },
      SECRET,
      {
        expiresIn: '1d'
      }
    );

  res.json({
    success: true,
    token
  });

});
app.listen(4000, () => {
  console.log('Terminal Server Running on port 4000');
});