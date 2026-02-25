import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT) || 3001,
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  frontendOrigins: (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean),

  ollama: {
    baseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
    defaultModel: process.env.OLLAMA_DEFAULT_MODEL || 'llama3.2:latest',
    codeModel: process.env.OLLAMA_CODE_MODEL || 'llama3:latest',
    fastModel: process.env.OLLAMA_FAST_MODEL || 'phi3:latest',
    visionModel: process.env.OLLAMA_VISION_MODEL || 'llava:latest',
  },

  db: {
    sqlitePath: process.env.SQLITE_PATH || './data/agent-os.db',
    lanceDbPath: process.env.LANCE_DB_PATH || './data/vector',
  },

  apis: {
    gnews: process.env.GNEWS_API_KEY || '',
    alphaVantage: process.env.ALPHA_VANTAGE_API_KEY || '',
    tmdb: process.env.TMDB_API_KEY || '',
    openai: process.env.OPENAI_API_KEY || '',
    anthropic: process.env.ANTHROPIC_API_KEY || '',
    gemini: process.env.GEMINI_API_KEY || '',
    google: process.env.GOOGLE_API_KEY || '',
    omdb: process.env.OMDB_API_KEY || '',
    googleBooks: process.env.GOOGLE_BOOKS_API_KEY || '',
    openMeteo: process.env.OPEN_METEO_URL || 'https://api.open-meteo.com/v1',
    coinGecko: process.env.COINGECKO_URL || 'https://api.coingecko.com/api/v3',
    restCountries: process.env.REST_COUNTRIES_URL || 'https://restcountries.com/v3.1',
    openFoodFacts: process.env.OPENFOODFACTS_URL || 'https://world.openfoodfacts.org',
    jikan: process.env.JIKAN_URL || 'https://api.jikan.moe/v4',
    hackerNews: process.env.HACKERNEWS_URL || 'https://hacker-news.firebaseio.com/v0',
    libreTranslate: process.env.LIBRETRANSLATE_URL || 'https://libretranslate.com',
    // New free APIs — no key required
    nominatim: 'https://nominatim.openstreetmap.org',
    overpass: 'https://overpass-api.de/api/interpreter',
    osrm: 'https://router.project-osrm.org',
    mealdb: 'https://www.themealdb.com/api/json/v1/1',
    deezer: 'https://api.deezer.com',
    itunesSearch: 'https://itunes.apple.com',
    openTrivia: 'https://opentdb.com/api.php',
    jokeApi: 'https://v2.jokeapi.dev',
    quotable: 'https://api.quotable.io',
    freeDictionary: 'https://api.dictionaryapi.dev/api/v2/entries/en',
    exchangeRate: 'https://open.er-api.com/v6/latest',
    openFda: 'https://api.fda.gov',
    wger: 'https://wger.de/api/v2',
    dogApi: 'https://dog.ceo/api',
    catApi: 'https://api.thecatapi.com/v1',
    remoteOk: 'https://remoteok.com/api',
    carQuery: 'https://www.carqueryapi.com/api/0.3',
    numbersApi: 'http://numbersapi.com',
    dummyJSON: 'https://dummyjson.com',
    // Optional key-based
    adzunaAppId: process.env.ADZUNA_APP_ID || '',
    adzunaApiKey: process.env.ADZUNA_API_KEY || '',
    youtubeApiKey: process.env.YOUTUBE_API_KEY || '',
  },

  gmail: {
    clientId: process.env.GMAIL_CLIENT_ID || '',
    clientSecret: process.env.GMAIL_CLIENT_SECRET || '',
    redirectUri: process.env.GMAIL_REDIRECT_URI || 'http://localhost:3001/api/email/callback',
  },
};
