# Md Arafat Hossain — FDE-minded Full-Stack Developer

A personal developer website and private workspace. The public site, contact inbox, repository, and to-do list use plain HTML, CSS, and JavaScript. Express uses Neon PostgreSQL on Render and SQLite for local development.

## Run locally

Requires Node.js 22.13 or newer.

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env` and set `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` to your own values.
3. Start the site: `npm run dev`
4. Open `http://localhost:4000`. The private workspace is at `/admin`.

Without DATABASE_URL the first local start creates the SQLite database and seeds the profile, education, experience, and skill cards. The admin account is created from the `.env` values if no admin exists yet.

## ORU Workspace

Open `/admin` for ORU and `/admin/portfolio` for the portfolio editor, planner, repository and inbox. Sign in with the configured owner account. Use a unique password of 12 to 72 bytes for new deployments. The server uses HttpOnly sessions. The Neon database holds the site, private documents, planner, notes, campaigns, projects, workflows and conversations. A ChatGPT plan connection is available only in the local SQLite workspace. The owner's online ORU uses Vercel AI Gateway when ORU_VERCEL_GATEWAY=true on Render. The hosted function authenticates via the production deployment's OIDC identity. No ChatGPT session or client-side key is involved. The gateway uses NVIDIA Nemotron 3.5 Lightning Free. The function verifies zero input and output pricing on every request and has no paid fallback. NVIDIA may retain prompts and replies, including text from selected documents. No image input is available on this model. A configured ORU_API_KEY and ORU_MODEL pair overrides this option. Disable the gateway for other installations until both fixed service URLs in server/oru/gateway.js and server/gateway-function.js belong to that installation. This handoff assumes one Render instance. Never put API secrets in Vercel client assets.

## Features

- Responsive profile site with education, experience, skills, projects, a personal repository, and three contact choices.
- The contact area first shows three equally sized buttons. Selecting one opens the matching chat links or form.
- Private admin workspace for profile and content updates, uploads, task tracking, and contact inbox management.
- Session-based admin login, bcrypt password hashes, persistent storage, Multer uploads, server-side validation, rate limits, Helmet, and optional Nodemailer delivery.
- All uploaded files are stored outside the public asset directory. Private repository files require admin authentication.

## Production deployment

Render Free requires a dedicated PostgreSQL database. The server reads DATABASE_URL from the service environment. Uploaded bytes, captions, site data, messages and file permissions live in the database. An unavailable database stops startup. Do not put DATABASE_URL in Vercel frontend variables or Git.

### Moving the existing portfolio

1. Before any Render restart or config change, pause edits. Set SOURCE_ADMIN_EMAIL and SOURCE_ADMIN_PASSWORD for the existing portfolio in your local ignored .env. Run `node scripts/migrate.js backup before-neon`. This signs in only to the existing Render API. Review the backup under your home directory in portfolio-backup-before-neon. Keep it private and remove the source credentials from .env. This exports the admin state, inbox and referenced files. Already missing files and uploads without references cannot be recovered from this API.
2. Create a separate free Neon project. Copy the PostgreSQL URL from Connect into DATABASE_URL in the ignored local .env. Run `node scripts/migrate.js restore before-neon`. The import checks file hashes and runs in a transaction against an empty destination. Check the source again for new messages or edits before cutover. If it changed, repeat the export and restore to a fresh destination.
3. Set DATABASE_URL on the existing Render service together with the code update. Preserve the existing ADMIN_EMAIL, ADMIN_PASSWORD, CORS_ORIGINS and SMTP configuration. Use Node 22.13 or newer, `npm ci` and `npm start`. Deploy the matching admin JS on Vercel. Local SQLite remains available for development with DATABASE_URL unset.
4. Confirm /api/health reports postgres. Sign in again, verify the profile and inbox and upload a private file. After a restart, check the file downloads for the owner and public access is denied. Monitor database storage as files count toward the Neon quota. Back up PostgreSQL regularly.

Run `npm test` for PostgreSQL integration tests using PGlite. Set TEST_SQLITE=1 for the local adapter.

## Project structure

```text
admin/                  Private workspace interface
public/                 Portfolio site, CSS, vanilla JS, and public assets
server/                 Express API, database adapters, and middleware
server/routes/          Auth, content, uploads, and contact endpoints
storage/uploads/        Uploaded files (created on first run)
data/                   SQLite database (created on first run)
```
# protfolio-arafat-v1
