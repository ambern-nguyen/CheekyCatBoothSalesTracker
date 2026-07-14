import * as XLSX from "xlsx";

// Parse a single CSV row while respecting quoted commas and escaped quotes.
function parseDelimitedRow(text) {
  const rows = [];
  let row = [];
  let value = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    const nextCharacter = text[index + 1];

    if (character === '"') {
      if (inQuotes && nextCharacter === '"') {
        value += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (character === "," && !inQuotes) {
      row.push(value);
      value = "";
      continue;
    }

    if ((character === "\n" || character === "\r") && !inQuotes) {
      if (character === "\r" && nextCharacter === "\n") {
        index += 1;
      }
      row.push(value);
      rows.push(row);
      row = [];
      value = "";
      continue;
    }

    value += character;
  }

  if (value.length > 0 || row.length > 0) {
    row.push(value);
    rows.push(row);
  }

  return rows;
}

// Normalizes workbook headers so different export formats still map to the same fields.
function normalizeHeader(header) {
  return String(header ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ");
}

// Finds a column index by checking the normalized header names.
function findHeaderIndex(headers, candidates) {
  return headers.findIndex((header) => candidates.includes(header));
}

// Converts currency text such as "$12.50" into a number.
function parseMoney(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  const cleaned = String(value ?? "")
    .replace(/[$,\s]/g, "")
    .trim();

  const amount = Number.parseFloat(cleaned);
  return Number.isFinite(amount) ? amount : 0;
}

// Converts XLSX serial dates, Date objects, or text dates into a Date.
function parseDateValue(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (!parsed) {
      return null;
    }

    const date = new Date(
      parsed.y,
      parsed.m - 1,
      parsed.d,
      parsed.H,
      parsed.M,
      parsed.S,
      parsed.u ? Math.round(parsed.u / 1000) : 0,
    );

    return Number.isNaN(date.getTime()) ? null : date;
  }

  const text = String(value ?? "").trim();
  if (!text) {
    return null;
  }

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

// Formats dates consistently for the app and database records.
function formatDateValue(value) {
  if (!value) {
    return null;
  }

  return value.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// Reads the first workbook sheet into a simple row array.
function parseWorkbookRows(arrayBuffer) {
  const workbook = XLSX.read(arrayBuffer, { type: "array", cellDates: true });
  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    return [];
  }

  const worksheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    defval: "",
    raw: false,
    blankrows: false,
  });
}

// Turns a market file into one synthetic order with item rows.
function buildSyntheticOrder(rows, fallbackName) {
  const headers = rows[0].map((header) => normalizeHeader(header));
  const orderIdIndex = findHeaderIndex(headers, ["order id", "orderid"]);
  const marketIndex = findHeaderIndex(headers, ["market"]);
  const dateIndex = findHeaderIndex(headers, ["date"]);
  const itemIndex = findHeaderIndex(headers, ["item"]);
  const artistIndex = findHeaderIndex(headers, ["artist"]);
  const originalPriceIndex = findHeaderIndex(headers, ["original price", "originalprice"]);
  const finalPriceIndex = findHeaderIndex(headers, ["final price", "finalprice"]);
  const discountIndex = findHeaderIndex(headers, ["discount"]);

  if (itemIndex === -1 || artistIndex === -1 || finalPriceIndex === -1) {
    throw new Error(`"${fallbackName}" is missing one of the required columns: Item, Artist, Final Price.`);
  }

  const items = [];
  let detectedMarket = "";
  let detectedDate = null;

  rows.slice(1).forEach((row, rowIndex) => {
    const orderId = String(row[orderIdIndex] ?? "").trim();
    const market = String(row[marketIndex] ?? "").trim();
    const item = String(row[itemIndex] ?? "").trim();
    const artist = String(row[artistIndex] ?? "").trim();
    const originalPrice = parseMoney(row[originalPriceIndex]);
    const finalPrice = parseMoney(row[finalPriceIndex]);
    const discount = String(row[discountIndex] ?? "").trim();
    const dateValue = parseDateValue(row[dateIndex]);

    if (!orderId && !market && !item && !artist && !originalPrice && !finalPrice && !discount) {
      return;
    }

    if (!detectedMarket && market) {
      detectedMarket = market;
    }

    if (!detectedDate && dateValue) {
      detectedDate = dateValue;
    }

    items.push({
      itemId: orderId || `${fallbackName}-${rowIndex}`,
      itemName: item,
      artistId: artist || "Uncategorized",
      artistName: artist || "Uncategorized",
      originalPrice,
      finalPrice,
      discountApplied: discount || null,
      discountGroup: null,
    });
  });

  const total = items.reduce((sum, item) => sum + item.finalPrice, 0);
  const marketName = detectedMarket || fallbackName.replace(/\.[^.]+$/, "");

  return {
    orderId: fallbackName,
    marketName,
    timestamp: formatDateValue(detectedDate) || new Date().toLocaleString(),
    items,
    total,
  };
}

// Creates a unique order id for the imported file so repeated imports do not collide.
export async function parseMarketImportFile(file) {
  const uniqueSuffix = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const orderId = `${file.name}-${uniqueSuffix}`;

  if (/\.csv$/i.test(file.name)) {
    const text = await file.text();
    const rows = parseDelimitedRow(text).filter((row) => row.some((cell) => String(cell).trim() !== ""));
    return buildSyntheticOrder(rows, orderId);
  }

  const buffer = await file.arrayBuffer();
  const rows = parseWorkbookRows(buffer).filter((row) => row.some((cell) => String(cell).trim() !== ""));
  return buildSyntheticOrder(rows, orderId);
}
