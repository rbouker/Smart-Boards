# Smart Boards – Guest Gallery

Shows photos & short info about the current guests on all Smart Boards in the building. Clicking a photo opens the detail view (large photo, info about the person on the left, info about the topic on the right). Guests are managed centrally through an admin interface – changes appear automatically on all boards.

![Display view with demo guests](docs/display.png)

![Detail view of a guest](docs/detail.png)

*Screenshots show fictional demo guests.*

## One-Time Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create the `.env` file (template: `.env.example`):
   ```bash
   cp .env.example .env
   ```

   > **Logos:** the header logos (`public/images/logo-him.jpg`, `public/images/logo-bonn.png`) are not part of this repository. Place your own logo files there under these names, or upload logos later in the admin area.

3. Set the admin password:
   ```bash
   npm run hash-password
   ```
   This command asks for a password and prints a hash. Paste that hash into `.env` as `ADMIN_PASSWORD_HASH`.

4. Also set `SESSION_SECRET` in `.env` to a long random string (e.g. generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).

## Starting

```bash
npm start
```

The server then runs on `http://localhost:5500` (port changeable via `PORT` in `.env`).

- **Display view** (for the boards): `http://<server-ip>:5500/`
- **Admin view** (for managing guests): `http://<server-ip>:5500/admin`
- **Guest submission form**: `http://<server-ip>:5500/submit`

## Managing Guests

Sign in at `/admin` with the configured password. There you can add, edit, and delete guests:

- **Photo** (required when creating, JPG/PNG/WEBP, max. 8 MB)
- **Name**
- **Start Date** / **End Date** (exact dates – shown as the period, e.g. "12 Sep 2026 – 20 Dec 2026")
- **Office Number** / **Email** (both optional; shown together in the detail view under "You can contact me here: ...")
- **Area of Research** (short, shown on the tile)
- **About the Person** (shown on the left in the detail view)
- **My Area of Research** (longer text, shown on the right in the detail view)
- **Order** (number – smaller number appears further to the front in the gallery)

Changes appear on the boards automatically:
- The display page checks for new data every 5 minutes
- Additionally, every display page fully reloads once nightly at 3am (robustness for 24/7 operation)

**Automatic removal:** the day after a guest's End Date has passed, they are removed automatically (including their photo) — no manual cleanup needed. This is checked whenever a board loads the guest list, plus once an hour as a safety net.

## Header: logos and headline

In `/admin` (button **Header** at the top, or scroll to the bottom) the top bar of the display and of the guest form can be changed — a live preview shows the result while you type:

- **Headline:** any text next to the logos (leave empty for none), with size in px.
- **Logos:** upload new ones (PNG, JPG, WEBP or GIF, max. 4 MB; no SVG), replace the image of an existing one, remove one. Each logo has its own **height** in px.
- **Position:** every item (headline and each logo) sits in the **left**, **center** or **right** area of the bar; the **order** number sorts items inside an area (smaller number = further left).

Press **Save header** for size/position/headline changes; the boards pick them up within 5 minutes (they refresh on their own). Uploading, replacing and removing a logo image take effect immediately. **Reset to default** restores the two original logos without a headline. Large logos leave less room for the guest tiles. Uploaded logos are stored in `server/logos/` and the settings in the database, so both are part of the backup.

## University/ViewBoard-Only Access

Only devices on the University of Bonn network or the local ViewBoard network may reach the app — neither the display boards, `/admin`, nor the guest submission form (see below) are meant to be reachable from the public internet. This is enforced in two layers:

**1. In the app itself (already active).** Every request is checked against `ALLOWED_IP_RANGES` in `.env` (default: `131.220.0.0/16,10.249.0.0/16` — the Uni Bonn campus range, which also covers the university VPN, plus the eduroam/WiFi range in the HIM building). Requests from outside get a `403 Access restricted to the University of Bonn network.` The machine itself is always allowed, whether it opens the page via `localhost` or via its own network address. This works regardless of the network setup, but by itself it isn't a hard guarantee — it's a safety net.

**2. Windows Firewall rule on the server PC (do this once, recommended).** This blocks outside traffic before it even reaches the app — a second, independent layer. From an elevated (Administrator) PowerShell in the project folder:

```powershell
powershell -File deploy\setup-firewall.ps1
```

It creates one **Allow** rule for port 5500, limited to `131.220.0.0/16`, `10.249.0.0/16`, the board's hotspot `192.168.137.0/24` and the Fritz!Box WiFi `192.168.50.0/24`. Everyone else is refused by Windows' default (inbound connections without a matching Allow rule are blocked). Do **not** add an extra Block rule for the port: in the Windows Firewall a Block rule always wins over an Allow rule and would lock out the allowed networks too (the script removes the "block others" rule that older versions created). It can be run again at any time; existing rules are replaced. Adjust the ranges in the script if your network differs, and keep `ALLOWED_IP_RANGES` in `.env` in sync.

If these ranges aren't the whole picture (e.g. the VPN NATs into a different block), confirm the exact ranges with your university IT/network team.

## Guest Self-Submission Form

Guests can fill in their own profile at `/submit` — no login needed. A QR code linking there is shown in the bottom-right corner of the display boards, so a guest just scans it with their phone while standing in front of a board (their phone needs to be in a network that can reach the server, see "Guest WiFi" below).

### Guest WiFi (two QR codes)

If the board sits in a WiFi network that guests may join (e.g. the Fritz!Box network "Guest-WiFi"), the display can show **two** QR codes: **1.** join the WiFi, **2.** open the submission form. Set in `.env`:

```
WIFI_SSID=Guest-WiFi
WIFI_PASSWORD=...        # the WiFi password (printed into the QR code, so anyone who sees the board can read it)
WIFI_SECURITY=WPA        # WPA (also for WPA2/WPA3) or WEP
PUBLIC_URL=http://192.168.50.39:5500    # the board's own address in that WiFi (shown to guests as QR code 2)
GUEST_IP_RANGES=192.168.50.0/24         # devices in that WiFi
```

Without `WIFI_SSID` only the second QR code is shown. `PUBLIC_URL` is needed whenever the display itself is opened via `localhost`, because `localhost` inside a QR code would be useless to a phone. In the Fritz!Box, give the board a fixed IP address, otherwise the address in `PUBLIC_URL` can go stale.

**Guests in `GUEST_IP_RANGES` can only use the submission form** — not the guest list, not `/admin`, not the uploaded photos. A staff PC in the same WiFi that should keep full access can be added to `ALLOWED_IP_RANGES` as a single address, e.g. `192.168.50.50/32`. Be aware that handing out the password of the *main* WiFi gives guests access to everything else in that network (e.g. the router's own admin page); a separate guest WiFi is the safer choice, but devices in a Fritz!Box guest WiFi cannot reach devices in the main network, so the board would have to join the guest WiFi too.

Submissions do **not** appear on the boards immediately: they land in **Pending Submissions** at the top of `/admin`, and an email is sent to `NOTIFY_EMAIL` (see below) so staff know to look. There, you can **Edit**, **Approve** (publishes it), or **Reject** (deletes it) — nothing appears on the boards until approved.

Built-in abuse protection: a hidden honeypot field (bots tend to fill every field; real visitors never see it) and a rate limit of 8 submissions per hour per IP address.

**Email notification setup:** set these in `.env`:
```
SMTP_HOST=          # ask your network/IT team for an internal mail relay hostname
SMTP_PORT=25
SMTP_USER=          # leave empty if the relay allows sending from trusted internal IPs without auth
SMTP_PASS=
SMTP_FROM=smart-boards@example.org
NOTIFY_EMAIL=staff@example.org
```
Until `SMTP_HOST` is set, the app just logs a warning and keeps working normally — submissions still land in Pending Submissions, they just won't trigger an email yet.

## Deployment in the Building

The app needs to run permanently on a PC/server in the building network that all 28 boards can reach.

**Important - the app must run from a local path, not a network drive/share.** A Windows Service typically runs as `LocalSystem`, which cannot access personal network shares (e.g. a mapped `U:` drive) - only a genuinely local folder works reliably, especially before/without anyone logging in. The setup here therefore uses two locations:

- **`U:\Smart_Boards`** (or wherever this repo lives) - the source/dev copy, edited here.
- **`C:\SmartBoards`** - a local copy on the same PC, which is what the Windows Service actually runs. This is the one serving the boards.

**One-time setup of the local copy and service** (on the PC that will run permanently):
```powershell
# as a normal user, copy the project locally and install dependencies:
robocopy U:\Smart_Boards C:\SmartBoards /E /XD node_modules
cd C:\SmartBoards
npm install

# then from an ELEVATED (Administrator) terminal, from C:\SmartBoards:
npm run install-service
```
This registers and starts a Windows Service called **"SmartBoards"** (`StartType: Automatic`) that starts at boot with nobody logged in. Manage it like any other Windows service (`services.msc`, or `Restart-Service SmartBoards` / `Stop-Service SmartBoards` in an elevated PowerShell). To remove it entirely: `npm run uninstall-service` (also elevated, from `C:\SmartBoards`).

Service logs (stdout/stderr, crash restarts) are written next to the script under `C:\SmartBoards\server\daemon\`.

**After making code changes here in `U:\Smart_Boards`, deploy them to the running copy:**
```powershell
powershell -File U:\Smart_Boards\deploy\sync-to-local.ps1
```
This copies code/config to `C:\SmartBoards` **without** touching the live database or uploaded photos (those only exist in `C:\SmartBoards` from now on - `U:\Smart_Boards\server\data.sqlite` is stale/unused). If `package.json` changed, also run `npm install` in `C:\SmartBoards`. Then, from an elevated terminal: `Restart-Service SmartBoards`.

<details>
<summary>Migrating from the older pm2-based setup</summary>

If this server previously ran under `pm2` with `pm2-windows-startup` (login-triggered autostart), remove that first so both don't fight over port 5500:
```bash
pm2 delete smart-boards
pm2 save
pm2-startup uninstall
```
Then set up the local copy and service as described above.
</details>

**Display on the boards – fullscreen/kiosk mode:**

The 28 ViewBoards don't have an external PC behind them; they run directly on their built-in Android system. Kiosk/fullscreen setup therefore has to happen through the central **myViewBoard Manager** administration (look for something like "Kiosk Mode", "Digital Signage", or "Home Page/Custom URL" there) and set `http://<server-ip>:5500/` as the fixed start URL for all boards. Ideally this can be set up once, centrally, for all boards at the same time instead of configuring each board individually.

In case the page should run in fullscreen on a regular Windows PC instead (e.g. for testing/demo purposes), there's also [`deploy/kiosk-start.bat`](deploy/kiosk-start.bat) – double-clicking it starts Chrome/Edge/Firefox automatically in fullscreen with no address bar (exit with Alt+F4). This file isn't relevant for the actual ViewBoards, though.

**Backups:** It's enough to regularly back up these two locations **on `C:\SmartBoards`** (the running copy, not `U:\Smart_Boards`):
- `server/data.sqlite` (all text)
- `server/uploads/` (all photos)

**Automatic daily backup:** [`deploy/backup.ps1`](deploy/backup.ps1) makes a consistent snapshot of the live database (safe while the server runs) plus a copy of all photos into a timestamped folder under `\\fileserver\share\Smart_Boards\backups` (a different machine, so a disk failure on the server PC doesn't take the backups with it) and keeps the last 14. It is registered as the Windows scheduled task **SmartBoardsBackup**, daily at 03:00. For it to run when nobody is logged in, switch the task to "run whether user is logged on or not" once, from an elevated PowerShell:
```powershell
$principal = New-ScheduledTaskPrincipal -UserId "<your-windows-user>" -LogonType S4U -RunLevel Limited
Set-ScheduledTask -TaskName "SmartBoardsBackup" -Principal $principal
```
To restore, stop the service, put `data.sqlite` and `uploads\` from a backup folder into `C:\SmartBoards\server\`, and start the service again.

## Board as its own server (with its own guest WiFi)

The board PC can run the server itself and offer its own WiFi for guests through the Windows **Mobile Hotspot** — no router and no wired network needed. Guests join the hotspot via the first QR code and open the form via the second one. The hotspot always gives the board `192.168.137.1` and guests `192.168.137.x`; guests may only use the submission form (`GUEST_IP_RANGES`).

**Setup on the board (once):**
1. Settings → Network & internet → **Mobile hotspot**: pick a name and password (Edit), turn it **on**, and switch off *"Turn off automatically when no devices are connected"*. Set the band to **2.4 GHz** (some phones don't find 5 GHz hotspots).
2. Install Node.js LTS from nodejs.org (once).
3. Extract the package (`SmartBoards-board-package.zip`) so that the project ends up in **`C:\SmartBoards`** — a local disk, not a network drive.
4. From an **Administrator** PowerShell:
   ```powershell
   powershell -ExecutionPolicy Bypass -File C:\SmartBoards\deploy\install-board.ps1
   ```
   It asks for the hotspot name and password (for the WiFi QR code), installs the dependencies and the Windows service, opens the firewall, adds a desktop shortcut and checks that the server answers. Run it with `-DryRun` first to see what it would do.

A package is built from the dev copy (code + `.env` + a snapshot of the live database and photos). Note that the board then has its **own** database: changes made elsewhere do not appear there automatically.

## Technical Overview

- Backend: Node.js + Express
- Database: SQLite (via Node's built-in `node:sqlite` module, no separate database server needed)
- Photo upload: `multer`
- Admin login: a shared password session (`express-session` + `bcryptjs`)
- QR code generation: `qrcode` (rendered server-side as SVG, no external service)
- Submission notification emails: `nodemailer`
- Runs as a Windows Service via `node-windows` for boot-time autostart
- Frontend: plain HTML/CSS/JavaScript, no build step needed

```
server/            Backend (Express, SQLite access, routes)
  uploads/          uploaded guest photos
public/            Frontend (display & admin pages)
```
