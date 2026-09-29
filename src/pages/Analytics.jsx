import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { loadAnalytics as loadAnalyticsFromApi } from "./utils/appStateApi";

import "./styles.css";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

const integerFormatter = new Intl.NumberFormat("en-US");

function formatCurrency(value) {
  return currencyFormatter.format(value ?? 0);
}

function formatInteger(value) {
  return integerFormatter.format(value ?? 0);
}

function titleCase(value) {
  return String(value ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

function Analytics({ loadAnalytics = loadAnalyticsFromApi }) {
  const [summary, setSummary] = useState(null);
  const [status, setStatus] = useState("Loading SQLite sales data...");

  useEffect(() => {
    let isActive = true;

    // Pull the latest sales summary from SQLite whenever the page loads.
    loadAnalytics()
      .then((nextSummary) => {
        if (!isActive) {
          return;
        }

        setSummary(nextSummary);
        setStatus("Loaded sales data from SQLite.");
      })
      .catch((error) => {
        if (!isActive) {
          return;
        }

        setSummary(null);
        setStatus(error.message || "Unable to load analytics data.");
      });

    return () => {
      isActive = false;
    };
  }, [loadAnalytics]);

  const events = summary?.events ?? [];
  const artists = summary?.artists ?? [];
  const items = summary?.items ?? [];
  const marketCount = events.length;
  const artistCount = artists.length;

  return (
    <main className="shell">
      <section className="hero">
        <p className="eyebrow">Market Sales Analytics</p>
        <h1>Sales Dashboard</h1>
        <p className="lede">
          View sales data for all completed markets, including revenue, discounts, and top-selling items.
        </p>
        <p className="status">{status}</p>
      </section>

      <section className={`dashboard${summary ? "" : " hidden"}`}>
        <div className="stats-grid">
          <article className="stat-card">
            <span className="stat-label">Markets</span>
            <strong className="stat-value">{formatInteger(marketCount)}</strong>
          </article>
          <article className="stat-card">
            <span className="stat-label">Artists</span>
            <strong className="stat-value">{formatInteger(artistCount)}</strong>
          </article>
          <article className="stat-card">
            <span className="stat-label">Gross Revenue</span>
            <strong className="stat-value">{formatCurrency(summary?.grossRevenue)}</strong>
          </article>
          <article className="stat-card">
            <span className="stat-label">Discount Total</span>
            <strong className="stat-value">{formatCurrency(summary?.discountTotal)}</strong>
          </article>
        </div>

        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Per Market</p>
              <h2>Market Overview</h2>
            </div>
          </div>
          <div className="event-cards">
            {events.map((event) => {
              const topArtists = event.artistTotals.slice(0, 3);

              return (
                <Link
                  key={event.eventLabel}
                  className="stat-card1 market-card-link"
                  to={`/analytics/market/${encodeURIComponent(event.marketName)}`}
                >
                  <p className="eyebrow">{event.date ?? "Date not detected"}</p>
                  <h3>{titleCase(event.marketName.substring(4, event.marketName.length))}</h3>
                  <p className="status"> {formatCurrency(event.grossRevenue)} 
                     &nbsp;revenue · {formatCurrency(event.discountTotal)}  discounted
                  </p>
                  <div className="item-rank-list">
                    {topArtists.map((artist) => (
                      <div key={artist.artist} className="item-rank-row">
                        <span>{titleCase(artist.artist)}</span>
                        <strong>{formatCurrency(artist.revenue)}</strong>
                      </div>
                    ))}
                  </div>
                </Link>
              );
            })}
            {events.length === 0 ? <p className="status">No completed markets yet.</p> : null}
          </div>
        </section>

        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Artists</p>
              <h2>Revenue by Artist</h2>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Artist</th>
                  <th>Revenue</th>
                  <th>Original</th>
                  <th>Discounts</th>
                  <th>Orders</th>
                  <th>Markets</th>
                  <th>Top Item</th>
                </tr>
              </thead>
              <tbody>
                {artists.map((artist) => {
                  const topItem = artist.itemTotals[0];

                  return (
                    <tr key={artist.artist}>
                      <td>{titleCase(artist.artist)}</td>
                      <td>{formatCurrency(artist.revenue)}</td>
                      <td>{formatCurrency(artist.originalRevenue)}</td>
                      <td>{formatCurrency(artist.discountTotal)}</td>
                      <td>{formatInteger(artist.ordersCount)}</td>
                      <td>{formatInteger(artist.markets.length)}</td>
                      <td>
                        {topItem
                          ? `${titleCase(topItem.item)} (${formatCurrency(topItem.revenue)})`
                          : "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Items</p>
              <h2>Overall Item Performance</h2>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Revenue</th>
                  <th>Original</th>
                  <th>Discounts</th>
                  <th>Orders</th>
                  <th>Artists</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.item}>
                    <td>{titleCase(item.item)}</td>
                    <td>{formatCurrency(item.revenue)}</td>
                    <td>{formatCurrency(item.originalRevenue)}</td>
                    <td>{formatCurrency(item.discountTotal)}</td>
                    <td>{formatInteger(item.ordersCount)}</td>
                    <td>{item.artists.map(titleCase).join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Comparison</p>
              <h2>Artist Revenue by Market</h2>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Artist</th>
                  {events.map((event) => (
                    <th key={event.eventLabel}>{titleCase(event.marketName)}</th>
                  ))}
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {artists.map((artist) => {
                  const revenueByEvent = new Map(
                    events.map((event) => [event.eventLabel, 0]),
                  );

                  for (const event of events) {
                    const artistEntry = event.artistTotals.find(
                      (entry) => entry.artist === artist.artist,
                    );
                    revenueByEvent.set(event.eventLabel, artistEntry?.revenue ?? 0);
                  }

                  return (
                    <tr key={artist.artist}>
                      <td>{titleCase(artist.artist)}</td>
                      {events.map((event) => (
                        <td key={`${artist.artist}-${event.eventLabel}`}>
                          {formatCurrency(revenueByEvent.get(event.eventLabel))}
                        </td>
                      ))}
                      <td>{formatCurrency(artist.revenue)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </section>
      
    </main>
  );
}

export default Analytics;
