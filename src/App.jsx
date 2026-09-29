import { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Link } from "react-router-dom";

import POSPage from "./pages/POSPage";
import Analytics from "./pages/Analytics";
import MarketSales from "./pages/MarketSales";
import MarketDetails from "./pages/MarketDetails";
import {
  loadAppState,
  loadOrders,
  saveAppState,
  saveOrders,
} from "./pages/utils/appStateApi";

const defaultState = {
  marketName: "New Market",
  orderLogs: [],
  colorOverrides: {},
};

function App() {
  // App owns the current market state in memory and mirrors it to SQLite.
  const [orderLogs, setOrderLogs] = useState(defaultState.orderLogs);
  const [marketName, setMarketName] = useState(defaultState.marketName);
  const [colorOverrides, setColorOverrides] = useState(defaultState.colorOverrides);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let isActive = true;

    // Load the saved market name, color overrides, and current market orders on startup.
    Promise.all([loadAppState(), loadOrders()])
      .then(([state, orders]) => {
        if (!isActive) {
          return;
        }

        setMarketName(state.marketName ?? defaultState.marketName);
        const currentMarketName = state.marketName ?? defaultState.marketName;
        setOrderLogs(
          Array.isArray(orders)
            ? orders.filter((order) => order.marketName === currentMarketName)
            : defaultState.orderLogs
        );
        setColorOverrides(
          state.colorOverrides && typeof state.colorOverrides === "object" && !Array.isArray(state.colorOverrides)
            ? state.colorOverrides
            : defaultState.colorOverrides
        );
      })
      .catch((error) => {
        console.error("Failed to load app data from SQLite:", error);
      })
      .finally(() => {
        if (isActive) {
          setIsLoaded(true);
        }
      });

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (!isLoaded) {
      return;
    }

    // Persist catalog changes so the editable item colors survive refreshes.
    const timeoutId = window.setTimeout(() => {
      saveAppState({ marketName, colorOverrides }).catch((error) => {
        console.error("Failed to save app state to SQLite:", error);
      });
    }, 150);

    return () => window.clearTimeout(timeoutId);
  }, [isLoaded, marketName, colorOverrides]);

  useEffect(() => {
    if (!isLoaded) {
      return;
    }
  }, [isLoaded, marketName]);

  useEffect(() => {
    if (!isLoaded) {
      return;
    }

    // Persist the active market's live order list into the database.
    const timeoutId = window.setTimeout(() => {
      saveOrders(orderLogs).catch((error) => {
        console.error("Failed to save orders to SQLite:", error);
      });
    }, 150);

    return () => window.clearTimeout(timeoutId);
  }, [isLoaded, orderLogs]);

  return (
    <BrowserRouter>
      <nav className="nav-bar">
        <Link to="/">Sales Tracker</Link>
        <Link to="/market-sales">Current Market Sales</Link>
        <Link to="/analytics">Analytics</Link>
      </nav>

      <Routes>
        <Route
          path="/"
          element={
            <POSPage
              orderLogs={orderLogs}
              setOrderLogs={setOrderLogs}
              marketName={marketName}
              setMarketName={setMarketName}
              setOrderLogs={setOrderLogs}
              colorOverrides={colorOverrides}
              setColorOverrides={setColorOverrides}
            />
          }
        />

        //Market Sales is a lightweight view over the in-memory current market orders.
        <Route path="/market-sales" element={<MarketSales orderLogs={orderLogs} />} />

        <Route
          path="/analytics"
          element={
            <Analytics
              onOrdersImported={setOrderLogs}
            />
          }
        />
        <Route path="/analytics/market/:marketName" element={<MarketDetails />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;