import { useMemo, useState } from "react";
import "./styles.css";

import { artists, items as defaultItems, discounts } from "./data/pricing";
import { applyDiscounts } from "./utils/discountUtils";
import { exportOrdersToXLSX } from "./utils/exportUtils";

import ArtistSection from "./components/ArtistSection";
import OrderPanel from "./components/OrderPanel";
import PriceModal from "./components/PriceModal";

const defaultItemsById = new Map(defaultItems.map((item) => [item.id, item]));

function getItemsWithSavedColors(items, colorOverrides) {
  return items.map((item) => ({
    ...item,
    color: colorOverrides[item.id] || item.color,
  }));
}

function POSPage({
  orderLogs,
  setOrderLogs,
  marketName,
  setMarketName,
  colorOverrides,
  setColorOverrides,
}) {
  const [orderItems, setOrderItems] = useState([]);
  const [priceModalItem, setPriceModalItem] = useState(null);
  const [editMode, setEditMode] = useState(false);
  // The current order stays local until it is finished, then App persists it.
  const editableItems = useMemo(
    () => getItemsWithSavedColors(defaultItems, colorOverrides),
    [colorOverrides]
  );

  const discountedOrderItems = useMemo(() => {
    return applyDiscounts(orderItems, discounts);
  }, [orderItems]);

  const total = discountedOrderItems.reduce(
    (sum, item) => sum + item.finalPrice,
    0
  );

  function handleUpdateItemColor(itemId, newColor) {
    const defaultItem = defaultItemsById.get(itemId);

    // Save only changed colors so the database stores overrides, not a full catalog copy.
    setColorOverrides((prev) => {
      const nextOverrides = { ...prev };

      if (defaultItem && newColor === defaultItem.color) {
        delete nextOverrides[itemId];
      } else {
        nextOverrides[itemId] = newColor;
      }

      return nextOverrides;
    });
  }

  function addItemToOrder(item, price) {
    const artist = artists.find((cat) => cat.id === item.artistId);

    const orderLine = {
      orderLineId: crypto.randomUUID(),
      itemId: item.id,
      itemName: item.name,
      artistId: artist.id,
      artistName: artist.name,
      originalPrice: price,
      finalPrice: price,
      discountApplied: null,
      discountGroup: item.discountGroup,
    };

    setOrderItems((prev) => [...prev, orderLine]);
  }

  function handleAddItem(item) {
    if (item.variablePrice) {
      setPriceModalItem(item);
      return;
    }

    addItemToOrder(item, item.basePrice);
  }

  function handleConfirmVariablePrice(price) {
    addItemToOrder(priceModalItem, price);
    setPriceModalItem(null);
  }

  function handleCancelVariablePrice() {
    setPriceModalItem(null);
  }

  function handleFinishOrder() {
    if (discountedOrderItems.length === 0) {
      alert("No items in order.");
      return;
    }

    // Finished orders are appended to the active market history.
    const finishedOrder = {
      orderId: crypto.randomUUID(),
      marketName,
      timestamp: new Date().toLocaleString(),
      items: discountedOrderItems,
      total,
    };

    const nextOrderLogs = [...orderLogs, finishedOrder];
    setOrderLogs(nextOrderLogs);
    setOrderItems([]);
  }

  function handleClearOrder() {
    setOrderItems([]);
  }

  function handleStartNewMarket() {
    const confirmed = window.confirm(
      "Start a new market? Make sure you exported the current market first."
    );

    if (!confirmed) return;

    const newMarketName = prompt("Enter new market name:");

    if (!newMarketName) return;

    // Starting a new market clears the current in-memory order and begins a fresh market name.
    setMarketName(newMarketName);
    setOrderItems([]);

    setOrderLogs([]);
  }

  function handleMarketNameChange(event) {
    const nextMarketName = event.target.value;

    // Renaming the market should rename the current in-memory order history too.
    setMarketName(nextMarketName);
    setOrderLogs((prev) =>
      prev.map((order) => ({
        ...order,
        marketName: nextMarketName,
      }))
    );
  }

  function handleRemoveOrderItem(orderLineId) {
    setOrderItems((prev) =>
      prev.filter((item) => item.orderLineId !== orderLineId)
    );
  }

  const sortedArtists = [...artists].sort(
    (a, b) => a.displayOrder - b.displayOrder
  );

  return (
    <div className="app">
      <main className="catalog">
        <header className="app-header">
          <h1>Art Market Sales</h1>
          <button onClick={handleStartNewMarket}>Start New Market</button>
          <button onClick={() => setEditMode((prev) => !prev)}>
            {editMode ? "Done Editing" : "Edit Colors"}
          </button>
        </header>

        {sortedArtists.map((artist) => {
          const artistItems = editableItems.filter(
            (item) => item.artistId === artist.id
          );

          return (
            <ArtistSection
              key={artist.id}
              artist={artist}
              items={artistItems}
              onAddItem={handleAddItem}
              editMode={editMode}
              onUpdateItemColor={handleUpdateItemColor}
            />
          );
        })}
      </main>

      <OrderPanel
        orderItems={discountedOrderItems}
        total={total}
        onFinishOrder={handleFinishOrder}
        onClearOrder={handleClearOrder}
        onRemoveOrderItem={handleRemoveOrderItem}
      />

      {priceModalItem && (
        <PriceModal
          item={priceModalItem}
          onConfirm={handleConfirmVariablePrice}
          onCancel={handleCancelVariablePrice}
        />
      )}
    </div>
  );
}

export default POSPage;

