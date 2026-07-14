export function applyDiscounts(orderItems, discounts) {
  // Start from the original price for every line, then apply each bundle rule in order.
  let updatedItems = orderItems.map((item) => ({
    ...item,
    finalPrice: item.originalPrice,
    discountApplied: null,
  }));

  discounts.forEach((discount) => {
    const eligibleItems = updatedItems.filter(
      (item) => item.discountGroup === discount.discountGroup
    );

    const bundleCount = Math.floor(eligibleItems.length / discount.quantity);
    const discountedUnitPrice = discount.bundlePrice / discount.quantity;

    const itemsToDiscount = bundleCount * discount.quantity;

    for (let i = 0; i < itemsToDiscount; i++) {
      const eligibleItem = eligibleItems[i];

      const index = updatedItems.findIndex(
        (item) => item.orderLineId === eligibleItem.orderLineId
      );

      if (index !== -1) {
        updatedItems[index] = {
          ...updatedItems[index],
          finalPrice: discountedUnitPrice,
          discountApplied: discount.name,
        };
      }
    }
  });

  return updatedItems;
}