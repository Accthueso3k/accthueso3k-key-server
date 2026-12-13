# Accthueso3k Key Server (starter)

This is a deployable starter for a key-management server. It is **not yet wired to the APK**.

## Deploy
1. Create a PostgreSQL database with your hosting provider.
2. Create a Node.js web service from this folder (Node 20+).
3. Set environment variables:
   - `DATABASE_URL`: PostgreSQL connection string
   - `ADMIN_TOKEN`: long random admin secret (do not share it)
   - `PGSSLMODE`: optional; set to `disable` only for a local database without TLS
4. Build command: `npm install`
5. Start command: `npm start`
6. After deployment, open `https://YOUR-SERVICE-DOMAIN/admin`.

## Admin
Enter `ADMIN_TOKEN`, then create or activate a key. The default form is prefilled with `Accthueso3k`.

## API
- `GET /health`
- `POST /api/keys/validate` JSON: `{"key":"Accthueso3k"}`
- `POST /admin/api/keys` (Bearer admin token) JSON: `{"key":"...","label":"..."}`
- `GET /admin/api/keys` (Bearer admin token)
- `POST /admin/api/keys/:id/disable` (Bearer admin token)

Keys are stored as SHA-256 hashes in PostgreSQL. The admin interface sends the admin token only from the browser to this server over HTTPS; use a strong token and do not expose it.

## APK integration note
Static inspection of the supplied APK found references to these existing service URLs:
- `https://thanden.fun/api/map-v9-session.php`
- `https://thanden.fun/api/mv99-connect.php`
- `https://thanden.fun/api/mv99-profile.php`
- `https://thanden.fun/api/mv99-start.php?token=...`

The APK also contains `MAPADR-KeyVerification`, `MAPADR-Login`, `MAPADR-Session`, and `MAPADR-MenuLoader` strings. This starter API uses a generic JSON contract. The APK's exact request fields, response JSON, signing/session rules, and menu-loading contract still need to be inspected before pointing the APK at this server. Do not assume changing a base URL alone will work.

## Security
Use HTTPS. Keep `ADMIN_TOKEN` private. Do not put database credentials or the admin token in the APK.
