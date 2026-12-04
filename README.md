# Axes Store (`store.zainaxes.com`)

Official self-hosted app store and remote update backend for **ZainAxes** apps and tools across Android, Linux, Windows, macOS, iOS, and Web.

## Architecture (100% Free Forever)
- **Frontend & API:** Cloudflare Worker with Static Assets (`src/worker.js` + `public/`)
- **Domain:** `https://store.zainaxes.com` (Cloudflare DNS + SSL)
- **Binaries (>150 MB supported, up to 2 GB/file):** GitHub Releases (`zainaxes/axes-store`) or Cloudflare R2
- **Catalog:** `src/catalog.json`

## Endpoints
- `GET /` — Storefront with search & platform filters
- `GET /app/:slug` — Dedicated Play Store-style app page (e.g. `/app/savebin`)
- `GET /api/catalog` (or `/catalog.json`) — Full app catalog JSON
- `GET /api/apps/:slug` — Single app metadata
- `GET /api/check-update?id=<package_id>&versionCode=<int>&platform=<platform>` — Remote update check
- `GET /api/download/:slug/:platform` — Redirects to the binary download URL

## Adding a New App or Releasing an Update
1. Upload your binary (APK, EXE, AppImage, DMG, IPA, ZIP — up to 2 GB on GitHub Releases) to a new GitHub Release in `zainaxes/axes-store`.
2. Add or update the app entry in `src/catalog.json` (update `versionCode`, `versionName`, `sizeBytes`, `sha256`, `downloadUrl`, `releaseNotes`).
3. Deploy the Worker (`npx wrangler deploy` or via Cloudflare API).

## Android Remote Update Integration
In any Android app, call:
```kotlin
// GET https://store.zainaxes.com/api/check-update?id=com.zainaxes.savebin&versionCode=1&platform=android
```
If `updateAvailable == true`, download `downloadUrl`, verify `sha256`, and launch Android's `PackageInstaller` or `ACTION_VIEW` with `FileProvider`.
