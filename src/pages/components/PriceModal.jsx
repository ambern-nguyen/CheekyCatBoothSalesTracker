import { useState } from "react";

function PriceModal({ item, onConfirm, onCancel }) {
  const [price, setPrice] = useState("");

  function handleSubmit(e) {
    e.preventDefault();

    const numericPrice = Number(price);

    if (!numericPrice || numericPrice <= 0) {
      alert("Please enter a valid price.");
      return;
    }

    onConfirm(numericPrice);
  }

  return (
    <div className="modal-backdrop">
      <form className="price-modal" onSubmit={handleSubmit}>
        <h2>Enter Price</h2>
        <p>{item.name}</p>

        <input
          type="number"
          step="0.01"
          min="0"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="0.00"
          autoFocus
        />

        <div className="modal-actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>

          <button type="submit">Add Item</button>
        </div>
      </form>
    </div>
  );
}

export default PriceModal;