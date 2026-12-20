export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startOrderSweeper } = await import("./lib/order-sweeper");
    startOrderSweeper();
    const { startStockAlerts } = await import("./lib/stock-alerts");
    startStockAlerts();
  }
}
