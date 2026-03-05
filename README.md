# 🔥 RoastMySite AI

> Get brutally honest AI feedback on any website. No feelings spared.

A modern SaaS-style web app that analyses a website URL and generates a savage (but helpful) roast of its UX, design, and marketing copy using OpenAI.

## Features

- **Brutal Roast** — AI-generated comedic critique of any website
- **Problems Found** — Identifies UX, copy, and design issues
- **Fix Suggestions** — Actionable improvements
- **Roast Meter** — 🔥 1-5 flame rating
- **Fix My Website** — Generates better headlines, CTAs, and page structure
- Dark theme with animated gradient background & glassmorphism UI

## Tech Stack

- **Frontend:** HTML, TailwindCSS (CDN), Vanilla JavaScript
- **Backend:** Netlify Serverless Functions (Node.js)
- **AI:** OpenAI API (`gpt-4o-mini`)

## Project Structure

```
roastmysite-ai/
├── netlify/
│   └── functions/
│       └── analyze.js      # Serverless function (fetch site → extract text → OpenAI)
├── public/
│   ├── index.html           # Main page
│   ├── style.css            # Custom styles (gradient, glassmorphism, animations)
│   └── script.js            # Frontend logic
├── netlify.toml             # Netlify config
├── package.json             # Dependencies
└── README.md
```

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```

2. Install Netlify CLI:
   ```bash
   npm install -g netlify-cli
   ```

3. Create a `.env` file in the project root:
   ```
   OPENAI_API_KEY=your-openai-api-key-here
   ```

4. Start the dev server:
   ```bash
   netlify dev
   ```

5. Open `http://localhost:8888` in your browser.

## Deploy to Netlify

1. **Push to GitHub:**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/YOUR_USERNAME/roastmysite-ai.git
   git push -u origin main
   ```

2. **Connect to Netlify:**
   - Go to [app.netlify.com](https://app.netlify.com)
   - Click **"Add new site" → "Import an existing project"**
   - Select your GitHub repo

3. **Add environment variable:**
   - Go to **Site settings → Environment variables**
   - Add `OPENAI_API_KEY` with your OpenAI API key

4. **Deploy!**
   Netlify will auto-build and deploy. Every push to `main` triggers a new deploy.

## Environment Variables

| Variable | Description |
|---|---|
| `OPENAI_API_KEY` | Your OpenAI API key ([platform.openai.com/api-keys](https://platform.openai.com/api-keys)) |

## License

MIT
