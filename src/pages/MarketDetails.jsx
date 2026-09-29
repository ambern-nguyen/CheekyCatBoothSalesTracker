import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { loadMarketItems as loadMarketItemsFromApi } from "./utils/appStateApi";

import "./styles.css";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

function formatCurrency(value) {
  return currencyFormatter.format(value ?? 0);
}

function MarketDetails({ loadMarketItems = loadMarketItemsFromApi }) {
  const { marketName = "" } = useParams();
  const decodedMarketName = decodeURIComponent(marketName);
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("Loading market items...");

  useEffect(() => {
    let isActive = true;

    loadMarketItems(decodedMarketName)
      .then((nextItems) => {
        if (isActive) {
          setItems(nextItems);
          setStatus("Loaded market items.");
        }
      })
      .catch((error) => {
        if (isActive) {
          setItems([]);
          setStatus(error.message || "Unable to load market items.");
        }
      });

    return () => {
      isActive = false;
    };
  }, [decodedMarketName, loadMarketItems]);

  const sortedItems = [...items].sort((left, right) => {
    const artistOrder = left.artistId.localeCompare(right.artistId);

    if (artistOrder !== 0) {
      return artistOrder;
    }

    return left.itemName.localeCompare(right.itemName);
  });

  return (
    <main className="shell">
      <div className="detail-header">
        <Link className="button secondary" to="/analytics">Back to Analytics</Link>
        <p className="eyebrow">Market Order Items</p>
        <h1>{decodedMarketName}</h1>
        <p className="status">{status}</p>
      </div>

      <section className="panel">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Item Name</th>
                <th>Artist ID</th>
                <th>Final Price</th>
              </tr>
            </thead>
            <tbody>
              {sortedItems.map((item, index) => (
                <tr key={`${item.orderId}-${item.itemId}-${index}`}>
                  <td>{item.itemName}</td>
                  <td>{item.artistId}</td>
                  <td>{formatCurrency(item.finalPrice)}</td>
                </tr>
              ))}
              {items.length === 0 ? (
                <tr>
                  <td colSpan="3">No order items found for this market.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

export default MarketDetails;