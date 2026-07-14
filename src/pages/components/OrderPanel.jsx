function OrderPanel({
  orderItems,
  total,
  onFinishOrder,
  onClearOrder,
  onRemoveOrderItem,
}) {
  return (
    <aside className="order-panel">
      <h2>Current Order</h2>

      {orderItems.length === 0 && <p>No items added yet.</p>}

      {orderItems.map((item) => (
        <div className="order-line" key={item.orderLineId}>
          <button
            className="remove-item-button"
            onClick={() => onRemoveOrderItem(item.orderLineId)}
            aria-label={`Remove ${item.itemName}`}
          >
            ×
          </button>

          <div className="order-line-info">
            <strong>{item.itemName}</strong>
            <p>{item.artistName}</p>
            {item.discountApplied && <small>{item.discountApplied}</small>}
          </div>

          <span>${Number(item.finalPrice || 0).toFixed(2)}</span>
        </div>
      ))}

      <hr />

      <h3>Total: ${Number(total ?? 0).toFixed(2)}</h3>

      <button className="finish-button" onClick={onFinishOrder}>
        Finish Order
      </button>

      <button className="clear-button" onClick={onClearOrder}>
        Clear Order
      </button>
    </aside>
  );
}

export default OrderPanel;