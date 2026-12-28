CREATE TABLE IF NOT EXISTS securities (code TEXT PRIMARY KEY, name TEXT NOT NULL, exchange TEXT NOT NULL, type TEXT NOT NULL, list_date TEXT, industry TEXT, price REAL, change_pct REAL, quote_time TEXT, quote_source TEXT, status TEXT NOT NULL, updated_at TEXT);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS market_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
