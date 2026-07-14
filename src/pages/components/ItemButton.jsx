import { presetColors } from "../data/pricing";

function ItemButton({ item, onAddItem, editMode, onUpdateItemColor }) {
  // The same card is used for editing the catalog or adding an item to the cart.
  const priceLabel =
    item.variablePrice || item.basePrice == null
      ? "Custom"
      : `$${Number(item.basePrice).toFixed(2)}`;

  if (editMode) {
    return (
      <div
        className="item-button edit-item-card"
        style={{ backgroundColor: item.color || "#ffffff" }}
      >
        <span>{item.name}</span>

        <div className="color-options">
          {presetColors.map((color) => (
            <button
              key={color}
              type="button"
              className="color-swatch"
              style={{ backgroundColor: color }}
              onClick={() => onUpdateItemColor(item.id, color)}
              aria-label={`Set color to ${color}`}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <button
      className="item-button"
      style={{ backgroundColor: item.color || "#ffffff" }}
      onClick={() => onAddItem(item)}
    >
      <span>{item.name}</span>
      <small>{priceLabel}</small>
    </button>
  );
}

export default ItemButton;