# 🤖 AgentOS - All-in-One AI Agents Platform

An agentic AI super-app with 17 specialized agents — like JustDial but powered entirely by AI. 100% free, 100% local.

## ✨ Agents

| Agent | Capability | Free APIs Used |
|---|---|---|
| 💬 AI Assistant | General chat & Q&A | Ollama (local) |
| 🌤️ Weather | Real-time forecasts | Open-Meteo (no key) |
| 📰 News | Tech & world news | Hacker News + GNews |
| 🔍 Search | Web + Wikipedia | DuckDuckGo + Wikipedia |
| 💰 Finance | Stocks & crypto prices | CoinGecko + Alpha Vantage |
| 💻 Code | Write, debug, execute code | GitHub API + local execution |
| 🎬 Entertainment | Movies, TV, anime | TMDB + Jikan |
| 🛒 Shopping | Food products & nutrition | Open Food Facts |
| ✈️ Travel | Countries & travel info | REST Countries |
| ❤️ Health | BMI, calories, fitness | Built-in calculators |
| 🌐 Translation | 100+ languages | LibreTranslate |
| 📄 Document | PDF/Doc analysis | Local file processing |
| 🔬 Research | Deep multi-source research | Multi-tool synthesis |
| 📅 Tasks | Todo & task management | Local SQLite |
| 👥 Social | Reddit & trending topics | Reddit (public) + HN |
| 🖼️ Image | Stock photos & prompts | Unsplash |
| ✉️ Email | Email drafting & composition | AI composition |

## 🚀 Quick Start

### Prerequisites
1. **Node.js 18+**: [nodejs.org](https://nodejs.org)
2. **Ollama**: [ollama.ai](https://ollama.ai) — install and run `ollama serve`
3. **Pull AI models**:
   ```bash
   ollama pull llama3.2
   ollama pull phi3
   ollama pull llama3
   ```

### Run AgentOS

**Windows:**
```
Double-click start.bat
```

**Manual:**
```bash
# Terminal 1 - Backend
cd backend && npm run dev

# Terminal 2 - Frontend
cd frontend && npm run dev
```

Open: **http://localhost:5173**

## 🌐 Deploy

For production deployment (Vercel frontend + hosted backend + Ollama), follow:

- **[DEPLOYMENT.md](./DEPLOYMENT.md)**

## 🔑 Free API Keys (Optional but Recommended)

Add to `backend/.env`:

| Service | Key Name | Get Free Key |
|---|---|---|
| GNews | GNEWS_API_KEY | [gnews.io](https://gnews.io) |
| Alpha Vantage | ALPHA_VANTAGE_API_KEY | [alphavantage.co](https://alphavantage.co) |
| TMDB | TMDB_API_KEY | [themoviedb.org](https://themoviedb.org/settings/api) |
| OMDb | OMDB_API_KEY | [omdbapi.com](https://omdbapi.com/apikey.aspx) |
| Google Books | GOOGLE_BOOKS_API_KEY | [console.cloud.google.com](https://console.cloud.google.com) |

**No API key needed for:** Open-Meteo, CoinGecko, REST Countries, Open Food Facts, Wikipedia, Hacker News, Reddit, Jikan, Open Library

## 🏗️ Tech Stack (All Free)

- **Frontend**: React 18 + Vite + TailwindCSS + Zustand + Socket.io-client
- **Backend**: Node.js + Express + Socket.io
- **AI**: LangChain.js + Ollama (100% local models)
- **Database**: SQL.js (SQLite in-memory, persisted to disk)
- **Streaming**: Socket.io for real-time token streaming

## 📁 Project Structure

```
agent-os/
├── backend/          # Node.js + Express API
│   ├── src/agents/   # 17 AI agents
│   ├── src/tools/    # External API tools
│   ├── src/core/     # Orchestrator, router, memory
│   └── data/         # SQLite database
├── frontend/         # React app
│   └── src/
│       ├── pages/    # Dashboard, Chat, Tasks, etc.
│       └── components/ # UI components
└── start.bat         # Windows launcher
```

## 🔧 Adding New Agents

Create `backend/src/agents/MyAgent.js`:

```javascript
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry } from '../core/AgentRegistry.js';

class MyAgent extends BaseAgent {
  constructor(deps) {
    super('my-agent', { model: 'llama3.2:latest', systemPrompt: '...' }, deps);
  }
  async initialize() { this.tools = [/* your tools */]; }
}

agentRegistry.register('my-agent', MyAgent, {
  name: 'My Agent', description: '...', category: 'UTILITY',
  icon: 'Bot', color: '#6366f1', keywords: ['...'], examples: ['...'],
});
```

Then import it in `backend/src/app.js` — that's it!
