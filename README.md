# Md Arafat Hossain — FDE-minded Full-Stack Developer

A personal developer website and private workspace. The public site, contact inbox, repository, and to-do list use plain HTML, CSS, and JavaScript. Express and SQLite provide the backend and admin API.

## Run locally

Requires Node.js 20.19 or newer.

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env` and set `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` to your own values.
3. Start the site: `npm run dev`
4. Open `http://localhost:4000`. The private workspace is at `/admin`.

The first server start creates the SQLite database and seeds the profile, education, experience, and skill cards. The admin account is created from the `.env` values if no admin exists yet.

## Features

- Responsive profile site with education, experience, skills, projects, a personal repository, and three contact choices.
- The contact area first shows three equally sized buttons. Selecting one opens the matching chat links or form.
- Private admin workspace for profile and content updates, uploads, task tracking, and contact inbox management.
- JWT admin login, bcrypt password hashes, SQLite persistence, Multer uploads, server-side validation, rate limits, Helmet, and optional Nodemailer delivery.
- All uploaded files are stored outside the public asset directory. Private repository files require admin authentication.

## Production deployment

Deploy as a Node.js web service (for example, Render or Railway). Set `NODE_ENV=production`, `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in the host environment. Attach persistent storage for `data/` and `storage/uploads/`; SQLite and uploaded files must survive restarts. Configure SMTP settings to forward contact messages by email. Without SMTP, messages still appear in the protected Contact Inbox.

Use `npm start` as the start command. Configure `CORS_ORIGINS` only if the frontend is hosted on a separate origin. Back up the database and uploads directory.

## Project structure

```text
admin/                  Private workspace interface
public/                 Portfolio site, CSS, vanilla JS, and public assets
server/                 Express API, SQLite persistence, and middleware
server/routes/          Auth, content, uploads, and contact endpoints
storage/uploads/        Uploaded files (created on first run)
data/                   SQLite database (created on first run)
```
# protfolio-arafat-v1
