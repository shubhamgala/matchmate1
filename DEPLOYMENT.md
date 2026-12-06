# MATCHMATE — Production Deployment Guide (GitHub + Render + Vercel)

This guide deploys:
- **Backend (`backend/`)** → **Render** (Node.js + Express + Gemini API)
- **Frontend (`frontend/`)** → **Vercel** (React + TypeScript + Vite)

---

## A. Push Existing Project to GitHub

1. Create a new empty repository on GitHub (e.g. `matchmate`).
2. From `C:\Users\pgang\OneDrive\Desktop\MATCHMATE`, run:
   ```powershell
   git init
   git add .
   git status
   ```
   Verify that **no `.env` or `.env.local` files** appear in `git status`.
3. Commit and push:
   ```powershell
   git commit -m "Prepare MATCHMATE for production deployment"
   git branch -M main
   git remote add origin https://github.com/<your-username>/matchmate.git
   git push -u origin main
   ```

---

## B. Deploy `backend/` to Render

1. Sign in to **Render** → **New +** → **Web Service**.
2. Connect your `matchmate` GitHub repository.
3. Configure the service:
   - **Name**: `matchmate-backend`
   - **Root Directory**: `backend`
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
4. Click **Advanced** / **Environment Variables** and add:
   - `GEMINI_API_KEY` = `<your-gemini-api-key>`
   - `GEMINI_MODEL` = `gemini-3.5-flash-lite`
   - `REWIND_TIMEOUT_MS` = `25000`
   - `CORS_ORIGIN` = `http://localhost:5173` *(you will add your Vercel URL here in Step F)*
5. Click **Create Web Service** and wait for it to go **Live**.
6. Copy your Render URL, e.g. `https://matchmate-backend.onrender.com`, and verify health:
   Open `https://matchmate-backend.onrender.com/api/health` in your browser → should return `{"success":true,"message":"MATCHMATE backend is running!"}`.

---

## C. Deploy `frontend/` to Vercel

1. Sign in to **Vercel** → **Add New...** → **Project**.
2. Import your `matchmate` GitHub repository.
3. Configure the project:
   - **Framework Preset**: `Vite`
   - **Root Directory**: `frontend`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Add **Environment Variable**:
   - **Name**: `VITE_API_BASE_URL`
   - **Value**: `https://matchmate-backend.onrender.com` *(your exact Render URL from Step B, no trailing slash)*
5. Click **Deploy**.
6. Copy your deployed Vercel URL, e.g. `https://matchmate-app.vercel.app`.

---

## D. Update Backend CORS with Your Vercel Domain

1. Return to **Render** → `matchmate-backend` → **Environment**.
2. Update `CORS_ORIGIN` to:
   ```text
   https://matchmate-app.vercel.app,http://localhost:5173
   ```
3. Save changes (Render will automatically redeploy).

---

## E. Test the Public Application

1. Open your Vercel URL (`https://matchmate-app.vercel.app`).
2. Verify:
   - **Home Dashboard**, **Worth-It Radar**, **Match Centre** tabs load cleanly.
   - **Live 3D** and **3D Replay** render the 3D stadium + **Stadium Audio** controls.
   - **AI Match Assistant** and **AI Match Rewind** return live Gemini responses from your Render backend.
   - Refreshing the page preserves clean loading without 404 errors (`vercel.json` SPA rewrite).
