function MarketSales({ orderLogs }) {
  // This page is intentionally limited to the current market order list.
  const totalSales = orderLogs.reduce((sum, order) => sum + order.total, 0);

  const totalItems = orderLogs.reduce(
    (sum, order) => sum + order.items.length,
    0
  );

  return (
    <div className="analytics-page">
      <h1>Market Sales So Far</h1>

      <h2>Total Sales: ${totalSales.toFixed(2)}</h2>
      <h3>Orders Completed: {orderLogs.length}</h3>
      <h3>Items Sold: {totalItems}</h3>

      <table>
        <thead>
          <tr>
            <th>Order</th>
            <th>Time</th>
            <th>Items</th>
            <th>Total</th>
          </tr>
        </thead>

        <tbody>
          {orderLogs.map((order, index) => (
            <tr key={order.orderId}>
              <td>Order {index + 1}</td>
              <td>{order.timestamp}</td>
              <td>{order.items.length}</td>
              <td>${order.total.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default MarketSales;