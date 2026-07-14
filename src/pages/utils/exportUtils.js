import * as XLSX from "xlsx";

// Flattens stored orders into the row format expected by the export workbook.
export function exportOrdersToXLSX(orderLogs, marketName = "sales-log") {
  const rows = [];

  orderLogs.forEach((order) => {
    order.items.forEach((item) => {
      rows.push({
        "Order ID": order.orderId,
        Market: order.marketName || marketName,
        Date: order.timestamp,
        Item: item.itemName,
        Artist: item.artistName,
        "Original Price": item.originalPrice,
        "Final Price": item.finalPrice,
        Discount: item.discountApplied || "",
      });
    });
  });

  if (rows.length === 0) {
    alert("No sales data to export.");
    return;
  }

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(workbook, worksheet, "Sales Log");

  const safeMarketName = marketName
    .replace(/[^a-z0-9]/gi, "-")
    .toLowerCase();

  XLSX.writeFile(workbook, `${safeMarketName}-sales-log.xlsx`);
}