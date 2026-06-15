# Terminal Server

A production-ready Node.js web application that lets authenticated users access a real Linux terminal (bash) on the host Ubuntu server through a browser, using `node-pty`, WebSockets, and `xterm.js`.

> ⚠️ **Security Warning**: This application gives authenticated users a real shell on the host machine, running as whatever OS user the Node process runs as. Anyone who can authenticate effectively has shell access to your server. Only deploy this on trusted networks, behind strong authentication, ideally with VPN/IP allowlisting, and consider running the Node process as a low-privilege, sandboxed user (or inside a container) rather than root.

---

## 1. Folder Structure

```
terminal-server/
├── server.js
├── package.json
├── users.json
├── .env.example
├── logs/
│   ├── commands.log
│   └── auth.log
├── middleware/
│   ├── auth.js
│   └── rateLimit.js
├── routes/
│   ├── auth.js
│   └── profile.js
├── websocket/
│   └── terminal.js
├── scripts/
│   └── hash-password.js
├── public/
│   ├── login.html
│   ├── terminal.html
│   ├── login.js
│   ├── terminal.js
│   └── styles.css
└── utils/
    └── logger.js
```

---

## 2. Installation

Requires Node.js 18+ and a Linux build toolchain (for `node-pty`'s native bindings).

```bash
# Install build dependencies for node-pty on Ubuntu
sudo apt update
sudo apt install -y build-essential python3 make g++

# Install project dependencies
cd terminal-server
npm install
```

### Configure environment

```bash
cp .env.example .env
```

Edit `.env` and set a strong random `JWT_SECRET` (e.g. `openssl rand -hex 32`), and set `CORS_ORIGIN` to your frontend domain.

### Set up users

`users.json` ships with placeholder password hashes that **will not work**. Generate real bcrypt hashes:

```bash
node scripts/hash-password.js 'YourStrongPassword123!'
```

Copy the printed hash into `users.json` for each user:

```json
[
  {
    "id": 1,
    "username": "admin",
    "password": "<paste bcrypt hash here>",
    "role": "admin"
  },
  {
    "id": 2,
    "username": "user",
    "password": "<paste bcrypt hash here>",
    "role": "user"
  }
]
```

---

## 3. Running

```bash
npm start
```

The server listens on `http://localhost:4000` (configurable via `PORT` in `.env`).

Open `http://localhost:4000/login.html`, sign in, and you'll be redirected to the terminal.

---

## 4. API Endpoints

| Method | Path        | Description                                  |
|--------|-------------|-----------------------------------------------|
| POST   | `/login`    | Authenticate, sets `token` HttpOnly cookie     |
| POST   | `/logout`   | Clears the auth cookie                         |
| GET    | `/profile`  | Returns current user info (requires auth)      |
| GET    | `/health`   | Public health check                            |
| WS     | `/terminal` | WebSocket endpoint for the PTY session (requires auth cookie) |

---

## 5. PM2 Deployment

Install PM2 globally:

```bash
sudo npm install -g pm2
```

Start the app:

```bash
pm2 start server.js --name terminal-server
```

Save the process list and configure PM2 to start on boot:

```bash
pm2 save
pm2 startup
```

Run the command that `pm2 startup` outputs (it will be something like a `systemctl enable` command for a generated service).

Useful commands:

```bash
pm2 logs terminal-server
pm2 restart terminal-server
pm2 stop terminal-server
```

---

## 6. Ubuntu Server Deployment Notes

1. Create a dedicated, low-privilege user to run the app (recommended over root):
   ```bash
   sudo adduser --system --group terminalsrv
   ```
2. Place the project in e.g. `/opt/terminal-server` and ensure the `terminalsrv` user owns it:
   ```bash
   sudo chown -R terminalsrv:terminalsrv /opt/terminal-server
   ```
3. Run PM2 under that user (or use a systemd service running as that user).
4. Ensure `logs/` is writable by the running user.
5. Open only the necessary firewall port (the Nginx HTTPS port, 443); keep port 4000 bound to localhost only.

---

## 7. Nginx Reverse Proxy Configuration

This config proxies `https://terminal.example.com` to the app running on `localhost:4000`, including WebSocket support for `/terminal`.

```nginx
# /etc/nginx/sites-available/terminal-server

server {
    listen 80;
    server_name terminal.example.com;

    # Redirect all HTTP to HTTPS
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name terminal.example.com;

    ssl_certificate     /etc/letsencrypt/live/terminal.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/terminal.example.com/privkey.pem;

    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    # General proxy settings
    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # WebSocket proxy for the terminal endpoint
    location /terminal {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;

        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Keep long-lived WebSocket connections alive
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
```

Enable the site:

```bash
sudo ln -s /etc/nginx/sites-available/terminal-server /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

## 8. HTTPS Setup (Let's Encrypt example)

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d terminal.example.com
```

Certbot will automatically edit the Nginx config to add the SSL certificate paths and set up renewal via a systemd timer / cron job. Verify auto-renewal:

```bash
sudo certbot renew --dry-run
```

---

## 9. Security Recommendations

- **Change all default passwords** before exposing the server, and generate hashes with `scripts/hash-password.js`.
- **Use a strong, random `JWT_SECRET`** (at least 32 bytes of entropy) and keep `.env` out of version control.
- **Run behind HTTPS only** — set `NODE_ENV=production` so cookies are marked `Secure`.
- **Restrict network access**: bind the app to `127.0.0.1` and only expose it via Nginx; ideally restrict access to the Nginx vhost via VPN, IP allowlist, or an additional auth layer (e.g. Nginx basic auth or mutual TLS) in front of the login page.
- **Run as a non-root, low-privilege user**, or inside a container/sandbox, since each terminal session is a real bash shell with that user's permissions.
- **Review `logs/auth.log` and `logs/commands.log` regularly** — these record login attempts and every keystroke sent to the terminal, which is useful for auditing but also sensitive (treat as secrets — restrict file permissions).
- **Rotate `JWT_SECRET` periodically** and keep `JWT_EXPIRES_IN` reasonably short; the inactivity timeout (`SESSION_INACTIVITY_TIMEOUT_MS`) closes idle terminal sessions automatically.
- **Keep dependencies updated** (`npm audit`, `npm outdated`) — especially `node-pty`, `ws`, and `jsonwebtoken`.
- **Consider 2FA** for an additional layer if this is exposed beyond a fully trusted internal network.
- **Limit the `admin` role**'s additional privileges in your own extensions — currently `role` is recorded in the JWT but not used to restrict shell access (every authenticated user gets a full bash shell as the host's Node user).
