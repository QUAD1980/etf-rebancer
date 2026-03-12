import { useState, useEffect, useCallback } from "react";

function uid() { return Math.random().toString(36).slice(2); }
const fmt = (n, d = 2) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtPct = n => fmt(n, 2) + "%";
const fmtUSD = n => "$" + fmt(n, 2);

const inputStyle = {
  background: "#0f172a", border: "1px solid #334155", borderRadius: 6,
  color: "#e2e8f0", padding: "6px 10px", fontSize: 13, outline: "none"
};

/* ──────────────────────────────────────────────
   LocalStorage helpers (replaces window.storage)
   ────────────────────────────────────────────── */
const storage = {
  get: (key) => { try { return localStorage.getItem(key); } catch { return null; } },
  set: (key, val) => { try { localStorage.setItem(key, val); } catch {} },
};

/* ──────────────────────────────────────────────
   Finnhub API — direct calls (no CORS issue
   when hosted on your own domain)
   Free tier: 60 calls/min
   ────────────────────────────────────────────── */

async function finnhubQuote(ticker, token) {
  const res = await fetch(
    `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(ticker)}&token=${token}`
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const d = await res.json();
  if (d.error) throw new Error(d.error);
  if (!d.c && d.c !== 0) throw new Error("No data");
  return { current: d.c, prevClose: d.pc, open: d.o, high: d.h, low: d.l, change: d.d, changePct: d.dp };
}

async function finnhubProfile(ticker, token) {
  // Try profile2 first (works for stocks)
  try {
    const res = await fetch(
      `https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(ticker)}&token=${token}`
    );
    if (res.ok) {
      const d = await res.json();
      if (d.name) return d.name;
    }
  } catch {}
  // Fallback: symbol search (works better for ETFs)
  try {
    const res = await fetch(
      `https://finnhub.io/api/v1/search?q=${encodeURIComponent(ticker)}&token=${token}`
    );
    if (res.ok) {
      const d = await res.json();
      const exact = d.result?.find(r => r.symbol === ticker.toUpperCase());
      if (exact?.description) return exact.description;
      if (d.result?.[0]?.description) return d.result[0].description;
    }
  } catch {}
  // Last resort: built-in map
  return ETF_NAMES[ticker.toUpperCase()] || null;
}

// Built-in names for common ETFs (fallback when Finnhub search misses)
const ETF_NAMES = {
  VTI: "Vanguard Total Stock Market ETF", ITOT: "iShares Core S&P Total US Stock Market ETF",
  VOO: "Vanguard S&P 500 ETF", IVV: "iShares Core S&P 500 ETF", SPY: "SPDR S&P 500 ETF Trust",
  SPLG: "SPDR Portfolio S&P 500 ETF", SPTM: "SPDR Portfolio S&P 1500 Composite Stock Market ETF",
  SCHB: "Schwab U.S. Broad Market ETF", SCHX: "Schwab U.S. Large-Cap ETF",
  VXUS: "Vanguard Total International Stock ETF", IXUS: "iShares Core MSCI Total International Stock ETF",
  VEA: "Vanguard FTSE Developed Markets ETF", IEFA: "iShares Core MSCI EAFE ETF",
  EFA: "iShares MSCI EAFE ETF", SCHF: "Schwab International Equity ETF",
  VWO: "Vanguard FTSE Emerging Markets ETF", IEMG: "iShares Core MSCI Emerging Markets ETF",
  EEM: "iShares MSCI Emerging Markets ETF", SCHE: "Schwab Emerging Markets Equity ETF",
  BND: "Vanguard Total Bond Market ETF", AGG: "iShares Core US Aggregate Bond ETF",
  SCHZ: "Schwab U.S. Aggregate Bond ETF",
  BNDX: "Vanguard Total International Bond ETF", IAGG: "iShares Core International Aggregate Bond ETF",
  BSV: "Vanguard Short-Term Bond ETF", SHY: "iShares 1-3 Year Treasury Bond ETF",
  SCHO: "Schwab Short-Term U.S. Treasury ETF", ISTB: "iShares Core 1-5 Year USD Bond ETF",
  BIV: "Vanguard Intermediate-Term Bond ETF", BLV: "Vanguard Long-Term Bond ETF",
  TLT: "iShares 20+ Year Treasury Bond ETF", IEF: "iShares 7-10 Year Treasury Bond ETF",
  VCSH: "Vanguard Short-Term Corporate Bond ETF", VCIT: "Vanguard Intermediate-Term Corporate Bond ETF",
  LQD: "iShares iBoxx $ Investment Grade Corporate Bond ETF",
  HYG: "iShares iBoxx $ High Yield Corporate Bond ETF", JNK: "SPDR Bloomberg High Yield Bond ETF",
  TIP: "iShares TIPS Bond ETF", VTIP: "Vanguard Short-Term Inflation-Protected Securities ETF",
  SCHP: "Schwab U.S. TIPS ETF", STIP: "iShares 0-5 Year TIPS Bond ETF",
  VUG: "Vanguard Growth ETF", IWF: "iShares Russell 1000 Growth ETF",
  SCHG: "Schwab U.S. Large-Cap Growth ETF", MGK: "Vanguard Mega Cap Growth ETF",
  VTV: "Vanguard Value ETF", IWD: "iShares Russell 1000 Value ETF",
  SCHV: "Schwab U.S. Large-Cap Value ETF",
  VB: "Vanguard Small-Cap ETF", IJR: "iShares Core S&P Small-Cap ETF",
  IWM: "iShares Russell 2000 ETF", SCHA: "Schwab U.S. Small-Cap ETF",
  VO: "Vanguard Mid-Cap ETF", IJH: "iShares Core S&P Mid-Cap ETF",
  VNQ: "Vanguard Real Estate ETF", IYR: "iShares U.S. Real Estate ETF",
  SCHH: "Schwab U.S. REIT ETF", VNQI: "Vanguard Global ex-U.S. Real Estate ETF",
  VYM: "Vanguard High Dividend Yield ETF", HDV: "iShares Core High Dividend ETF",
  SCHD: "Schwab U.S. Dividend Equity ETF", DVY: "iShares Select Dividend ETF",
  VIG: "Vanguard Dividend Appreciation ETF", DGRO: "iShares Core Dividend Growth ETF",
  VGT: "Vanguard Information Technology ETF", XLK: "Technology Select Sector SPDR Fund",
  QQQ: "Invesco QQQ Trust", QQQM: "Invesco NASDAQ 100 ETF",
  XLF: "Financial Select Sector SPDR Fund", XLV: "Health Care Select Sector SPDR Fund",
  XLE: "Energy Select Sector SPDR Fund", XLI: "Industrial Select Sector SPDR Fund",
  XLP: "Consumer Staples Select Sector SPDR Fund", XLY: "Consumer Discretionary Select Sector SPDR Fund",
  XLU: "Utilities Select Sector SPDR Fund", XLRE: "Real Estate Select Sector SPDR Fund",
  XLC: "Communication Services Select Sector SPDR Fund", XLB: "Materials Select Sector SPDR Fund",
  GLD: "SPDR Gold Shares", IAU: "iShares Gold Trust", SLV: "iShares Silver Trust",
  VT: "Vanguard Total World Stock ETF", ACWI: "iShares MSCI ACWI ETF",
  VGSH: "Vanguard Short-Term Treasury ETF", VGIT: "Vanguard Intermediate-Term Treasury ETF",
  VGLT: "Vanguard Long-Term Treasury ETF", EDV: "Vanguard Extended Duration Treasury ETF",
  GOVT: "iShares U.S. Treasury Bond ETF", MUB: "iShares National Muni Bond ETF",
  VTEB: "Vanguard Tax-Exempt Bond ETF", EMB: "iShares JP Morgan USD Emerging Markets Bond ETF",
  VWOB: "Vanguard Emerging Markets Government Bond ETF",
  ARKK: "ARK Innovation ETF", ARKG: "ARK Genomic Revolution ETF",
  COWZ: "Pacer US Cash Cows 100 ETF", JEPI: "JPMorgan Equity Premium Income ETF",
  JEPQ: "JPMorgan Nasdaq Equity Premium Income ETF",
};

async function fetchPrice(ticker, token) {
  try {
    const quote = await finnhubQuote(ticker, token);
    const price = quote.current > 0 ? quote.current : quote.prevClose;
    if (!price) return { error: "No price data" };
    const name = await finnhubProfile(ticker, token);
    return { price, name: name || "", quote };
  } catch (err) {
    return { error: err.message };
  }
}

/* ──────────────────────────────────────────────
   Tax Loss Harvesting — built-in replacement map
   Common ETF pairs that track similar indexes
   but are NOT substantially identical (different
   providers / slightly different indexes)
   ────────────────────────────────────────────── */

const TLH_MAP = {
  // US Total Market
  VTI: { replacement: "ITOT", replacementName: "iShares Core S&P Total US Stock Market ETF", reason: "Both track the total US market but use different indexes (CRSP vs S&P)." },
  ITOT: { replacement: "VTI", replacementName: "Vanguard Total Stock Market ETF", reason: "Both track the total US market but use different indexes (S&P vs CRSP)." },
  SPTM: { replacement: "VTI", replacementName: "Vanguard Total Stock Market ETF", reason: "Both cover total US market, different providers and indexes." },
  SCHB: { replacement: "VTI", replacementName: "Vanguard Total Stock Market ETF", reason: "Both cover broad US market, Schwab vs Vanguard, different indexes." },
  // S&P 500
  VOO: { replacement: "IVV", replacementName: "iShares Core S&P 500 ETF", reason: "Both track S&P 500 but from different providers (Vanguard vs iShares)." },
  IVV: { replacement: "VOO", replacementName: "Vanguard S&P 500 ETF", reason: "Both track S&P 500 but from different providers (iShares vs Vanguard)." },
  SPY: { replacement: "VOO", replacementName: "Vanguard S&P 500 ETF", reason: "Both track S&P 500, different trust structures and expense ratios." },
  SPLG: { replacement: "IVV", replacementName: "iShares Core S&P 500 ETF", reason: "Both track S&P 500, SPDR Portfolio vs iShares." },
  // International Developed
  VXUS: { replacement: "IXUS", replacementName: "iShares Core MSCI Total International Stock ETF", reason: "Both cover total international markets, FTSE vs MSCI indexes." },
  IXUS: { replacement: "VXUS", replacementName: "Vanguard Total International Stock ETF", reason: "Both cover total international markets, MSCI vs FTSE indexes." },
  VEA: { replacement: "IEFA", replacementName: "iShares Core MSCI EAFE ETF", reason: "Both cover developed international markets, FTSE vs MSCI." },
  IEFA: { replacement: "VEA", replacementName: "Vanguard FTSE Developed Markets ETF", reason: "Both cover developed international markets, MSCI vs FTSE." },
  EFA: { replacement: "VEA", replacementName: "Vanguard FTSE Developed Markets ETF", reason: "Both cover developed international, iShares MSCI vs Vanguard FTSE." },
  SCHF: { replacement: "VEA", replacementName: "Vanguard FTSE Developed Markets ETF", reason: "Both cover international developed, Schwab vs Vanguard." },
  // Emerging Markets
  VWO: { replacement: "IEMG", replacementName: "iShares Core MSCI Emerging Markets ETF", reason: "Both cover emerging markets, FTSE vs MSCI (slight country differences)." },
  IEMG: { replacement: "VWO", replacementName: "Vanguard FTSE Emerging Markets ETF", reason: "Both cover emerging markets, MSCI vs FTSE." },
  EEM: { replacement: "VWO", replacementName: "Vanguard FTSE Emerging Markets ETF", reason: "Both cover emerging markets, different indexes and expense ratios." },
  SCHE: { replacement: "VWO", replacementName: "Vanguard FTSE Emerging Markets ETF", reason: "Both cover emerging markets, Schwab vs Vanguard." },
  // US Bonds
  BND: { replacement: "AGG", replacementName: "iShares Core US Aggregate Bond ETF", reason: "Both track US investment-grade bonds, Bloomberg vs Bloomberg (different sampling)." },
  AGG: { replacement: "BND", replacementName: "Vanguard Total Bond Market ETF", reason: "Both track US aggregate bonds, different sampling methods." },
  SCHZ: { replacement: "BND", replacementName: "Vanguard Total Bond Market ETF", reason: "Both track US aggregate bonds, Schwab vs Vanguard." },
  // Short-Term Bonds
  BSV: { replacement: "ISTB", replacementName: "iShares Core 1-5 Year USD Bond ETF", reason: "Both cover short-term bonds, slightly different duration targets." },
  SHY: { replacement: "BSV", replacementName: "Vanguard Short-Term Bond ETF", reason: "Both cover short-term treasuries/bonds, iShares vs Vanguard." },
  SCHO: { replacement: "BSV", replacementName: "Vanguard Short-Term Bond ETF", reason: "Both cover short-term bonds, Schwab vs Vanguard." },
  // International Bonds
  BNDX: { replacement: "IAGG", replacementName: "iShares Core International Aggregate Bond ETF", reason: "Both cover international investment-grade bonds, different indexes." },
  IAGG: { replacement: "BNDX", replacementName: "Vanguard Total International Bond ETF", reason: "Both cover international bonds, iShares vs Vanguard." },
  // TIPS
  VTIP: { replacement: "STIP", replacementName: "iShares 0-5 Year TIPS Bond ETF", reason: "Both cover short-term TIPS, Vanguard vs iShares." },
  STIP: { replacement: "VTIP", replacementName: "Vanguard Short-Term Inflation-Protected Securities ETF", reason: "Both cover short-term TIPS." },
  TIP: { replacement: "SCHP", replacementName: "Schwab US TIPS ETF", reason: "Both track TIPS, iShares vs Schwab, different index weighting." },
  SCHP: { replacement: "TIP", replacementName: "iShares TIPS Bond ETF", reason: "Both track TIPS, Schwab vs iShares." },
  // Growth
  VUG: { replacement: "IWF", replacementName: "iShares Russell 1000 Growth ETF", reason: "Both cover US large-cap growth, CRSP vs Russell indexes." },
  IWF: { replacement: "VUG", replacementName: "Vanguard Growth ETF", reason: "Both cover US large-cap growth, Russell vs CRSP." },
  SCHG: { replacement: "VUG", replacementName: "Vanguard Growth ETF", reason: "Both cover US large-cap growth, Schwab vs Vanguard." },
  // Value
  VTV: { replacement: "IWD", replacementName: "iShares Russell 1000 Value ETF", reason: "Both cover US large-cap value, CRSP vs Russell indexes." },
  IWD: { replacement: "VTV", replacementName: "Vanguard Value ETF", reason: "Both cover US large-cap value, Russell vs CRSP." },
  SCHV: { replacement: "VTV", replacementName: "Vanguard Value ETF", reason: "Both cover US large-cap value, Schwab vs Vanguard." },
  // Small Cap
  VB: { replacement: "IJR", replacementName: "iShares Core S&P Small-Cap ETF", reason: "Both cover US small-cap, CRSP vs S&P indexes." },
  IJR: { replacement: "VB", replacementName: "Vanguard Small-Cap ETF", reason: "Both cover US small-cap, S&P vs CRSP." },
  IWM: { replacement: "VB", replacementName: "Vanguard Small-Cap ETF", reason: "Both cover US small-cap, Russell 2000 vs CRSP." },
  SCHA: { replacement: "VB", replacementName: "Vanguard Small-Cap ETF", reason: "Both cover US small-cap, Schwab vs Vanguard." },
  // Mid Cap
  VO: { replacement: "IJH", replacementName: "iShares Core S&P Mid-Cap ETF", reason: "Both cover US mid-cap, CRSP vs S&P indexes." },
  IJH: { replacement: "VO", replacementName: "Vanguard Mid-Cap ETF", reason: "Both cover US mid-cap, S&P vs CRSP." },
  // REITs
  VNQ: { replacement: "IYR", replacementName: "iShares US Real Estate ETF", reason: "Both cover US REITs, different index providers." },
  IYR: { replacement: "VNQ", replacementName: "Vanguard Real Estate ETF", reason: "Both cover US REITs, iShares vs Vanguard." },
  SCHH: { replacement: "VNQ", replacementName: "Vanguard Real Estate ETF", reason: "Both cover US REITs, Schwab vs Vanguard." },
  // Dividend
  VYM: { replacement: "HDV", replacementName: "iShares Core High Dividend ETF", reason: "Both focus on high-dividend US stocks, different screening criteria." },
  HDV: { replacement: "VYM", replacementName: "Vanguard High Dividend Yield ETF", reason: "Both focus on high-dividend US stocks, Morningstar vs FTSE." },
  SCHD: { replacement: "VYM", replacementName: "Vanguard High Dividend Yield ETF", reason: "Both target high-dividend stocks, Dow Jones vs FTSE indexes." },
  // Tech
  VGT: { replacement: "XLK", replacementName: "Technology Select Sector SPDR Fund", reason: "Both cover US tech sector, MSCI vs S&P sector classification." },
  XLK: { replacement: "VGT", replacementName: "Vanguard Information Technology ETF", reason: "Both cover US tech sector, S&P vs MSCI." },
  QQQ: { replacement: "QQQM", replacementName: "Invesco NASDAQ 100 ETF", reason: "Both track Nasdaq-100, different share class structure and expense ratio." },
  QQQM: { replacement: "VGT", replacementName: "Vanguard Information Technology ETF", reason: "Similar tech-heavy exposure, Nasdaq-100 vs MSCI IT index." },
};

function getTLHSuggestion(ticker) {
  return TLH_MAP[ticker?.toUpperCase()] || null;
}

/* ──────────────────────────────────────────────
   Main App
   ────────────────────────────────────────────── */

export default function App() {
  const [etfs, setEtfs] = useState([]);
  const [splitEq, setSplitEq] = useState(50);
  const [cash, setCash] = useState("");
  const [tab, setTab] = useState("portfolio");
  const [loaded, setLoaded] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");
  const [fetchingIds, setFetchingIds] = useState(new Set());
  const [fetchingAll, setFetchingAll] = useState(false);
  const [fetchProgress, setFetchProgress] = useState({ current: 0, total: 0, ticker: "", done: [] });
  const [lastUpdated, setLastUpdated] = useState(null);
  const [showExport, setShowExport] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [copied, setCopied] = useState(false);
  const [fetchErrors, setFetchErrors] = useState([]);
  const [apiKey, setApiKey] = useState("");
  const [showApiSetup, setShowApiSetup] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [apiKeyStatus, setApiKeyStatus] = useState("");

  useEffect(() => {
    const saved = storage.get("etf-portfolio");
    if (saved) {
      try {
        const d = JSON.parse(saved);
        setEtfs(d.etfs || []);
        setSplitEq(d.splitEq ?? 50);
        if (d.lastUpdated) setLastUpdated(d.lastUpdated);
      } catch {}
    }
    const key = storage.get("finnhub-api-key");
    if (key) { setApiKey(key); setApiKeyInput(key); }
    setLoaded(true);
  }, []);

  const save = useCallback((newEtfs, newSplit, lu) => {
    storage.set("etf-portfolio", JSON.stringify({ etfs: newEtfs, splitEq: newSplit, lastUpdated: lu }));
    setSaveStatus("Saved"); setTimeout(() => setSaveStatus(""), 2000);
  }, []);

  const testAndSaveKey = async () => {
    if (!apiKeyInput.trim()) return;
    setApiKeyStatus("testing");
    try {
      const q = await finnhubQuote("AAPL", apiKeyInput.trim());
      if (q.current > 0) {
        setApiKeyStatus("valid");
        const key = apiKeyInput.trim();
        setApiKey(key);
        storage.set("finnhub-api-key", key);
        setTimeout(() => { setShowApiSetup(false); setApiKeyStatus(""); }, 1000);
      } else { setApiKeyStatus("invalid"); }
    } catch { setApiKeyStatus("invalid"); }
  };

  const updateEtfs = fn => setEtfs(prev => { const next = fn(prev); save(next, splitEq, lastUpdated); return next; });
  const updateSplit = v => { setSplitEq(v); save(etfs, v, lastUpdated); };
  const addEtf = () => updateEtfs(p => [...p, { id: uid(), name: "", ticker: "", assetClass: "Equities", shares: "", price: "", avgCost: "" }]);
  const removeEtf = id => updateEtfs(p => p.filter(e => e.id !== id));
  const updateField = (id, field, val) => updateEtfs(p => p.map(e => e.id === id ? { ...e, [field]: val } : e));

  const fetchSinglePrice = async (id, ticker) => {
    if (!ticker) return;
    if (!apiKey) {
      // No API key — still fill in the name from built-in map
      const name = ETF_NAMES[ticker.toUpperCase()];
      if (name) {
        setEtfs(prev => {
          const next = prev.map(e => e.id === id && !e.name ? { ...e, name } : e);
          save(next, splitEq, lastUpdated); return next;
        });
      }
      return;
    }
    setFetchingIds(prev => new Set([...prev, id]));
    const result = await fetchPrice(ticker, apiKey);
    if (result.price) {
      setEtfs(prev => {
        const next = prev.map(e => e.id === id ? {
          ...e,
          price: result.price.toString(),
          name: result.name || ETF_NAMES[ticker.toUpperCase()] || e.name
        } : e);
        save(next, splitEq, lastUpdated); return next;
      });
    } else {
      // Price failed but still fill name
      const name = ETF_NAMES[ticker.toUpperCase()];
      if (name) {
        setEtfs(prev => {
          const next = prev.map(e => e.id === id && !e.name ? { ...e, name } : e);
          save(next, splitEq, lastUpdated); return next;
        });
      }
    }
    setFetchingIds(prev => { const s = new Set(prev); s.delete(id); return s; });
  };

  const fetchAllPrices = async () => {
    const targets = etfs.filter(e => e.ticker);
    if (!targets.length || !apiKey) return;
    setFetchingAll(true); setFetchErrors([]);
    setFetchProgress({ current: 0, total: targets.length, ticker: "", done: [] });
    const results = [], errors = [], done = [];

    for (let i = 0; i < targets.length; i++) {
      const e = targets[i];
      setFetchProgress({ current: i + 1, total: targets.length, ticker: e.ticker, done: [...done] });
      const result = await fetchPrice(e.ticker, apiKey);
      results.push({ id: e.id, result });
      done.push({ ticker: e.ticker, success: !!result.price });
      if (!result.price) errors.push(e.ticker);
      setFetchProgress({ current: i + 1, total: targets.length, ticker: e.ticker, done: [...done] });
      if (i < targets.length - 1) await new Promise(r => setTimeout(r, 500));
    }

    const now = new Date().toLocaleTimeString();
    setLastUpdated(now); setFetchErrors(errors);
    setEtfs(prev => {
      const next = prev.map(e => {
        const f = results.find(r => r.id === e.id);
        return f?.result?.price ? { ...e, price: f.result.price.toString(), name: f.result.name || ETF_NAMES[e.ticker?.toUpperCase()] || e.name } : { ...e, name: e.name || ETF_NAMES[e.ticker?.toUpperCase()] || "" };
      });
      save(next, splitEq, now); return next;
    });
    setFetchingAll(false);
    setFetchProgress({ current: 0, total: 0, ticker: "", done: [] });
  };

  const calcRows = () => {
    const eqEtfs = etfs.filter(e => e.assetClass === "Equities");
    const fiEtfs = etfs.filter(e => e.assetClass === "Fixed Income");
    const eqPerEtf = eqEtfs.length ? splitEq / eqEtfs.length : 0;
    const fiPerEtf = fiEtfs.length ? (100 - splitEq) / fiEtfs.length : 0;
    return etfs.map(e => {
      const shares = parseFloat(e.shares) || 0, price = parseFloat(e.price) || 0, avgCost = parseFloat(e.avgCost) || 0;
      const val = shares * price, costBasis = shares * avgCost;
      const gainLoss = avgCost ? val - costBasis : null;
      const gainLossPct = costBasis ? (gainLoss / costBasis) * 100 : null;
      return { ...e, val, costBasis, gainLoss, gainLossPct, target: e.assetClass === "Equities" ? eqPerEtf : fiPerEtf, shares, price, avgCost };
    });
  };

  const exportCSV = () => {
    const r = calcRows(), tot = r.reduce((s, x) => s + x.val, 0);
    const headers = ["Ticker","Name","Asset Class","Shares","Avg Cost/Share","Market Price","Market Value","Cost Basis","Gain/Loss $","Gain/Loss %","Target %","Actual %"];
    const csvRows = r.map(x => [x.ticker, x.name, x.assetClass, x.shares, x.avgCost || "", x.price || "", x.val.toFixed(2), x.costBasis ? x.costBasis.toFixed(2) : "", x.gainLoss != null ? x.gainLoss.toFixed(2) : "", x.gainLossPct != null ? x.gainLossPct.toFixed(2) + "%" : "", x.target.toFixed(2) + "%", (tot ? (x.val / tot * 100) : 0).toFixed(2) + "%"]);
    setCsvText([headers, ...csvRows].map(row => row.map(v => `"${v}"`).join(",")).join("\n"));
    setShowExport(true); setCopied(false);
  };
  const copyCSV = () => navigator.clipboard.writeText(csvText).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });

  // ── Portfolio Backup & Restore ──
  const exportPortfolio = () => {
    const data = { etfs, splitEq, lastUpdated, exportDate: new Date().toISOString(), version: 1 };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `etf-portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importPortfolio = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (data.etfs && Array.isArray(data.etfs)) {
          setEtfs(data.etfs);
          if (data.splitEq) setSplitEq(data.splitEq);
          if (data.lastUpdated) setLastUpdated(data.lastUpdated);
          save(data.etfs, data.splitEq || splitEq, data.lastUpdated || lastUpdated);
          setImportStatus("success");
        } else {
          setImportStatus("error");
        }
      } catch {
        setImportStatus("error");
      }
      setTimeout(() => setImportStatus(""), 3000);
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const [importStatus, setImportStatus] = useState("");

  if (!loaded) return <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", color: "#64748b" }}>Loading...</div>;

  const rows = calcRows();
  const total = rows.reduce((s, r) => s + r.val, 0);
  const totalCost = rows.reduce((s, r) => s + r.costBasis, 0);
  const totalGain = total - totalCost;
  const totalGainPct = totalCost ? (totalGain / totalCost) * 100 : 0;
  const rowsWithPct = rows.map(r => ({ ...r, actualPct: total ? (r.val / total) * 100 : 0 }));
  const addCashVal = parseFloat(cash) || 0;
  const grandTotal = total + addCashVal;
  const rebalRows = rowsWithPct.map(r => { const targetVal = (r.target / 100) * grandTotal; const diff = targetVal - r.val; return { ...r, targetVal, diff }; });
  const eqActual = rowsWithPct.filter(r => r.assetClass === "Equities").reduce((s, r) => s + r.actualPct, 0);
  const fiActual = rowsWithPct.filter(r => r.assetClass === "Fixed Income").reduce((s, r) => s + r.actualPct, 0);
  const hasData = rows.some(r => r.val > 0);
  const hasTickers = etfs.some(e => e.ticker);
  const buyOnlyRows = rebalRows.map(r => ({ ...r, buyAmt: Math.max(0, r.diff) }));
  const buyOnlyTotal = buyOnlyRows.reduce((s, r) => s + r.buyAmt, 0);
  const stillNeeded = Math.max(0, buyOnlyTotal - addCashVal);
  const allocatedRows = buyOnlyRows.map(r => ({ ...r, cashAlloc: buyOnlyTotal > 0 ? (r.buyAmt / buyOnlyTotal) * Math.min(addCashVal, buyOnlyTotal) : 0 }));
  const maskedKey = apiKey ? apiKey.slice(0, 4) + "••••" + apiKey.slice(-4) : "";

  return (
    <div style={{ fontFamily: "Inter, -apple-system, sans-serif", background: "#0f172a", minHeight: "100vh", color: "#e2e8f0" }}>

      {/* API Key Modal */}
      {showApiSetup && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div style={{ background: "#1e293b", borderRadius: 16, padding: 24, width: "100%", maxWidth: 480, border: "1px solid #334155" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 16, color: "#f8fafc" }}>Finnhub API Key</h3>
              <button onClick={() => { setShowApiSetup(false); setApiKeyStatus(""); }} style={{ background: "none", border: "none", color: "#64748b", fontSize: 20, cursor: "pointer" }}>✕</button>
            </div>
            <p style={{ margin: "0 0 6px", fontSize: 13, color: "#94a3b8", lineHeight: 1.6 }}>
              Get a free API key at <a href="https://finnhub.io/register" target="_blank" rel="noopener noreferrer" style={{ color: "#818cf8" }}>finnhub.io</a> — 60 calls/min, real-time US stock & ETF prices.
            </p>
            <p style={{ margin: "0 0 16px", fontSize: 11, color: "#475569" }}>Your key is stored in your browser only.</p>
            <input type="text" value={apiKeyInput} onChange={e => { setApiKeyInput(e.target.value); setApiKeyStatus(""); }} placeholder="Paste your Finnhub API key" style={{ ...inputStyle, width: "100%", fontSize: 14, padding: "10px 14px", marginBottom: 12, boxSizing: "border-box" }} />
            <div style={{ display: "flex", gap: 10 }}>
              <button onClick={testAndSaveKey} disabled={!apiKeyInput.trim() || apiKeyStatus === "testing"} style={{
                flex: 1, padding: "10px 0", borderRadius: 8, border: "none", fontSize: 14, fontWeight: 600, cursor: "pointer",
                background: apiKeyStatus === "valid" ? "#22c55e" : apiKeyStatus === "invalid" ? "#ef4444" : "#6366f1",
                color: "#fff", opacity: !apiKeyInput.trim() || apiKeyStatus === "testing" ? 0.5 : 1
              }}>
                {apiKeyStatus === "testing" ? "Testing..." : apiKeyStatus === "valid" ? "Connected!" : apiKeyStatus === "invalid" ? "Failed — check key" : "Save & Test"}
              </button>
              <button onClick={() => { setShowApiSetup(false); setApiKeyStatus(""); }} style={{ padding: "10px 20px", borderRadius: 8, border: "1px solid #334155", background: "none", color: "#64748b", fontSize: 14, cursor: "pointer" }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Export Modal */}
      {showExport && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div style={{ background: "#1e293b", borderRadius: 16, padding: 24, width: "100%", maxWidth: 640, border: "1px solid #334155" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 16, color: "#f8fafc" }}>Export Portfolio CSV</h3>
              <button onClick={() => setShowExport(false)} style={{ background: "none", border: "none", color: "#64748b", fontSize: 20, cursor: "pointer" }}>✕</button>
            </div>
            <textarea readOnly value={csvText} style={{ width: "100%", height: 200, background: "#0f172a", border: "1px solid #334155", borderRadius: 8, color: "#94a3b8", fontSize: 12, padding: 12, fontFamily: "monospace", resize: "vertical", boxSizing: "border-box" }} />
            <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
              <button onClick={copyCSV} style={{ flex: 1, padding: "10px 0", borderRadius: 8, border: "none", background: copied ? "#22c55e" : "#6366f1", color: "#fff", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>{copied ? "Copied!" : "Copy to Clipboard"}</button>
              <button onClick={() => setShowExport(false)} style={{ padding: "10px 20px", borderRadius: 8, border: "1px solid #334155", background: "none", color: "#64748b", fontSize: 14, cursor: "pointer" }}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div style={{ background: "#1e293b", borderBottom: "1px solid #334155", padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "#f8fafc" }}>ETF Portfolio Rebalancer</h1>
          <p style={{ margin: 0, fontSize: 12, color: "#64748b" }}>{splitEq}% Equities · {100 - splitEq}% Fixed Income</p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          {saveStatus && <span style={{ fontSize: 12, color: "#22c55e" }}>{saveStatus}</span>}
          {lastUpdated && <span style={{ fontSize: 11, color: "#475569" }}>Finnhub · {lastUpdated}</span>}
          <button onClick={() => setShowApiSetup(true)} style={{ padding: "5px 12px", borderRadius: 20, border: "1px solid #334155", fontSize: 11, cursor: "pointer", background: apiKey ? "#0f2a1e" : "#2d1515", color: apiKey ? "#4ade80" : "#fca5a5" }}>
            {apiKey ? `API: ${maskedKey}` : "Set API Key"}
          </button>
          {hasTickers && <button onClick={exportCSV} style={{ padding: "7px 16px", borderRadius: 8, border: "none", background: "#334155", color: "#cbd5e1", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Export CSV</button>}
          {hasTickers && (
            <button onClick={fetchAllPrices} disabled={fetchingAll || !apiKey} title={!apiKey ? "Set your Finnhub API key first" : ""} style={{ padding: "7px 16px", borderRadius: 8, border: "none", background: fetchingAll ? "#334155" : !apiKey ? "#1e293b" : "#0ea5e9", color: !apiKey ? "#475569" : "#fff", fontSize: 13, fontWeight: 600, cursor: fetchingAll || !apiKey ? "not-allowed" : "pointer" }}>
              {fetchingAll ? "Fetching..." : "Refresh Prices"}
            </button>
          )}
          <span style={{ fontSize: 13, background: "#0f172a", padding: "6px 14px", borderRadius: 20, color: "#94a3b8" }}>Portfolio: <strong style={{ color: "#f8fafc" }}>{fmtUSD(total)}</strong></span>
        </div>
      </div>

      {/* No API key banner */}
      {!apiKey && loaded && (
        <div style={{ background: "#1c1533", borderBottom: "1px solid #4338ca", padding: "10px 24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 12, color: "#c4b5fd" }}>Connect your free <strong>Finnhub</strong> API key for real-time prices.</span>
          <button onClick={() => setShowApiSetup(true)} style={{ padding: "5px 14px", borderRadius: 6, border: "none", background: "#6366f1", color: "#fff", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>Set Up API Key</button>
        </div>
      )}

      {/* Progress bar */}
      {fetchingAll && fetchProgress.total > 0 && (
        <div style={{ background: "#1e293b", borderBottom: "1px solid #334155", padding: "10px 24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <span style={{ fontSize: 12, color: "#94a3b8" }}>Fetching <strong style={{ color: "#f8fafc" }}>{fetchProgress.ticker}</strong> <span style={{ color: "#475569" }}>— {fetchProgress.current} of {fetchProgress.total}</span></span>
            <span style={{ fontSize: 12, color: "#6366f1", fontWeight: 600 }}>{Math.round((fetchProgress.current / fetchProgress.total) * 100)}%</span>
          </div>
          <div style={{ height: 6, background: "#334155", borderRadius: 4, overflow: "hidden" }}>
            <div style={{ height: "100%", borderRadius: 4, width: `${(fetchProgress.current / fetchProgress.total) * 100}%`, background: "linear-gradient(90deg, #6366f1, #818cf8)", transition: "width 0.4s ease" }} />
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
            {etfs.filter(e => e.ticker).map(e => {
              const info = fetchProgress.done.find(d => d.ticker === e.ticker);
              const isDone = !!info, isActive = fetchProgress.ticker === e.ticker && !isDone, ok = info?.success;
              return (<span key={e.id} style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, fontWeight: 600, background: isDone ? (ok ? "#1a3a2a" : "#2d1515") : isActive ? "#312e81" : "#0f172a", color: isDone ? (ok ? "#4ade80" : "#f87171") : isActive ? "#818cf8" : "#475569", border: `1px solid ${isDone ? (ok ? "#166534" : "#7f1d1d") : isActive ? "#4338ca" : "#1e293b"}`, transition: "all 0.3s" }}>{isDone ? (ok ? "✓ " : "✗ ") : isActive ? "⏳ " : ""}{e.ticker}</span>);
            })}
          </div>
        </div>
      )}

      {/* Errors */}
      {fetchErrors.length > 0 && !fetchingAll && (
        <div style={{ background: "#2d1515", borderBottom: "1px solid #7f1d1d", padding: "10px 24px", fontSize: 12, color: "#fca5a5", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>Could not fetch: <strong>{fetchErrors.join(", ")}</strong></span>
          <button onClick={() => setFetchErrors([])} style={{ background: "none", border: "none", color: "#7f1d1d", cursor: "pointer", fontSize: 14 }}>✕</button>
        </div>
      )}

      {/* Tabs */}
      <div style={{ background: "#1e293b", padding: "0 24px", display: "flex", gap: 4, borderBottom: "1px solid #334155" }}>
        {["portfolio","rebalance","performance","tools"].map(t => (
          <button key={t} onClick={() => setTab(t)} style={{ padding: "12px 20px", border: "none", cursor: "pointer", fontSize: 13, fontWeight: 600, background: "transparent", color: tab === t ? "#6366f1" : "#64748b", borderBottom: tab === t ? "2px solid #6366f1" : "2px solid transparent" }}>
            {t === "portfolio" ? "Setup" : t === "rebalance" ? "Rebalance" : t === "performance" ? "Performance" : "Tools"}
          </button>
        ))}
      </div>

      <div style={{ padding: "24px", maxWidth: 1100, margin: "0 auto" }}>

        {tab === "portfolio" && (<>
          <div style={{ background: "#1e293b", borderRadius: 12, padding: 20, marginBottom: 20, border: "1px solid #334155" }}>
            <h3 style={{ margin: "0 0 16px", fontSize: 14, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1 }}>Target Allocation Split</h3>
            <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <input type="range" min={10} max={90} step={5} value={splitEq} onChange={e => updateSplit(Number(e.target.value))} style={{ width: "100%", accentColor: "#6366f1" }} />
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#64748b", marginTop: 4 }}><span>Fixed Income</span><span>Equities</span></div>
              </div>
              <div style={{ display: "flex", gap: 16 }}>
                <Pill label="Equities" pct={splitEq} color="#818cf8" />
                <Pill label="Fixed Income" pct={100 - splitEq} color="#4ade80" />
              </div>
            </div>
            <div style={{ marginTop: 12, height: 10, borderRadius: 8, background: "#334155", overflow: "hidden" }}>
              <div style={{ height: "100%", width: splitEq + "%", background: "linear-gradient(90deg,#6366f1,#818cf8)", borderRadius: 8, transition: "width 0.3s" }} />
            </div>
          </div>

          <div style={{ background: "#1e293b", borderRadius: 12, border: "1px solid #334155", overflow: "hidden", marginBottom: 16 }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid #334155", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0, fontSize: 14, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1 }}>Your ETFs</h3>
              <button onClick={addEtf} disabled={etfs.length >= 10} style={{ padding: "6px 16px", borderRadius: 8, border: "none", background: "#6366f1", color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer", opacity: etfs.length >= 10 ? 0.4 : 1 }}>+ Add ETF</button>
            </div>
            {etfs.length === 0 ? (
              <div style={{ padding: 40, textAlign: "center", color: "#475569", fontSize: 13 }}>Click <strong style={{ color: "#818cf8" }}>+ Add ETF</strong> to get started.</div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead><tr style={{ background: "#0f172a", color: "#475569", fontSize: 11, textTransform: "uppercase" }}>
                    {["Ticker","Name","Class","Shares","Avg Cost","Price","Value","Target",""].map(h => (<th key={h} style={{ padding: "10px 14px", textAlign: "left", whiteSpace: "nowrap" }}>{h}</th>))}
                  </tr></thead>
                  <tbody>{rowsWithPct.map((e, i) => (
                    <tr key={e.id} style={{ borderTop: "1px solid #0f172a", background: i % 2 ? "#172033" : "transparent" }}>
                      <td style={{ padding: "10px 14px" }}>
                        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                          <input value={e.ticker} onChange={ev => updateField(e.id, "ticker", ev.target.value.toUpperCase())} onBlur={ev => { if (ev.target.value) fetchSinglePrice(e.id, ev.target.value); }} placeholder="VTI" style={{ ...inputStyle, width: 58 }} maxLength={6} />
                          {fetchingIds.has(e.id) && <span style={{ color: "#818cf8", fontSize: 11 }}>...</span>}
                        </div>
                      </td>
                      <td style={{ padding: "10px 14px" }}><input value={e.name} onChange={ev => updateField(e.id, "name", ev.target.value)} placeholder="Auto-filled" style={{ ...inputStyle, width: 160 }} /></td>
                      <td style={{ padding: "10px 14px" }}><select value={e.assetClass} onChange={ev => updateField(e.id, "assetClass", ev.target.value)} style={{ ...inputStyle, width: 120 }}><option>Equities</option><option>Fixed Income</option></select></td>
                      <td style={{ padding: "10px 14px" }}><input type="number" value={e.shares} onChange={ev => updateField(e.id, "shares", ev.target.value)} placeholder="0" style={{ ...inputStyle, width: 75 }} min={0} /></td>
                      <td style={{ padding: "10px 14px" }}><input type="number" value={e.avgCost} onChange={ev => updateField(e.id, "avgCost", ev.target.value)} placeholder="0.00" style={{ ...inputStyle, width: 85 }} min={0} step="0.01" /></td>
                      <td style={{ padding: "10px 14px" }}><input type="number" value={e.price} onChange={ev => updateField(e.id, "price", ev.target.value)} placeholder="0.00" style={{ ...inputStyle, width: 85 }} min={0} step="0.01" /></td>
                      <td style={{ padding: "10px 14px", fontWeight: 600, color: "#f8fafc" }}>{fmtUSD(e.val)}</td>
                      <td style={{ padding: "10px 14px" }}><span style={{ color: e.assetClass === "Equities" ? "#818cf8" : "#4ade80", fontWeight: 600 }}>{fmtPct(e.target)}</span></td>
                      <td style={{ padding: "10px 14px" }}><button onClick={() => removeEtf(e.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "#ef4444", fontSize: 16 }}>✕</button></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>
          {hasData && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
              <SummaryCard label="Total Portfolio" value={fmtUSD(total)} color="#f8fafc" />
              <SummaryCard label="Equities Actual" value={fmtPct(eqActual)} target={fmtPct(splitEq)} color="#818cf8" drift={eqActual - splitEq} />
              <SummaryCard label="Fixed Income Actual" value={fmtPct(fiActual)} target={fmtPct(100 - splitEq)} color="#4ade80" drift={fiActual - (100 - splitEq)} />
            </div>
          )}

          {/* Backup & Restore */}
          <div style={{ background: "#1e293b", borderRadius: 12, padding: 20, marginTop: 20, border: "1px solid #334155" }}>
            <h3 style={{ margin: "0 0 8px", fontSize: 14, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1 }}>Backup & Restore</h3>
            <p style={{ margin: "0 0 16px", fontSize: 12, color: "#475569", lineHeight: 1.5 }}>Download your portfolio as a file to back it up or transfer to another device. Your data auto-saves in this browser, but won't sync across devices automatically.</p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <button onClick={exportPortfolio} disabled={etfs.length === 0} style={{ padding: "8px 18px", borderRadius: 8, border: "none", background: etfs.length === 0 ? "#1e293b" : "#6366f1", color: etfs.length === 0 ? "#475569" : "#fff", fontSize: 13, fontWeight: 600, cursor: etfs.length === 0 ? "not-allowed" : "pointer" }}>
                Download Backup
              </button>
              <label style={{ padding: "8px 18px", borderRadius: 8, border: "1px solid #334155", background: "none", color: "#cbd5e1", fontSize: 13, fontWeight: 600, cursor: "pointer", display: "inline-block" }}>
                Restore from File
                <input type="file" accept=".json" onChange={importPortfolio} style={{ display: "none" }} />
              </label>
              {importStatus === "success" && <span style={{ fontSize: 12, color: "#22c55e" }}>Portfolio restored!</span>}
              {importStatus === "error" && <span style={{ fontSize: 12, color: "#ef4444" }}>Invalid file — use a backup JSON file</span>}
            </div>
          </div>
        </>)}

        {tab === "rebalance" && (!hasData ? <EmptyState /> : (<>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>
            {[{ label: "Equities", color: "#6366f1", actual: eqActual, target: splitEq }, { label: "Fixed Income", color: "#22c55e", actual: fiActual, target: 100 - splitEq }].map(c => (
              <div key={c.label} style={{ background: "#1e293b", borderRadius: 12, padding: 20, border: "1px solid #334155" }}>
                <div style={{ fontSize: 12, color: "#64748b", textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 }}>{c.label}</div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}><span style={{ fontSize: 22, fontWeight: 700, color: c.color }}>{fmtPct(c.actual)}</span><span style={{ fontSize: 13, color: "#64748b", alignSelf: "flex-end" }}>target {fmtPct(c.target)}</span></div>
                <div style={{ height: 6, borderRadius: 4, background: "#334155" }}><div style={{ height: "100%", width: Math.min(c.actual, 100) + "%", background: c.color, borderRadius: 4 }} /></div>
                <div style={{ fontSize: 12, marginTop: 6, color: Math.abs(c.actual - c.target) < 1 ? "#22c55e" : "#f59e0b" }}>Drift: {c.actual - c.target > 0 ? "+" : ""}{fmtPct(c.actual - c.target)}</div>
              </div>
            ))}
          </div>
          <div style={{ background: "#1e293b", borderRadius: 12, padding: 20, marginBottom: 20, border: "1px solid #334155" }}>
            <h3 style={{ margin: "0 0 12px", fontSize: 14, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1 }}>New Cash to Invest</h3>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <span style={{ color: "#64748b", fontSize: 16 }}>$</span>
              <input type="number" value={cash} onChange={e => setCash(e.target.value)} placeholder="0.00" min={0} step="100" style={{ ...inputStyle, width: 180, fontSize: 16 }} />
              {addCashVal > 0 && <span style={{ fontSize: 13, color: "#22c55e" }}>New total: {fmtUSD(grandTotal)}</span>}
            </div>
          </div>
          {buyOnlyTotal > 1 ? (
            <div style={{ background: "#0f2a1e", borderRadius: 12, padding: 20, marginBottom: 20, border: "1px solid #22c55e" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
                <div><h3 style={{ margin: "0 0 4px", fontSize: 14, color: "#22c55e", textTransform: "uppercase", letterSpacing: 1 }}>Buy-Only Rebalance Plan</h3><p style={{ margin: 0, fontSize: 12, color: "#4ade80" }}>Top up underweight ETFs — no selling.</p></div>
                <div style={{ display: "flex", gap: 16 }}>
                  <div style={{ textAlign: "right" }}><div style={{ fontSize: 11, color: "#4ade80", marginBottom: 2 }}>Total needed</div><div style={{ fontSize: 24, fontWeight: 700, color: "#f8fafc" }}>{fmtUSD(buyOnlyTotal)}</div></div>
                  {addCashVal > 0 && <div style={{ textAlign: "right" }}><div style={{ fontSize: 11, color: "#4ade80", marginBottom: 2 }}>Still needed</div><div style={{ fontSize: 24, fontWeight: 700, color: stillNeeded > 0 ? "#f59e0b" : "#22c55e" }}>{stillNeeded > 0 ? fmtUSD(stillNeeded) : "Covered!"}</div></div>}
                </div>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {allocatedRows.filter(r => r.buyAmt > 1).map(r => (
                  <div key={r.id} style={{ background: "#0f172a", borderRadius: 10, padding: "12px 16px", minWidth: 160, flex: "1 1 160px" }}>
                    <div style={{ fontWeight: 700, color: "#f8fafc", fontSize: 14 }}>{r.ticker}</div>
                    <div style={{ fontSize: 11, color: "#64748b", marginBottom: 8 }}>{r.name}</div>
                    <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 2 }}>Total needed</div>
                    <div style={{ color: "#4ade80", fontWeight: 700, fontSize: 15 }}>{fmtUSD(r.buyAmt)}</div>
                    {r.price > 0 && <div style={{ fontSize: 11, color: "#475569" }}>≈ {fmt(r.buyAmt / r.price, 4)} shares</div>}
                    {addCashVal > 0 && r.cashAlloc > 0 && (<><div style={{ borderTop: "1px solid #1e293b", margin: "8px 0" }} /><div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 2 }}>Buy with cash</div><div style={{ color: "#fbbf24", fontWeight: 700, fontSize: 14 }}>{fmtUSD(r.cashAlloc)}</div>{r.price > 0 && <div style={{ fontSize: 11, color: "#475569" }}>≈ {fmt(r.cashAlloc / r.price, 4)} shares</div>}</>)}
                  </div>
                ))}
              </div>
            </div>
          ) : <div style={{ background: "#1e293b", borderRadius: 12, padding: 16, marginBottom: 20, border: "1px solid #334155", color: "#22c55e", fontSize: 13 }}>Portfolio is balanced.</div>}
          <div style={{ background: "#1e293b", borderRadius: 12, border: "1px solid #334155", overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid #334155" }}><h3 style={{ margin: 0, fontSize: 14, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1 }}>All Positions</h3></div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead><tr style={{ background: "#0f172a", color: "#475569", fontSize: 11, textTransform: "uppercase" }}>{["ETF","Class","Value","Actual %","Target %","Status"].map(h => <th key={h} style={{ padding: "10px 14px", textAlign: "left" }}>{h}</th>)}</tr></thead>
                <tbody>{rebalRows.map((r, i) => { const over = r.diff < -1, under = r.diff > 1; return (
                  <tr key={r.id} style={{ borderTop: "1px solid #0f172a", background: i % 2 ? "#172033" : "transparent" }}>
                    <td style={{ padding: "12px 14px" }}><div style={{ fontWeight: 700, color: "#f8fafc" }}>{r.ticker || "—"}</div><div style={{ fontSize: 11, color: "#64748b" }}>{r.name}</div></td>
                    <td style={{ padding: "12px 14px" }}><span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, background: r.assetClass === "Equities" ? "#312e81" : "#14532d", color: r.assetClass === "Equities" ? "#818cf8" : "#4ade80" }}>{r.assetClass === "Equities" ? "EQ" : "FI"}</span></td>
                    <td style={{ padding: "12px 14px", color: "#cbd5e1" }}>{fmtUSD(r.val)}</td>
                    <td style={{ padding: "12px 14px", color: "#cbd5e1" }}>{fmtPct(r.actualPct)}</td>
                    <td style={{ padding: "12px 14px", color: r.assetClass === "Equities" ? "#818cf8" : "#4ade80", fontWeight: 600 }}>{fmtPct(r.target)}</td>
                    <td style={{ padding: "12px 14px" }}>{!over && !under ? <span style={{ color: "#22c55e" }}>On target</span> : over ? <span style={{ color: "#f87171" }}>Over {fmtPct(Math.abs(r.actualPct - r.target))}</span> : <span style={{ color: "#fbbf24" }}>Under {fmtPct(Math.abs(r.actualPct - r.target))} · {fmtUSD(r.diff)}</span>}</td>
                  </tr>); })}</tbody>
              </table>
            </div>
          </div>
        </>))}

        {tab === "performance" && (!hasData ? <EmptyState /> : (<>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 20 }}>
            <PerfCard label="Total Invested" value={fmtUSD(totalCost)} sub="Cost basis" color="#94a3b8" />
            <PerfCard label="Current Value" value={fmtUSD(total)} sub="Market value" color="#f8fafc" />
            <PerfCard label="Total Gain / Loss" value={(totalGain >= 0 ? "+" : "") + fmtUSD(totalGain)} sub={(totalGainPct >= 0 ? "+" : "") + fmtPct(totalGainPct)} color={totalGain >= 0 ? "#4ade80" : "#f87171"} />
          </div>
          <div style={{ background: "#1e293b", borderRadius: 12, border: "1px solid #334155", overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid #334155" }}><h3 style={{ margin: 0, fontSize: 14, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1 }}>ETF Breakdown</h3></div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead><tr style={{ background: "#0f172a", color: "#475569", fontSize: 11, textTransform: "uppercase" }}>{["ETF","Class","Shares","Avg Cost","Price","Cost Basis","Value","G/L $","G/L %"].map(h => <th key={h} style={{ padding: "10px 14px", textAlign: "left" }}>{h}</th>)}</tr></thead>
                <tbody>{rowsWithPct.map((r, i) => { const hp = r.avgCost > 0, g = r.gainLoss >= 0; return (
                  <tr key={r.id} style={{ borderTop: "1px solid #0f172a", background: i % 2 ? "#172033" : "transparent" }}>
                    <td style={{ padding: "12px 14px" }}><div style={{ fontWeight: 700, color: "#f8fafc" }}>{r.ticker || "—"}</div><div style={{ fontSize: 11, color: "#64748b" }}>{r.name}</div></td>
                    <td style={{ padding: "12px 14px" }}><span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, background: r.assetClass === "Equities" ? "#312e81" : "#14532d", color: r.assetClass === "Equities" ? "#818cf8" : "#4ade80" }}>{r.assetClass === "Equities" ? "EQ" : "FI"}</span></td>
                    <td style={{ padding: "12px 14px", color: "#cbd5e1" }}>{r.shares || "—"}</td>
                    <td style={{ padding: "12px 14px", color: "#cbd5e1" }}>{r.avgCost ? fmtUSD(r.avgCost) : "—"}</td>
                    <td style={{ padding: "12px 14px", color: "#cbd5e1" }}>{r.price ? fmtUSD(r.price) : "—"}</td>
                    <td style={{ padding: "12px 14px", color: "#cbd5e1" }}>{hp ? fmtUSD(r.costBasis) : "—"}</td>
                    <td style={{ padding: "12px 14px", color: "#f8fafc", fontWeight: 600 }}>{fmtUSD(r.val)}</td>
                    <td style={{ padding: "12px 14px" }}>{hp ? <span style={{ fontWeight: 700, color: g ? "#4ade80" : "#f87171" }}>{g ? "+" : ""}{fmtUSD(r.gainLoss)}</span> : <span style={{ color: "#475569" }}>—</span>}</td>
                    <td style={{ padding: "12px 14px" }}>{hp ? <span style={{ fontWeight: 700, color: g ? "#4ade80" : "#f87171" }}>{g ? "+" : ""}{fmtPct(r.gainLossPct)}</span> : <span style={{ color: "#475569" }}>—</span>}</td>
                  </tr>); })}</tbody>
              </table>
            </div>
          </div>
        </>))}

        {tab === "tools" && (
          <div style={{ background: "#1e293b", borderRadius: 12, border: "1px solid #334155", overflow: "hidden" }}>
            <div style={{ padding: "20px 24px", borderBottom: "1px solid #334155" }}>
              <h3 style={{ margin: "0 0 4px", fontSize: 16, fontWeight: 700, color: "#f8fafc" }}>Tax Loss Harvesting Scanner</h3>
              <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>Identifies ETFs with unrealized losses and suggests a similar replacement to maintain exposure while harvesting the loss — avoiding the IRS wash-sale rule.</p>
            </div>
            <div style={{ padding: 24 }}>
              {!hasData ? <div style={{ color: "#475569", textAlign: "center", padding: 32 }}>Add ETFs with avg cost in Setup first.</div>
              : (() => {
                const losers = rowsWithPct.filter(r => r.avgCost > 0 && r.gainLoss < 0);
                const noData = rowsWithPct.filter(r => r.avgCost === 0);
                const totalHarvestable = losers.reduce((s, r) => s + Math.abs(r.gainLoss), 0);
                return (<>
                  {noData.length > 0 && <div style={{ background: "#1c2333", borderRadius: 8, padding: 12, marginBottom: 16, fontSize: 12, color: "#64748b", border: "1px solid #334155" }}>{noData.length} ETF{noData.length > 1 ? "s" : ""} missing avg cost ({noData.map(r => r.ticker).join(", ")}) — enter in Setup to include them.</div>}
                  {losers.length === 0 ? <div style={{ color: "#22c55e", padding: 24, textAlign: "center", fontSize: 14 }}>No unrealized losses — nothing to harvest right now.</div> : (<>
                    <div style={{ background: "#0f172a", borderRadius: 10, padding: 16, marginBottom: 20, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
                      <div>
                        <div style={{ fontSize: 11, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>Total Harvestable Losses</div>
                        <div style={{ fontSize: 28, fontWeight: 700, color: "#f87171" }}>-{fmtUSD(totalHarvestable)}</div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: 11, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>Est. Tax Savings (24% bracket)</div>
                        <div style={{ fontSize: 28, fontWeight: 700, color: "#4ade80" }}>{fmtUSD(totalHarvestable * 0.24)}</div>
                      </div>
                    </div>

                    <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 10, textTransform: "uppercase", letterSpacing: 1 }}>ETFs with Unrealized Losses</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 20 }}>
                      {losers.map(r => {
                        const suggestion = getTLHSuggestion(r.ticker);
                        return (
                          <div key={r.id} style={{ background: "#0f172a", borderRadius: 10, padding: 16, border: "1px solid #1e293b" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12, marginBottom: suggestion ? 12 : 0 }}>
                              <div>
                                <div style={{ fontWeight: 700, color: "#f8fafc", fontSize: 16 }}>{r.ticker}</div>
                                <div style={{ fontSize: 12, color: "#64748b" }}>{r.name}</div>
                              </div>
                              <div style={{ textAlign: "right" }}>
                                <div style={{ color: "#f87171", fontWeight: 700, fontSize: 16 }}>{fmtUSD(r.gainLoss)}</div>
                                <div style={{ fontSize: 12, color: "#f87171" }}>{fmtPct(r.gainLossPct)}</div>
                              </div>
                            </div>
                            {suggestion ? (
                              <div style={{ background: "#0f2a1e", border: "1px solid #166534", borderRadius: 8, padding: 14 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 8 }}>
                                  <div>
                                    <div style={{ fontSize: 11, color: "#64748b" }}>Sell</div>
                                    <div style={{ fontWeight: 700, color: "#f87171", fontSize: 15 }}>{r.ticker}</div>
                                  </div>
                                  <div style={{ fontSize: 18, color: "#475569" }}>→</div>
                                  <div>
                                    <div style={{ fontSize: 11, color: "#64748b" }}>Buy replacement</div>
                                    <div style={{ fontWeight: 700, color: "#4ade80", fontSize: 15 }}>{suggestion.replacement}</div>
                                    <div style={{ fontSize: 11, color: "#94a3b8" }}>{suggestion.replacementName}</div>
                                  </div>
                                </div>
                                <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.5 }}>{suggestion.reason}</div>
                                <div style={{ fontSize: 11, color: "#475569", marginTop: 6 }}>Wait 30+ days before buying back {r.ticker} to avoid the wash-sale rule.</div>
                              </div>
                            ) : (
                              <div style={{ fontSize: 12, color: "#64748b", fontStyle: "italic" }}>No automatic replacement found for {r.ticker}. Research a similar ETF from a different provider that tracks a comparable index.</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div style={{ fontSize: 11, color: "#475569", lineHeight: 1.6 }}><strong style={{ color: "#64748b" }}>Disclaimer:</strong> This is for informational purposes only and not tax advice. The replacement suggestions are common TLH pairs but you should verify they are appropriate for your situation. Consult a tax professional before making decisions.</div>
                  </>)}
                </>);
              })()}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyState() { return <div style={{ background: "#1e293b", borderRadius: 12, padding: 40, textAlign: "center", color: "#475569", border: "1px solid #334155" }}>Add ETFs in <strong>Setup</strong> first.</div>; }
function Pill({ label, pct, color }) { return <div style={{ textAlign: "center" }}><div style={{ fontSize: 22, fontWeight: 700, color }}>{pct}%</div><div style={{ fontSize: 11, color: "#64748b" }}>{label}</div></div>; }
function SummaryCard({ label, value, target, color, drift }) { return (<div style={{ background: "#1e293b", borderRadius: 10, padding: 16, border: "1px solid #334155" }}><div style={{ fontSize: 11, color: "#64748b", textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>{label}</div><div style={{ fontSize: 20, fontWeight: 700, color }}>{value}</div>{target && <div style={{ fontSize: 11, color: "#475569", marginTop: 2 }}>target: {target}</div>}{drift !== undefined && <div style={{ fontSize: 11, marginTop: 4, color: Math.abs(drift) < 1 ? "#22c55e" : "#f59e0b" }}>drift: {drift > 0 ? "+" : ""}{fmt(drift, 2)}%</div>}</div>); }
function PerfCard({ label, value, sub, color }) { return (<div style={{ background: "#1e293b", borderRadius: 12, padding: 20, border: "1px solid #334155" }}><div style={{ fontSize: 11, color: "#64748b", textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 }}>{label}</div><div style={{ fontSize: 24, fontWeight: 700, color }}>{value}</div><div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>{sub}</div></div>); }
