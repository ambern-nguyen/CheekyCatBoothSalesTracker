const stateEndpoint = "/api/state";
const ordersEndpoint = "/api/orders";
const marketItemsEndpoint = "/api/market-items";
const analyticsEndpoint = "/api/analytics";

// Small fetch wrapper used by every database-backed request.
// It normalizes API failures into readable errors for the UI.
async function readResponse(response) {
  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.error || `Request failed with status ${response.status}`);
  }

  return response.json();
}

// App-wide settings are stored separately from sales rows.
export async function loadAppState() {
  const response = await fetch(stateEndpoint);
  return readResponse(response);
}

// Persist the current market name and saved color overrides.
export async function saveAppState(state) {
  const response = await fetch(stateEndpoint, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(state),
  });

  return readResponse(response);
}

// Loads every saved order from SQLite.
export async function loadOrders() {
  const response = await fetch(ordersEndpoint);
  return readResponse(response);
}

// Loads every stored line item for one market.
export async function loadMarketItems(marketName) {
  const response = await fetch(`${marketItemsEndpoint}?marketName=${encodeURIComponent(marketName)}`);
  return readResponse(response);
}

// Replaces the current in-memory order list with the latest saved list.
export async function saveOrders(orderLogs) {
  const response = await fetch(ordersEndpoint, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(orderLogs),
  });

  return readResponse(response);
}

// Analytics is computed on the server from the stored orders table.
export async function loadAnalytics() {
  const response = await fetch(analyticsEndpoint);
  return readResponse(response);
}
