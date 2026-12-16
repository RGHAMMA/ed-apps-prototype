# Running Ed Apps on an Ubuntu server

This guide sets up one district on one Ubuntu 22.04 or 24.04 server (a district VM is fine). Each district gets its own server and its own database file, so district data never mixes.

Plan about an hour. You need: the server, a DNS name pointing at it (for example `edapps.district.org`), and someone who can create a Google or Microsoft sign-in app for the district.

## 1. Sign-in app (Google or Microsoft)

Do one or both. Staff sign in with their district account, and only people in the uploaded roster (or in `ADMIN_EMAILS`) get in.

**Google Workspace**
1. In Google Cloud console, create a project, then *APIs & Services → OAuth consent screen*: choose **Internal** so only district accounts can use it.
2. *Credentials → Create credentials → OAuth client ID*, type **Web application**.
3. Authorized redirect URI: `https://edapps.district.org/api/v1/auth/callback/google`
4. Copy the client ID and secret into `.env`. Set `GOOGLE_HOSTED_DOMAIN` to the district's domain.

**Microsoft 365 (Entra ID)**
1. Entra admin center → *App registrations → New registration*, single tenant.
2. Redirect URI (Web): `https://edapps.district.org/api/v1/auth/callback/microsoft`
3. *Certificates & secrets → New client secret*.
4. Copy the client ID, secret and the **tenant ID** into `.env` (`MICROSOFT_TENANT`).

Admins should have multi-factor sign-in turned on in Google or Microsoft. Ed Apps relies on the district's own sign-in for that.

## 2. Encrypted data disk

Student data must be encrypted at rest. On a district VM, the simplest route is a separate data disk encrypted by the hypervisor or cloud (for example Azure Disk Encryption, AWS EBS encryption, or VMware VM encryption). Otherwise use LUKS on the data volume. Mount it at `/var/lib/edapps`.

## 3a. Install with Docker (recommended)

```bash
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2 git caddy
git clone https://github.com/rghamma/ed-apps-prototype.git /opt/edapps && cd /opt/edapps
cp .env.example .env && nano .env        # fill in PUBLIC_URL, ADMIN_EMAILS and sign-in settings
sudo docker compose up -d --build
```

The compose file keeps the database in a Docker volume. To keep it on the encrypted disk instead, change `edapps-data:/data` to `/var/lib/edapps:/data`.

## 3b. Install with Node directly

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs git caddy sqlite3
sudo useradd --system --home /opt/edapps edapps
sudo git clone https://github.com/rghamma/ed-apps-prototype.git /opt/edapps && cd /opt/edapps
sudo npm ci && sudo npm run build
sudo mkdir -p /var/lib/edapps && sudo chown edapps:edapps /var/lib/edapps && sudo chmod 700 /var/lib/edapps
sudo cp .env.example /etc/edapps.env && sudo nano /etc/edapps.env && sudo chmod 600 /etc/edapps.env
sudo cp deploy/edapps.service /etc/systemd/system/ && sudo systemctl enable --now edapps
```

Node 22.5 or newer is required (Ed Apps uses Node's built-in SQLite).

## 4. HTTPS

Edit the host name in `deploy/Caddyfile`, then:

```bash
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile && sudo systemctl reload caddy
```

Caddy gets a certificate automatically. The app itself only listens on `127.0.0.1:3001`. Only ports 80 and 443 should be open on the firewall: `sudo ufw allow 80,443/tcp && sudo ufw allow OpenSSH && sudo ufw enable`.

## 5. First sign-in and data

1. Open `https://edapps.district.org` and sign in with an address from `ADMIN_EMAILS`.
2. Go to **Data** and upload the OneRoster CSV export (orgs, users, classes, enrollments, and demographics if available). Review, then save.
3. Upload each testing program's export: MAP Growth, Star, i-Ready, mCLASS, Amira. Check any rows that didn't match, then save.
4. Teachers can now sign in and see their classes.

## 6. Backups

```bash
sudo -u edapps crontab -e
# 15 2 * * * /opt/edapps/deploy/backup.sh /var/lib/edapps /var/backups/edapps
```

Backups contain student data. Keep them on encrypted storage, and delete them when the district's contract ends.

## Updating

```bash
cd /opt/edapps && sudo git pull && sudo npm ci && sudo npm run build && sudo systemctl restart edapps
# or with Docker: sudo docker compose up -d --build
```

## Never on a pilot server

`DEV_LOGIN=1` lets anyone pick any staff member and sign in as them. `SAMPLE_DATA=1` loads a made-up district. Both are for demos on your own computer only.
