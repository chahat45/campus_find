# CampusFind — Lost & Found Portal (MERN)
 
A migration of Chahatpreet Singh's [MEAN-Project-l-f](https://github.com/chahat45/MEAN-Project-l-f), originally AngularJS + Express + MongoDB. The new frontend is React with TypeScript and Vite, backed by Express, Node.js and Mongoose.

## What changed

- Responsive React interface and client-side routing.
- Existing login, registration, listing reports, editing/deleting, search, categories, administrator dashboard, claim and dual confirmation flows retained.
- Bookmark reports. My Reports includes reports you created and claims you made.
- Rule-based match suggestions between lost and found reports (same category, shared words, location and near dates). This is **not AI**; matches are suggestions and must be verified by users.
- Claim cancellation and resolved-item history. The original project deleted the listing on final confirmation; now it records the resolved status.
- Public listing data hides private contact details and collection instructions. Only reporters, claimants and admins see those details.
- Uploaded photos are compressed to JPEG in the browser and stored in MongoDB (up to 700 KB decoded) instead of writing to server disk. Legacy images from the original repo are retained in public/uploads.
- PWA manifest, app icons, install assistance and an offline fallback. Private API data is never cached by the service worker.
- Vercel serverless function adapter and SPA routes. No separate Express host needed.

## Run locally (Linux, macOS or Windows)

Requirements: Node.js 20+ (22 recommended), npm, a MongoDB instance you control (Atlas or local).

1. Extract the project and open a terminal in the folder containing package.json.
2. Run:

   ```bash
   npm ci
   cp .env.example .env
   ```

   On Windows PowerShell replace cp with Copy-Item if needed.
3. Open .env and set MONGO_URI to your **own** database connection string. Use a separate database name such as campusfind for the first deployment. For a local MongoDB installation: mongodb://127.0.0.1:27017/campusfind
4. Generate a strong JWT secret and set JWT_SECRET in .env:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

   Keep this secret private; don't commit .env or paste either secret into a public message.
5. Run:

   ```bash
   npm run dev
   ```

   Open http://localhost:5173. The Vite development server proxies /api to Express at port 3001.
6. Create an account through the app. Create and view a report. For the claim flow, create a different account using a separate private browser window.

For a production-style local run:

```bash
npm run build
npm start
```

Open http://localhost:3001.

### Optional administrator or demo reports

An admin cannot be created by public registration. To create one, temporarily set ADMIN_EMAIL, ADMIN_PASSWORD (12–72 bytes) and optional ADMIN_NAME in your local .env and run:

```bash
npm run seed:admin
```

Remove the admin password from .env afterwards. Never commit it.

To add six explicitly labeled, fictional sample reports into a database you own:

```bash
ALLOW_DEMO_SEED=yes npm run seed:demo
```

On PowerShell set `$env:ALLOW_DEMO_SEED="yes"` before running the command. This is optional; a clean database initially has no reports.

## Deploy to Vercel

### A. MongoDB Atlas

1. Sign in to [Atlas](https://cloud.mongodb.com) and create a project and cluster (choose a plan appropriate to your budget).
2. Add a **database user**, with read/write rights limited to the application's database.
3. Configure **Network Access** so the Vercel backend can reach Atlas. Vercel's default outbound IPs can vary; if using Atlas's 0.0.0.0/0 allowance for a demo, restrict the database user, use a strong unique password and TLS, and understand that it opens network access worldwide. For production prefer a restricted or fixed egress setup.
4. In Connect → Drivers copy your MongoDB URI and insert your database user's password and database name. URL-encode special characters in credentials if needed. Do not publish it.

### B. GitHub

Keep your original MEAN repo unchanged. Create a **new, empty GitHub repository**, e.g. MERN-Lost-Found-Portal, and run from this project directory (not inside the original repo):

```bash
git init
git add .
git commit -m "Migrate Lost and Found Portal to MERN"
git branch -M main
git remote add origin https://github.com/chahat45/MERN-Lost-Found-Portal.git
git push -u origin main
```

Confirm that .env and node_modules are NOT staged. The remote URL is an example; use your actual new repository URL.

### C. Vercel

1. Sign in at https://vercel.com and choose Add New → Project.
2. Import the new GitHub repository.
3. Framework preset: **Vite**. Root directory: the folder containing package.json. Build command: npm run build. Output directory: dist.
4. Add Environment Variables to Production (and Preview if needed):
   - MONGO_URI: your Atlas URI.
   - JWT_SECRET: your private random secret (32+ characters).
5. Click Deploy. The vercel.json routes frontend URLs to index.html, and /api requests to api/handler.js, which invokes Express using the original request path.
6. Open the assigned deployment URL. Verify /api/health shows ok: true, databaseConfigured: true and authConfigured: true. This health endpoint checks configuration presence, not connectivity. Then sign up and submit a report to verify the actual Atlas connection. Test sign-in, image upload, search, claim, confirmation, bookmark, and a direct link refresh.
7. If environment variables change, redeploy. A 503 API response suggests missing configuration or an unreachable cluster; check Vercel function logs and Atlas network/user settings.

References: [Vercel Vite docs](https://vercel.com/docs/frameworks/frontend/vite), [Express on Vercel](https://vercel.com/docs/frameworks/backend/express), [Atlas connection docs](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/).

Deployment has not been performed from this workspace. It needs your Vercel login, repository write access and Atlas credentials entered privately.

## Android / TWA path

This version is an **installable PWA**, not a compiled APK/AAB. Once deployed over HTTPS:
- Open the Vercel URL in Android Chrome. Depending on browser support, choose Install app / Add to Home screen.
- For Android packaging, use Bubblewrap or Android Studio with [Trusted Web Activity quickstart](https://developer.chrome.com/docs/android/trusted-web-activity/quick-start). Configure the HTTPS deployment URL, app package name, signing key, and Digital Asset Links at /.well-known/assetlinks.json.
- Build/test APK on a device; generate signed AAB for Play Store if needed. The final Android package and device-origin verification require your deployed URL and signing certificate. Do not claim a native or Play Store release until complete.

## Folder map for interview

| File | What to explain |
|---|---|
| src/main.tsx | React components, state, effects, React Router, forms, auth context |
| src/types.ts | TypeScript types and shared data shapes |
| src/api.ts | HTTP fetch, bearer JWT, compressed image handling |
| src/styles.css | Responsive layouts, mobile breakpoints |
| backend/app.js | Express middleware, config checks, routes, error handling |
| backend/config/db.js | Cached MongoDB connection |
| backend/models/Item.js, User.js | Mongoose schema, references, bcrypt password hashing |
| backend/routes/auth.js | Registration/login and JWT generation |
| backend/routes/items.js | CRUD, search, matching, bookmarks, atomic claim and confirmation |
| backend/routes/admin.js | Admin-only routes |
| backend/utils.js | Input validation, privacy filtering, literal search, matching score |
| api/handler.js, vercel.json | Serverless adapter / routing |
| public/sw.js, manifest.webmanifest | Installable PWA and offline fallback |

### Request lifecycle

React form → fetch JSON → Express JSON middleware → JWT verification → authorization and validation → Mongoose query → MongoDB → JSON response → React re-render.

### Why MERN instead of MEAN?

The database and Express API concepts stay the same. AngularJS controllers and templates were replaced with typed, reusable React components, hooks, and React Router. This demonstrates framework migration without needlessly rewriting the entire system.

### Practical interview questions

- What is the difference between AngularJS and React? What is state vs props?
- Why use TypeScript? Why do server-side checks remain necessary?
- Explain how JWT is created and validated. How do you prevent unauthorized edits?
- Explain the Item/User relationship, search and pagination.
- How does an atomic database update avoid simultaneous claims?
- Why is storing photos on a server's filesystem unsuitable for serverless deployment?
- Explain PWA vs TWA vs native Android, APK vs AAB.
- Explain how matching works without machine learning.
- What still needs improving? Distributed rate limiting, verified campus accounts, stronger claim verification, email notifications, and external object storage for larger image volumes. In-memory auth rate limiting is a basic guard, not a distributed abuse prevention system.

## Verification

```bash
npm test
npm run build
```

The unit/API smoke tests run without MongoDB. The integration test is skipped unless you supply a database you control:

```bash
TEST_MONGO_URI=mongodb://127.0.0.1:27017/campusfind_test npm test
```

It creates two temporary users and items, verifies authentication, CRUD/search, privacy, bookmarks, matching, claiming, dual resolution, admin authorization, and cleans up its own test records.

## Security note about the old repository

The original repository contained a tracked .env file. Its contents were not copied. Treat any real database credentials or JWT secrets that were committed as exposed; rotate them and remove the tracked .env (also assess repository history). The new archive contains only .env.example. No database credentials, real records, local test database or node_modules are included.
