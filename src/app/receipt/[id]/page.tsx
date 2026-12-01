"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { KitchenSettings, Order } from "@/lib/types";

export default function AdminReceiptPage() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id ?? "";
  const [order, setOrder] = useState<Order | null>(null);
  const [settings, setSettings] = useState<KitchenSettings | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orderId) return;
    let cancelled = false;

    async function load() {
      try {
        const [orderRes, settingsRes] = await Promise.all([
          fetch(`/api/backend/orders/${encodeURIComponent(orderId)}`, {
            cache: "no-store",
          }),
          fetch("/api/backend/settings", { cache: "no-store" }),
        ]);

        if (!orderRes.ok) {
          if (!cancelled) setError("Order not found or portal session locked.");
          return;
        }
        const oData = (await orderRes.json()) as { order: Order };
        const sData = settingsRes.ok
          ? ((await settingsRes.json()) as { settings: KitchenSettings })
          : null;

        if (!cancelled) {
          setOrder(oData.order);
          if (sData) setSettings(sData.settings);
        }
      } catch {
        if (!cancelled) setError("Could not load receipt from Kitchen API.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fdf9f2] text-sm font-bold text-[#23150b]">
        Loading Kitchen Slip...
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#fdf9f2] p-6">
        <p className="text-sm font-bold text-red-700">{error}</p>
        <Link
          href="/"
          className="rounded-xl bg-[#23150b] px-4 py-2 text-xs font-bold text-[#f2be49]"
        >
          Back to Admin Portal
        </Link>
      </div>
    );
  }

  const currency = settings?.currencySymbol || "Rs.";

  return (
    <div className="min-h-screen bg-[#fdf9f2] p-6 print:bg-white print:p-0">
      <div className="mx-auto max-w-md space-y-4">
        <div className="flex items-center justify-between print:hidden">
          <Link
            href="/"
            className="rounded-xl border border-[#d8c8b6] bg-white px-4 py-2 text-xs font-bold text-[#23150b]"
          >
            ← Back to Portal
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-xl bg-[#23150b] px-4 py-2 text-xs font-bold text-[#f2be49]"
          >
            Print Receipt
          </button>
        </div>

        <div className="rounded-3xl border border-[#e7d8c0] bg-white p-6 shadow-sm print:border-none print:shadow-none">
          <div className="border-b border-dashed border-[#d8c8b6] pb-4 text-center">
            <img
              src="/images/logo.jpg"
              alt="Maa Beta Kitchen"
              className="mx-auto mb-2 h-12 w-12 object-contain"
            />
            <h1 className="font-serif text-xl font-bold text-[#23150b]">
              {settings?.kitchenName || "Maa Beta Kitchen"}
            </h1>
            <p className="text-xs text-[#6f5d52]">
              {settings?.phone} · {settings?.address}
            </p>
            <p className="mt-2 font-mono text-xs font-bold text-[#9e5e0d]">
              KITCHEN SLIP · {order.id}
            </p>
            <p className="text-[11px] text-[#7c695d]">
              {new Date(order.createdAt).toLocaleString()}
            </p>
          </div>

          <div className="space-y-1 border-b border-dashed border-[#d8c8b6] py-4 text-xs">
            <p>
              <strong>Customer:</strong> {order.customerName}
            </p>
            <p>
              <strong>Phone:</strong> {order.phone}
            </p>
            <p>
              <strong>Type:</strong> {order.orderType.toUpperCase()} ({order.status})
            </p>
            <p>
              <strong>Slot:</strong> {order.deliverySlot}
            </p>
            <p>
              <strong>Address:</strong> {order.address}
            </p>
            <p>
              <strong>Payment:</strong> {order.paymentMethod}
            </p>
          </div>

          <div className="space-y-2 border-b border-dashed border-[#d8c8b6] py-4 text-xs">
            {order.items.map((item, idx) => (
              <div key={idx} className="flex justify-between">
                <span>
                  {item.quantity}x {item.name}
                </span>
                <span className="font-bold">
                  {currency} {(item.price * item.quantity).toLocaleString()}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 pt-4 text-xs">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>
                {currency} {order.subtotal.toLocaleString()}
              </span>
            </div>
            {(order.discountAmount ?? 0) > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Promo ({order.promoCode})</span>
                <span>
                  -{currency} {(order.discountAmount ?? 0).toLocaleString()}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Delivery Fee</span>
              <span>
                {order.deliveryFee === 0
                  ? "FREE"
                  : `${currency} ${order.deliveryFee}`}
              </span>
            </div>
            <div className="flex justify-between border-t border-[#e7d8c0] pt-2 text-base font-extrabold text-[#23150b]">
              <span>TOTAL</span>
              <span>
                {currency} {order.total.toLocaleString()}
              </span>
            </div>
          </div>

          {order.notes && (
            <div className="mt-4 rounded-xl bg-[#fdf9f2] p-3 text-xs text-[#5c4b41]">
              <strong>Kitchen Note:</strong> {order.notes}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
