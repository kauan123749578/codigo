"use client";

import { useEffect, useState } from "react";
import { OrderMonitor, type MonitorOrder } from "@/components/order-monitor";

export function DashboardMonitor() {
  const [order, setOrder] = useState<MonitorOrder | null>(null);

  useEffect(() => {
    fetch("/api/orders")
      .then((r) => r.json())
      .then((d) => setOrder(d.orders?.[0] ?? null))
      .catch(() => {});
  }, []);

  return <OrderMonitor order={order} onUpdate={setOrder} />;
}
