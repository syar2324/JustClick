# Deployment Guide (Vercel + Backend + Ollama)

This project should be deployed as:

- Frontend (`agent-os/frontend`) on Vercel
- Backend (`agent-os/backend`) on a Node host (Railway/Render/Fly/VM)
- Ollama on the backend machine (or reachable private network host)

Vercel alone is not enough for this backend because this app uses:

- long-running Express server
- Socket.IO server
- local Ollama runtime

## 1) Deploy Backend

Deploy `agent-os/backend` to your Node host.

Set environment variables:

- `PORT=3001` (or provider default)
- `NODE_ENV=production`
- `FRONTEND_URL=https://your-frontend.vercel.app`
- `OLLAMA_BASE_URL=http://127.0.0.1:11434` (if Ollama on same host)
- `TMDB_API_KEY=...` (optional, used by CineSync)

Keep these empty if not used:

- `OPENAI_API_KEY=`
- `ANTHROPIC_API_KEY=`
- `GEMINI_API_KEY=`
- `GOOGLE_API_KEY=`

Run command:

- `npm run start`

Health check:

- `https://your-backend-domain.com/api/health`

## 2) Install Ollama on Backend Host

Install Ollama and pull required models:

- `ollama pull llama3.2`
- `ollama pull phi3`
- `ollama pull llama3`

Ensure Ollama service is running:

- `ollama serve`

## 3) Deploy Frontend to Vercel

Create a Vercel project using this repo with:

- Root Directory: `agent-os/frontend`
- Framework: Vite
- Build Command: `npm run build`
- Output Directory: `dist`

Set Vercel environment variables:

- `VITE_BACKEND_URL=https://your-backend-domain.com`
- `VITE_SOCKET_URL=https://your-backend-domain.com`

`frontend/vercel.json` already includes SPA rewrite support.

## 4) Verify End-to-End

After deploy:

1. Open frontend URL.
2. Open browser devtools and confirm API calls go to backend domain.
3. Check socket connection established.
4. Test:
   - Chat page response
   - CineSync trending list
   - Social room creation/join

## 5) CORS Notes

`FRONTEND_URL` supports comma-separated origins if needed, e.g.:

`FRONTEND_URL=https://app.vercel.app,https://www.app.com`

Backend CORS and Socket.IO origin checks are wired to this value.
