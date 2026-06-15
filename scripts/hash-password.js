// scripts/hash-password.js
// Usage: node scripts/hash-password.js <plainTextPassword>
// Prints a bcrypt hash you can paste into users.json

const bcrypt = require('bcrypt');

const password = process.argv[2];

if (!password) {
  console.error('Usage: node scripts/hash-password.js <password>');
  process.exit(1);
}

bcrypt.hash(password, 10, (err, hash) => {
  if (err) {
    console.error('Error generating hash:', err);
    process.exit(1);
  }
  console.log(hash);
});
