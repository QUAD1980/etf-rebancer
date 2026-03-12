# ETF Portfolio Rebalancer

A personal ETF portfolio tracker and rebalancer with real-time price fetching, buy-only rebalance plans, performance tracking, and tax loss harvesting suggestions.

## Features

- **Portfolio Setup** — Add up to 10 ETFs with ticker, shares, and average cost
- **Live Prices** — Real-time quotes via Finnhub API (free tier, 60 calls/min)
- **Auto-Fill Names** — ETF names populate automatically from built-in database + Finnhub search
- **Rebalance Calculator** — Shows drift from target allocation and buy-only rebalance plan
- **Cash Deployment** — Enter new cash to invest and see exactly how to allocate it
- **Performance Tracking** — Total gain/loss, per-ETF breakdown with cost basis
- **Tax Loss Harvesting** — Scans for unrealized losses and suggests replacement ETFs
- **Export CSV** — Download portfolio data for Excel or Google Sheets
- **Backup & Restore** — Save/load portfolio as JSON file for cross-device transfer

## Setup

1. Get a free API key at [finnhub.io](https://finnhub.io/register)
2. Deploy to Netlify (see below)
3. Open the site, click "Set API Key", paste your key

## Deploy to GitHub Pages

1. Create a new repo on GitHub
2. Upload all these files (see instructions below)
3. Go to repo **Settings** → **Pages** → Source: **GitHub Actions**
4. It auto-deploys on every push — your site goes live at `https://YOUR-USERNAME.github.io/REPO-NAME/`

## Tech Stack

- React 18 + Vite
- Finnhub API (real-time stock/ETF quotes)
- localStorage (data persistence)
- Hosted on GitHub Pages

## Local Development

```bash
npm install
npm run dev
```

Open http://localhost:5173
