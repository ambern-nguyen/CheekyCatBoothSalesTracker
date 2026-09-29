import express from "express";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import { existsSync, mkdirSync } from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbDirectory = path.join(__dirname, "data");
const dbFilePath = path.join(dbDirectory, "ccb-pos.sqlite");
const port = Number(globalThis.process?.env?.PORT || 3001);

mkdirSync(dbDirectory, { recursive: true });

// One local SQLite file stores both current app settings and all saved sales history.
const db = new Database(dbFilePath);
db.pragma("journal_mode = WAL");

// App state is separate from sales history so market settings can be updated independently.
db.exec(`
  CREATE TABLE IF NOT EXISTS app_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    market_name TEXT NOT NULL,
    order_logs TEXT NOT NULL,
    color_overrides TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

// Orders and order items form the permanent sales ledger used by the sales pages and analytics.
db.exec(`
  CREATE TABLE IF NOT EXISTS orders (
    order_id TEXT PRIMARY KEY,
    market_name TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    total REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL,
    item_id TEXT NOT NULL,
    item_name TEXT NOT NULL,
    artist_id TEXT NOT NULL,
    artist_name TEXT NOT NULL,
    original_price REAL NOT NULL,
    final_price REAL NOT NULL,
    discount_applied TEXT,
    discount_group TEXT,
    FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE
  )
`);

db.exec("CREATE INDEX IF NOT EXISTS idx_orders_market_name ON orders(market_name)");
db.exec("CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id)");

// Load the single app-state row used by the POS screen.
const selectStateStatement = db.prepare(
  "SELECT market_name, order_logs, color_overrides FROM app_state WHERE id = 1"
);
const upsertStateStatement = db.prepare(`
  INSERT INTO app_state (id, market_name, order_logs, color_overrides, updated_at)
  VALUES (1, @marketName, @orderLogs, @colorOverrides, CURRENT_TIMESTAMP)
  ON CONFLICT(id) DO UPDATE SET
    market_name = excluded.market_name,
    order_logs = excluded.order_logs,
    color_overrides = excluded.color_overrides,
    updated_at = CURRENT_TIMESTAMP
`);

function parseJson(text, fallback) {
  if (!text) {
    return fallback;
  }

  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

function normalizeState(input = {}) {
  return {
    marketName:
      typeof input.marketName === "string" && input.marketName.trim()
        ? input.marketName.trim()
        : "New Market",
    colorOverrides:
      input.colorOverrides && typeof input.colorOverrides === "object" && !Array.isArray(input.colorOverrides)
        ? input.colorOverrides
        : {},
  };
}

function getCurrentState() {
  const row = selectStateStatement.get();

  if (!row) {
    return normalizeState();
  }

  return normalizeState({
    marketName: row.market_name,
    colorOverrides: parseJson(row.color_overrides, {}),
  });
}

function saveState(state) {
  const normalizedState = normalizeState(state);

  upsertStateStatement.run({
    marketName: normalizedState.marketName,
    orderLogs: "[]",
    colorOverrides: JSON.stringify(normalizedState.colorOverrides),
  });

  return normalizedState;
}

function parseOrderRows(rows) {
  const ordersById = new Map();

  for (const row of rows) {
    const existingOrder = ordersById.get(row.order_id) ?? {
      orderId: row.order_id,
      marketName: row.market_name,
      timestamp: row.timestamp,
      total: Number(row.total) || 0,
      items: [],
    };

    existingOrder.items.push({
      itemId: row.item_id,
      itemName: row.item_name,
      artistId: row.artist_id,
      artistName: row.artist_name,
      originalPrice: Number(row.original_price) || 0,
      finalPrice: Number(row.final_price) || 0,
      discountApplied: row.discount_applied || null,
      discountGroup: row.discount_group || null,
    });

    ordersById.set(row.order_id, existingOrder);
  }

  return Array.from(ordersById.values()).sort((left, right) => {
    const leftTime = new Date(left.timestamp).getTime();
    const rightTime = new Date(right.timestamp).getTime();

    if (Number.isFinite(leftTime) && Number.isFinite(rightTime) && leftTime !== rightTime) {
      return leftTime - rightTime;
    }

    return left.orderId.localeCompare(right.orderId);
  });
}

function getOrders() {
  // Join order headers and line items so the UI receives nested order objects.
  const rows = db.prepare(`
    SELECT
      o.order_id,
      o.market_name,
      o.timestamp,
      o.total,
      i.item_id,
      i.item_name,
      i.artist_id,
      i.artist_name,
      i.original_price,
      i.final_price,
      i.discount_applied,
      i.discount_group
    FROM orders o
    JOIN order_items i ON i.order_id = o.order_id
    ORDER BY o.created_at ASC, i.id ASC
  `).all();

  return parseOrderRows(rows);
}

function getMarketItems(marketName) {
  return db.prepare(`
    SELECT
      o.order_id,
      o.timestamp,
      i.item_id,
      i.item_name,
      i.artist_id,
      i.artist_name,
      i.final_price
    FROM orders o
    JOIN order_items i ON i.order_id = o.order_id
    WHERE o.market_name = ?
    ORDER BY o.created_at ASC, i.id ASC
  `).all(marketName).map((row) => ({
    orderId: row.order_id,
    timestamp: row.timestamp,
    itemId: row.item_id,
    itemName: row.item_name,
    artistId: row.artist_id,
    artistName: row.artist_name,
    finalPrice: Number(row.final_price) || 0,
  }));
}

function replaceOrders(orderLogs) {
  if (!Array.isArray(orderLogs)) {
    throw new Error("Order data must be an array.");
  }

  // Keep the order header and line-item tables in sync without dropping older markets.
  const insertItemStatement = db.prepare(`
    INSERT INTO order_items (
      order_id,
      item_id,
      item_name,
      artist_id,
      artist_name,
      original_price,
      final_price,
      discount_applied,
      discount_group
    ) VALUES (
      @orderId,
      @itemId,
      @itemName,
      @artistId,
      @artistName,
      @originalPrice,
      @finalPrice,
      @discountApplied,
      @discountGroup
    )
  `);

  const transaction = db.transaction((nextOrderLogs) => {
    const deleteItemsForOrderStatement = db.prepare("DELETE FROM order_items WHERE order_id = ?");
    const upsertOrderStatement = db.prepare(`
      INSERT INTO orders (order_id, market_name, timestamp, total)
      VALUES (@orderId, @marketName, @timestamp, @total)
      ON CONFLICT(order_id) DO UPDATE SET
        market_name = excluded.market_name,
        timestamp = excluded.timestamp,
        total = excluded.total
    `);

    for (const order of nextOrderLogs) {
      const normalizedOrder = {
        orderId: String(order.orderId ?? "").trim() || crypto.randomUUID(),
        marketName:
          typeof order.marketName === "string" && order.marketName.trim()
            ? order.marketName.trim()
            : "New Market",
        timestamp:
          typeof order.timestamp === "string" && order.timestamp.trim()
            ? order.timestamp.trim()
            : new Date().toLocaleString(),
        total: Number(order.total) || 0,
      };

      upsertOrderStatement.run(normalizedOrder);
      deleteItemsForOrderStatement.run(normalizedOrder.orderId);

      for (const item of Array.isArray(order.items) ? order.items : []) {
        insertItemStatement.run({
          orderId: normalizedOrder.orderId,
          itemId: String(item.itemId ?? ""),
          itemName: String(item.itemName ?? ""),
          artistId: String(item.artistId ?? ""),
          artistName: String(item.artistName ?? ""),
          originalPrice: Number(item.originalPrice) || 0,
          finalPrice: Number(item.finalPrice) || 0,
          discountApplied: item.discountApplied || null,
          discountGroup: item.discountGroup || null,
        });
      }
    }
  });

  transaction(orderLogs);
  return getOrders();
}

function clearOrders() {
  db.exec("DELETE FROM order_items");
  db.exec("DELETE FROM orders");
}

function buildAnalyticsSummary(orderLogs) {
  // The analytics response is derived entirely from stored orders, not cached summaries.
  const eventMap = new Map();
  const artistMap = new Map();
  const itemMap = new Map();
  let grossRevenue = 0;
  let originalRevenue = 0;
  let discountTotal = 0;

  for (const order of orderLogs) {
    const sales = Array.isArray(order.items) ? order.items : [];
    const salesRevenue = sales.reduce((sum, sale) => sum + Number(sale.finalPrice || 0), 0);
    const salesOriginal = sales.reduce((sum, sale) => sum + Number(sale.originalPrice || 0), 0);
    const salesDiscount = sales.reduce(
      (sum, sale) => sum + Math.max(Number(sale.originalPrice || 0) - Number(sale.finalPrice || 0), 0),
      0,
    );

    grossRevenue += salesRevenue;
    originalRevenue += salesOriginal;
    discountTotal += salesDiscount;

    const marketName = order.marketName || "Untitled market";
    const event = eventMap.get(marketName) ?? {
      eventLabel: marketName,
      marketName,
      date: order.timestamp || null,
      sortKey: new Date(order.timestamp).getTime(),
      grossRevenue: 0,
      originalRevenue: 0,
      discountTotal: 0,
      ordersCount: 0,
      unitsSold: 0,
      sales: [],
      artistTotals: new Map(),
      itemTotals: new Map(),
      discountTotals: new Map(),
    };

    event.grossRevenue += salesRevenue;
    event.originalRevenue += salesOriginal;
    event.discountTotal += salesDiscount;
    event.ordersCount += 1;
    event.unitsSold += sales.length;

    for (const sale of sales) {
      const artistKey = sale.artistName || "Uncategorized";
      const itemKey = sale.itemName || "Unspecified Item";
      const discountKey = sale.discountApplied || "No discount";
      const discountAmount = Math.max(Number(sale.originalPrice || 0) - Number(sale.finalPrice || 0), 0);

      event.sales.push({
        item: itemKey,
        artist: artistKey,
        originalPrice: Number(sale.originalPrice || 0),
        finalPrice: Number(sale.finalPrice || 0),
        discount: discountKey,
        discountAmount,
      });

      const eventArtist = event.artistTotals.get(artistKey) ?? {
        artist: artistKey,
        revenue: 0,
        originalRevenue: 0,
        discountTotal: 0,
        ordersCount: 0,
        itemTotals: new Map(),
      };

      eventArtist.revenue += Number(sale.finalPrice || 0);
      eventArtist.originalRevenue += Number(sale.originalPrice || 0);
      eventArtist.discountTotal += discountAmount;
      eventArtist.ordersCount += 1;

      const eventItem = eventArtist.itemTotals.get(itemKey) ?? {
        item: itemKey,
        revenue: 0,
        originalRevenue: 0,
        discountTotal: 0,
        ordersCount: 0,
      };

      eventItem.revenue += Number(sale.finalPrice || 0);
      eventItem.originalRevenue += Number(sale.originalPrice || 0);
      eventItem.discountTotal += discountAmount;
      eventItem.ordersCount += 1;
      eventArtist.itemTotals.set(itemKey, eventItem);
      event.artistTotals.set(artistKey, eventArtist);

      const overallArtist = artistMap.get(artistKey) ?? {
        artist: artistKey,
        revenue: 0,
        originalRevenue: 0,
        discountTotal: 0,
        ordersCount: 0,
        markets: new Set(),
        itemTotals: new Map(),
      };

      overallArtist.revenue += Number(sale.finalPrice || 0);
      overallArtist.originalRevenue += Number(sale.originalPrice || 0);
      overallArtist.discountTotal += discountAmount;
      overallArtist.ordersCount += 1;
      overallArtist.markets.add(marketName);

      const overallArtistItem = overallArtist.itemTotals.get(itemKey) ?? {
        item: itemKey,
        revenue: 0,
        originalRevenue: 0,
        discountTotal: 0,
        ordersCount: 0,
      };

      overallArtistItem.revenue += Number(sale.finalPrice || 0);
      overallArtistItem.originalRevenue += Number(sale.originalPrice || 0);
      overallArtistItem.discountTotal += discountAmount;
      overallArtistItem.ordersCount += 1;
      overallArtist.itemTotals.set(itemKey, overallArtistItem);
      artistMap.set(artistKey, overallArtist);

      const overallItem = itemMap.get(itemKey) ?? {
        item: itemKey,
        artists: new Set(),
        revenue: 0,
        originalRevenue: 0,
        discountTotal: 0,
        ordersCount: 0,
      };

      overallItem.artists.add(artistKey);
      overallItem.revenue += Number(sale.finalPrice || 0);
      overallItem.originalRevenue += Number(sale.originalPrice || 0);
      overallItem.discountTotal += discountAmount;
      overallItem.ordersCount += 1;
      itemMap.set(itemKey, overallItem);
    }

    eventMap.set(marketName, event);
  }

  const events = Array.from(eventMap.values())
    .map((event) => ({
      ...event,
      artistTotals: Array.from(event.artistTotals.values()).sort((left, right) => right.revenue - left.revenue),
      itemTotals: Array.from(event.itemTotals.values()).sort((left, right) => right.revenue - left.revenue),
      discountTotals: Array.from(event.discountTotals.values()).sort((left, right) => right.discountTotal - left.discountTotal),
    }))
    .sort((left, right) => {
      if (left.sortKey === right.sortKey) {
        return left.marketName.localeCompare(right.marketName);
      }

      return left.sortKey - right.sortKey;
    });

  const artists = Array.from(artistMap.values())
    .map((artist) => ({
      ...artist,
      markets: Array.from(artist.markets).sort((left, right) => left.localeCompare(right)),
      itemTotals: Array.from(artist.itemTotals.values()).sort((left, right) => {
        if (right.revenue === left.revenue) {
          return right.ordersCount - left.ordersCount;
        }

        return right.revenue - left.revenue;
      }),
    }))
    .sort((left, right) => {
      if (right.revenue === left.revenue) {
        return right.ordersCount - left.ordersCount;
      }

      return right.revenue - left.revenue;
    });

  const items = Array.from(itemMap.values())
    .map((item) => ({
      ...item,
      artists: Array.from(item.artists).sort((left, right) => left.localeCompare(right)),
    }))
    .sort((left, right) => {
      if (right.revenue === left.revenue) {
        return right.ordersCount - left.ordersCount;
      }

      return right.revenue - left.revenue;
    });

  return {
    events,
    artists,
    items,
    grossRevenue,
    originalRevenue,
    discountTotal,
  };
}

const app = express();
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_request, response) => {
  response.json({ ok: true });
});

app.get("/api/state", (_request, response) => {
  response.json(getCurrentState());
});

app.put("/api/state", (request, response) => {
  try {
    const nextState = saveState(request.body);
    response.json(nextState);
  } catch (error) {
    response.status(400).json({
      error: error.message || "Unable to save application state.",
    });
  }
});

app.get("/api/orders", (_request, response) => {
  response.json(getOrders());
});

app.get("/api/market-items", (request, response) => {
  const marketName = typeof request.query.marketName === "string" ? request.query.marketName.trim() : "";

  if (!marketName) {
    response.status(400).json({ error: "A market name is required." });
    return;
  }

  response.json(getMarketItems(marketName));
});

app.put("/api/orders", (request, response) => {
  try {
    const nextOrders = replaceOrders(request.body);
    response.json(nextOrders);
  } catch (error) {
    response.status(400).json({
      error: error.message || "Unable to save orders.",
    });
  }
});

app.delete("/api/orders", (_request, response) => {
  clearOrders();
  response.json({ ok: true });
});

app.get("/api/analytics", (_request, response) => {
  response.json(buildAnalyticsSummary(getOrders()));
});

const distDirectory = path.join(__dirname, "dist");

if (existsSync(distDirectory)) {
  app.use(express.static(distDirectory));

  app.get(/^(?!\/api).*/, (_request, response) => {
    response.sendFile(path.join(distDirectory, "index.html"));
  });
}

app.listen(port, () => {
  console.log(`SQLite server listening on http://localhost:${port}`);
});

setInterval(() => {}, 1 << 30);
