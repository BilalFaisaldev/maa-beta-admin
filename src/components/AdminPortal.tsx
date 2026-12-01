"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type {
  KitchenSettings,
  MenuCategory,
  MenuItem,
  Order,
  OrderStatus,
  PromoCode,
  SpiceLevel,
} from "@/lib/types";
import {
  CheckCircleIcon,
  ChefHatIcon,
  FlameIcon,
  LockIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  ShieldCheckIcon,
  TagIcon,
  TrashIcon,
  UploadIcon,
  WhatsAppIcon,
} from "@/components/Icons";

type TabKey = "orders" | "menu" | "promos" | "settings";

const CATEGORIES: MenuCategory[] = [
  "Biryani & Rice",
  "Desi Mains & Daal",
  "Street Specials",
  "Drinks (Coming Soon)",
];

const SPICE_LEVELS: SpiceLevel[] = ["Mild", "Medium", "Spicy"];
const STATUS_OPTIONS: OrderStatus[] = [
  "Pending",
  "Preparing",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
];

const STATUS_BADGE: Record<OrderStatus, string> = {
  Pending: "bg-amber-100 text-amber-800 border-amber-200",
  Preparing: "bg-orange-100 text-orange-800 border-orange-200",
  "Out for Delivery": "bg-sky-100 text-sky-800 border-sky-200",
  Delivered: "bg-emerald-100 text-emerald-800 border-emerald-200",
  Cancelled: "bg-red-100 text-red-700 border-red-200",
};

interface DishFormState {
  name: string;
  category: MenuCategory;
  price: string;
  priceLabel: string;
  servingSize: string;
  prepTimeMins: string;
  spiceLevel: SpiceLevel;
  image: string;
  description: string;
  isVeg: boolean;
  isSignature: boolean;
  isAvailable: boolean;
  isComingSoon: boolean;
}

const EMPTY_FORM: DishFormState = {
  name: "",
  category: "Desi Mains & Daal",
  price: "",
  priceLabel: "",
  servingSize: "1 Serving",
  prepTimeMins: "30",
  spiceLevel: "Medium",
  image: "/images/chicken-karahi.jpg",
  description: "",
  isVeg: false,
  isSignature: false,
  isAvailable: true,
  isComingSoon: false,
};

function resolveMediaUrl(url: string): string {
  if (!url) return "/images/logo.jpg";
  if (
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("data:")
  ) {
    return url;
  }
  const clean = url.startsWith("/") ? url.slice(1) : url;
  return `/api/media/${clean}`;
}

export default function AdminPortal({
  customerSiteUrl,
}: {
  customerSiteUrl: string;
}) {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [backendOnline, setBackendOnline] = useState(false);
  const [databaseMode, setDatabaseMode] = useState("unknown");
  const [apiOrigin, setApiOrigin] = useState(customerSiteUrl);

  const [pin, setPin] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);

  const [tab, setTab] = useState<TabKey>("orders");
  const [orders, setOrders] = useState<Order[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [settings, setSettings] = useState<KitchenSettings | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [orderSearch, setOrderSearch] = useState("");
  const [toast, setToast] = useState<string>("");

  const [autoRefresh, setAutoRefresh] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const knownOrderIdsRef = useRef<Set<string> | null>(null);

  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [editingDishId, setEditingDishId] = useState<string | null>(null);
  const [dishForm, setDishForm] = useState<DishFormState>(EMPTY_FORM);
  const [dishSaving, setDishSaving] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [proofModalUrl, setProofModalUrl] = useState<string | null>(null);

  const [promoCodeInput, setPromoCodeInput] = useState("");
  const [promoPercentInput, setPromoPercentInput] = useState("10");
  const [promoMinInput, setPromoMinInput] = useState("500");
  const [promoBusy, setPromoBusy] = useState(false);

  const [newPinInput, setNewPinInput] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  const notify = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(""), 3500);
  };

  const playOrderChime = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [660, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.08, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.26);
      });
    } catch {
      // Ignore browser autoplay block before user interaction
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [ordersRes, menuRes, settingsRes, promosRes] = await Promise.all([
        fetch("/api/backend/orders", { cache: "no-store" }),
        fetch("/api/backend/menu", { cache: "no-store" }),
        fetch("/api/backend/settings", { cache: "no-store" }),
        fetch("/api/backend/promos", { cache: "no-store" }),
      ]);

      if (ordersRes.status === 401) {
        setAuthenticated(false);
        return;
      }

      if (ordersRes.ok) {
        const d = (await ordersRes.json()) as { orders: Order[] };
        const incoming = d.orders ?? [];
        if (knownOrderIdsRef.current !== null) {
          const newOrders = incoming.filter(
            (o) => !knownOrderIdsRef.current?.has(o.id)
          );
          if (newOrders.length > 0 && soundEnabled) {
            playOrderChime();
          }
        }
        knownOrderIdsRef.current = new Set(incoming.map((o) => o.id));
        setOrders(incoming);
      }

      if (menuRes.ok) {
        const d = (await menuRes.json()) as { menu: MenuItem[] };
        setMenu(d.menu ?? []);
      }

      if (settingsRes.ok) {
        const d = (await settingsRes.json()) as { settings: KitchenSettings };
        setSettings(d.settings);
      }

      if (promosRes.ok) {
        const d = (await promosRes.json()) as { promos: PromoCode[] };
        setPromos(d.promos ?? []);
      }

      setBackendOnline(true);
    } catch {
      setBackendOnline(false);
    }
  }, [playOrderChime, soundEnabled]);

  useEffect(() => {
    let cancelled = false;

    async function initSession() {
      try {
        const res = await fetch("/api/auth", { cache: "no-store" });
        const data = (await res.json()) as {
          authenticated?: boolean;
          backendOnline?: boolean;
          database?: string;
          apiOrigin?: string;
        };
        if (cancelled) return;

        setBackendOnline(Boolean(data.backendOnline));
        setDatabaseMode(data.database ?? "unknown");
        if (data.apiOrigin) setApiOrigin(data.apiOrigin);

        if (data.authenticated) {
          setAuthenticated(true);
          await loadData();
        } else {
          setAuthenticated(false);
        }
      } catch {
        if (!cancelled) setBackendOnline(false);
      } finally {
        if (!cancelled) setCheckingAuth(false);
      }
    }

    void initSession();
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  useEffect(() => {
    if (!authenticated || !autoRefresh) return;
    const timer = setInterval(() => {
      void loadData();
    }, 15000);
    return () => clearInterval(timer);
  }, [authenticated, autoRefresh, loadData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setLoginBusy(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        error?: string;
      };
      if (!res.ok || !data.authenticated) {
        setLoginError(data.error || "Invalid PIN");
        return;
      }
      setAuthenticated(true);
      setPin("");
      await loadData();
    } catch {
      setLoginError("Could not reach Portal Auth API.");
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth", { method: "DELETE" });
    setAuthenticated(false);
    setOrders([]);
  };

  const updateStatus = async (orderId: string, status: OrderStatus) => {
    const res = await fetch(`/api/backend/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status } : o))
      );
      notify(`Order ${orderId} marked as ${status}`);
    }
  };

  const removeOrder = async (orderId: string) => {
    if (!window.confirm(`Delete order ${orderId}?`)) return;
    const res = await fetch(`/api/backend/orders/${orderId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setOrders((prev) => prev.filter((o) => o.id !== orderId));
      notify(`Deleted ${orderId}`);
    }
  };

  const exportCsv = () => {
    const headers = [
      "Order ID",
      "Date",
      "Customer",
      "Phone",
      "Type",
      "Status",
      "Payment",
      "Promo",
      "Subtotal",
      "Discount",
      "Delivery Fee",
      "Total",
      "Items",
      "Address",
    ];
    const escape = (val: string | number | undefined) =>
      `"${String(val ?? "").replaceAll('"', '""')}"`;

    const rows = orders.map((o) =>
      [
        o.id,
        new Date(o.createdAt).toLocaleString(),
        o.customerName,
        o.phone,
        o.orderType,
        o.status,
        o.paymentMethod ?? "Cash on Delivery",
        o.promoCode ?? "",
        o.subtotal,
        o.discountAmount ?? 0,
        o.deliveryFee,
        o.total,
        o.items.map((i) => `${i.quantity}x ${i.name}`).join("; "),
        o.address,
      ]
        .map(escape)
        .join(",")
    );

    const csv = [headers.map(escape).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `maa-beta-kitchen-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    notify("Orders exported to CSV.");
  };

  const handleImageFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError("");
    setImageUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/backend/upload", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setUploadError(data.error || "Could not upload image.");
        return;
      }

      setDishForm((prev) => ({ ...prev, image: data.url! }));
      notify("Dish photo uploaded to kitchen server!");
    } catch {
      setUploadError("Upload failed. Please check backend connection.");
    } finally {
      setImageUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const openAddDish = () => {
    setEditingDishId(null);
    setDishForm(EMPTY_FORM);
    setUploadError("");
    setDishModalOpen(true);
  };

  const openEditDish = (item: MenuItem) => {
    setEditingDishId(item.id);
    setUploadError("");
    setDishForm({
      name: item.name,
      category: item.category,
      price: String(item.price),
      priceLabel: item.priceLabel ?? "",
      servingSize: item.servingSize,
      prepTimeMins: String(item.prepTimeMins),
      spiceLevel: item.spiceLevel,
      image: item.image,
      description: item.description,
      isVeg: item.isVeg,
      isSignature: item.isSignature,
      isAvailable: item.isAvailable,
      isComingSoon: Boolean(item.isComingSoon),
    });
    setDishModalOpen(true);
  };

  const saveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    setDishSaving(true);
    try {
      const numericPrice = Number(dishForm.price) || 0;
      const payload = {
        name: dishForm.name,
        category: dishForm.category,
        price: numericPrice,
        priceLabel:
          dishForm.priceLabel.trim() ||
          (dishForm.isComingSoon ? "Rs. ?" : `Rs. ${numericPrice}`),
        servingSize: dishForm.servingSize,
        prepTimeMins: Number(dishForm.prepTimeMins) || 25,
        spiceLevel: dishForm.spiceLevel,
        image: dishForm.image,
        description: dishForm.description,
        isVeg: dishForm.isVeg,
        isSignature: dishForm.isSignature,
        isAvailable: dishForm.isAvailable,
        isComingSoon: dishForm.isComingSoon,
      };
      const res = editingDishId
        ? await fetch(`/api/backend/menu/${editingDishId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/backend/menu", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

      const data = (await res.json()) as { item?: MenuItem; error?: string };
      if (!res.ok || !data.item) {
        notify(data.error || "Could not save dish");
        return;
      }

      if (editingDishId) {
        setMenu((prev) =>
          prev.map((m) => (m.id === editingDishId ? data.item! : m))
        );
        notify(`Updated "${data.item.name}"`);
      } else {
        setMenu((prev) => [data.item!, ...prev]);
        notify(`Added "${data.item.name}" to menu`);
      }
      setDishModalOpen(false);
    } finally {
      setDishSaving(false);
    }
  };

  const toggleDishAvailable = async (item: MenuItem) => {
    const res = await fetch(`/api/backend/menu/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isAvailable: !item.isAvailable }),
    });
    if (res.ok) {
      setMenu((prev) =>
        prev.map((m) =>
          m.id === item.id ? { ...m, isAvailable: !item.isAvailable } : m
        )
      );
      notify(`${item.name}: ${!item.isAvailable ? "In Stock" : "Sold Out"}`);
    }
  };

  const deleteDish = async (item: MenuItem) => {
    if (!window.confirm(`Remove "${item.name}" from menu?`)) return;
    const res = await fetch(`/api/backend/menu/${item.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setMenu((prev) => prev.filter((m) => m.id !== item.id));
      notify(`Deleted "${item.name}"`);
    }
  };

  const createPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setPromoBusy(true);
    try {
      const res = await fetch("/api/backend/promos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: promoCodeInput,
          discountPercent: Number(promoPercentInput),
          minOrderAmount: Number(promoMinInput) || 0,
          isActive: true,
        }),
      });
      const data = (await res.json()) as { promo?: PromoCode; error?: string };
      if (!res.ok || !data.promo) {
        notify(data.error || "Could not create promo code");
        return;
      }
      setPromos((prev) => [data.promo!, ...prev]);
      setPromoCodeInput("");
      notify(`Created promo ${data.promo.code} (${data.promo.discountPercent}% off)`);
    } finally {
      setPromoBusy(false);
    }
  };

  const togglePromoActive = async (promo: PromoCode) => {
    const res = await fetch(`/api/backend/promos/${promo.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !promo.isActive }),
    });
    if (res.ok) {
      setPromos((prev) =>
        prev.map((p) =>
          p.id === promo.id ? { ...p, isActive: !promo.isActive } : p
        )
      );
      notify(
        `${promo.code} is now ${!promo.isActive ? "Active" : "Paused"}`
      );
    }
  };

  const removePromo = async (promo: PromoCode) => {
    if (!window.confirm(`Delete promo code ${promo.code}?`)) return;
    const res = await fetch(`/api/backend/promos/${promo.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setPromos((prev) => prev.filter((p) => p.id !== promo.id));
      notify(`Deleted ${promo.code}`);
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    try {
      const payload: Partial<KitchenSettings> & { adminPin?: string } = {
        ...settings,
      };
      if (newPinInput.trim().length >= 4) {
        payload.adminPin = newPinInput.trim();
      }
      const res = await fetch("/api/backend/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { settings?: KitchenSettings };
      if (res.ok && data.settings) {
        setSettings(data.settings);
        setNewPinInput("");
        notify("Kitchen & payment settings saved!");
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const currency = settings?.currencySymbol || "Rs.";

  const stats = useMemo(() => {
    const nonCancelled = orders.filter((o) => o.status !== "Cancelled");
    const revenue = nonCancelled.reduce((sum, o) => sum + o.total, 0);
    const activeOrders = orders.filter(
      (o) =>
        o.status === "Pending" ||
        o.status === "Preparing" ||
        o.status === "Out for Delivery"
    ).length;
    const deliveredOrders = orders.filter((o) => o.status === "Delivered").length;
    return {
      totalOrders: orders.length,
      activeOrders,
      deliveredOrders,
      revenue,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      const statusOk = statusFilter === "All" || o.status === statusFilter;
      const searchOk =
        !q ||
        o.id.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q) ||
        o.address.toLowerCase().includes(q);
      return statusOk && searchOk;
    });
  }, [orders, statusFilter, orderSearch]);

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fdf9f2] px-4">
        <div className="rounded-3xl border border-[#e7d8c0] bg-white px-8 py-6 text-center shadow-sm">
          <img
            src="/images/logo.jpg"
            alt="Maa Beta Kitchen Logo"
            className="mx-auto mb-3 h-14 w-14 rounded-2xl object-contain"
          />
          <p className="text-sm font-bold text-[#23150b]">
            Connecting to Maa Beta Kitchen API...
          </p>
          <p className="mt-1 text-xs text-[#7c695d]">{apiOrigin}</p>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#fdf9f2] px-4 py-12">
        <div className="w-full max-w-md rounded-3xl border border-[#e7d8c0] bg-white p-8 shadow-sm">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-[#e7d8c0] bg-[#fdf9f2]">
            <img
              src="/images/logo.jpg"
              alt="Maa Beta Kitchen"
              className="h-14 w-14 object-contain"
            />
          </div>

          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fdf3d7] px-3 py-1 text-[11px] font-bold text-[#9e5e0d]">
              <LockIcon className="h-3.5 w-3.5" />
              Separate Admin Operations Portal
            </span>
            <h1 className="mt-3 font-serif text-2xl font-bold text-[#23150b]">
              Maa Beta Kitchen Admin
            </h1>
            <p className="mt-1 text-xs text-[#6f5d52]">
              Connected via API to{" "}
              <span className="font-mono font-bold text-[#23150b]">
                {apiOrigin}
              </span>
            </p>
          </div>

          <div className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-[#e7d8c0] bg-[#fdf9f2] px-3 py-2 text-xs">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                backendOnline ? "bg-emerald-500" : "bg-red-500"
              }`}
            />
            <span className="font-semibold text-[#23150b]">
              {backendOnline
                ? `Customer API Online (${databaseMode.toUpperCase()})`
                : "Customer API Offline — Start port 3000"}
            </span>
          </div>

          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#4d3e35]">
                Kitchen Admin PIN
              </label>
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Enter kitchen PIN (default: admin123)"
                className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-4 py-3 text-sm font-medium outline-none focus:border-[#c87e1a]"
                autoFocus
              />
            </div>

            {loginError && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loginBusy || !pin.trim()}
              className="w-full rounded-xl bg-[#23150b] py-3 text-sm font-bold text-[#f2be49] transition hover:bg-[#3a2414] disabled:opacity-60"
            >
              {loginBusy ? "Verifying via API..." : "Sign In to Admin Portal"}
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between border-t border-[#efe2d3] pt-4 text-[11px] text-[#7c695d]">
            <span>Default PIN: admin123</span>
            <a
              href={customerSiteUrl}
              target="_blank"
              rel="noreferrer"
              className="font-bold text-[#9e5e0d] hover:underline"
            >
              Open Storefront →
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fdf9f2] text-[#23150b]">
      <header className="sticky top-0 z-30 border-b border-[#e7d8c0] bg-[#23150b] text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <img
              src="/images/logo.jpg"
              alt="Maa Beta Kitchen"
              className="h-11 w-11 rounded-xl bg-white object-contain p-0.5"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-serif text-lg font-bold text-[#f2be49] sm:text-xl">
                  Maa Beta Kitchen Admin
                </h1>
                <span className="hidden items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-[#f2be49] sm:inline-flex">
                  <ShieldCheckIcon className="h-3 w-3" />
                  Standalone Portal (:3001)
                </span>
              </div>
              <p className="text-[11px] text-[#e7d8c0]">
                API Connected → {apiOrigin} ·{" "}
                <span className="font-bold text-emerald-300">
                  {backendOnline ? `${databaseMode.toUpperCase()} LIVE` : "OFFLINE"}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={customerSiteUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-[#f2be49]/40 bg-white/5 px-3 py-2 text-xs font-bold text-[#f2be49] transition hover:bg-white/15"
            >
              Live Storefront ↗
            </a>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/20"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              Sync Now
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-xl bg-[#c87e1a] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#9e5e0d]"
            >
              Lock Portal
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-2xl bg-[#23150b] px-4 py-3 text-xs font-bold text-[#f2be49] shadow-xl">
            <CheckCircleIcon className="h-4 w-4 text-emerald-400" />
            {toast}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#e7d8c0] bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-[#7c695d]">Total Orders</p>
            <p className="mt-1 font-serif text-2xl font-bold text-[#23150b]">
              {stats.totalOrders}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm">
            <p className="text-xs font-semibold text-amber-800">
              Active Kitchen Queue
            </p>
            <p className="mt-1 font-serif text-2xl font-bold text-amber-900">
              {stats.activeOrders}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm">
            <p className="text-xs font-semibold text-emerald-800">Delivered</p>
            <p className="mt-1 font-serif text-2xl font-bold text-emerald-900">
              {stats.deliveredOrders}
            </p>
          </div>
          <div className="rounded-2xl border border-[#e7d8c0] bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-[#7c695d]">Gross Revenue</p>
            <p className="mt-1 font-serif text-2xl font-bold text-[#9e5e0d]">
              {currency} {stats.revenue.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e7d8c0] bg-white p-2 shadow-sm">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: "orders", label: `Orders & Inquiries (${orders.length})` },
                { key: "menu", label: `Menu & Prices (${menu.length})` },
                { key: "promos", label: `Promo Codes (${promos.length})` },
                { key: "settings", label: "Kitchen & Payments" },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                  tab === item.key
                    ? "bg-[#23150b] text-[#f2be49]"
                    : "text-[#5c4b41] hover:bg-[#fdf9f2]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 px-2 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#5c4b41]">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="accent-[#c87e1a]"
              />
              Auto-sync (15s)
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#5c4b41]">
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(e) => setSoundEnabled(e.target.checked)}
                className="accent-[#c87e1a]"
              />
              Order chime
            </label>
          </div>
        </div>

        {tab === "orders" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {["All", ...STATUS_OPTIONS].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                      statusFilter === st
                        ? "border-[#c87e1a] bg-[#c87e1a] text-white"
                        : "border-[#e7d8c0] bg-white text-[#5c4b41] hover:border-[#c87e1a]"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <SearchIcon className="absolute left-3 top-2.5 h-4 w-4 text-[#8c7a6e]" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search ID, name, phone..."
                    className="rounded-xl border border-[#e7d8c0] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#c87e1a]"
                  />
                </div>
                <button
                  type="button"
                  onClick={exportCsv}
                  className="rounded-xl border border-[#d8c8b6] bg-white px-3.5 py-2 text-xs font-bold text-[#23150b] hover:border-[#c87e1a]"
                >
                  Export CSV
                </button>
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="rounded-3xl border border-[#e7d8c0] bg-white p-12 text-center">
                <ChefHatIcon className="mx-auto h-10 w-10 text-[#c87e1a]" />
                <p className="mt-2 font-serif text-lg font-bold text-[#23150b]">
                  No matching orders found
                </p>
                <p className="text-xs text-[#7c695d]">
                  New customer orders placed on the storefront appear here live.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-3xl border border-[#e7d8c0] bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#f4eae0] pb-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-extrabold text-[#23150b]">
                            {order.id}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${STATUS_BADGE[order.status]}`}
                          >
                            {order.status}
                          </span>
                          <span className="rounded-full bg-[#fdf9f2] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#9e5e0d]">
                            {order.orderType}
                          </span>
                          {order.paymentMethod && (
                            <span className="rounded-full bg-[#f4eae0] px-2.5 py-0.5 text-[11px] font-semibold text-[#5c4b41]">
                              {order.paymentMethod}
                            </span>
                          )}
                          {order.promoCode && (
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                              Promo: {order.promoCode} (-{currency}{" "}
                              {order.discountAmount ?? 0})
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-sm font-bold text-[#23150b]">
                          {order.customerName} ·{" "}
                          <span className="font-mono text-[#5c4b41]">
                            {order.phone}
                          </span>
                        </p>
                        <p className="text-xs text-[#6f5d52]">
                          {order.address} · Slot: {order.deliverySlot} ·{" "}
                          {new Date(order.createdAt).toLocaleString()}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="font-serif text-xl font-extrabold text-[#9e5e0d]">
                          {currency} {order.total.toLocaleString()}
                        </p>
                        {order.deliveryFee > 0 ? (
                          <p className="text-[11px] text-[#7c695d]">
                            Incl. {currency} {order.deliveryFee} delivery
                          </p>
                        ) : (
                          <p className="text-[11px] text-emerald-700">
                            Free delivery
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                      <div className="space-y-1">
                        {order.items.map((item, idx) => (
                          <p key={idx} className="text-xs font-medium text-[#3d2b1f]">
                            <span className="font-bold text-[#9e5e0d]">
                              {item.quantity}x
                            </span>{" "}
                            {item.name} — {currency}{" "}
                            {(item.price * item.quantity).toLocaleString()}
                          </p>
                        ))}
                        {order.notes && (
                          <p className="mt-1.5 rounded-lg bg-[#fdf9f2] px-2.5 py-1 text-xs text-[#6f5d52]">
                            Note: {order.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={order.status}
                          onChange={(e) =>
                            void updateStatus(
                              order.id,
                              e.target.value as OrderStatus
                            )
                          }
                          className="rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2 text-xs font-bold text-[#23150b] outline-none focus:border-[#c87e1a]"
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>

                        {order.paymentProofUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setProofModalUrl(
                                resolveMediaUrl(order.paymentProofUrl!)
                              )
                            }
                            className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                          >
                            View Payment Proof
                          </button>
                        )}

                        <Link
                          href={`/receipt/${order.id}`}
                          className="rounded-xl border border-[#d8c8b6] bg-white px-3 py-2 text-xs font-bold text-[#23150b] hover:border-[#c87e1a]"
                        >
                          Print Slip
                        </Link>

                        <a
                          href={`https://wa.me/${order.phone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(
                            `Assalam-o-Alaikum ${order.customerName}! Update on your Maa Beta Kitchen order ${order.id}: Status is now "${order.status}".`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <WhatsAppIcon className="h-3.5 w-3.5" />
                          WhatsApp
                        </a>

                        <button
                          type="button"
                          onClick={() => void removeOrder(order.id)}
                          className="rounded-xl border border-red-200 p-2 text-red-600 hover:bg-red-50"
                          title="Delete Order"
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === "menu" && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#23150b]">
                  Kitchen Menu &amp; Pricing
                </h2>
                <p className="text-xs text-[#6f5d52]">
                  Changes sync instantly to the customer storefront via backend API.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddDish}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#c87e1a] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#9e5e0d]"
              >
                <PlusIcon className="h-4 w-4" />
                Add New Dish
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {menu.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-col overflow-hidden rounded-3xl border bg-white shadow-sm ${
                    item.isAvailable
                      ? "border-[#e7d8c0]"
                      : "border-red-200 opacity-75"
                  }`}
                >
                  <div className="relative h-40 w-full bg-[#fdf9f2]">
                    <img
                      src={resolveMediaUrl(item.image)}
                      alt={item.name}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute left-3 top-3 rounded-full bg-[#23150b]/85 px-2.5 py-1 text-[10px] font-bold text-[#f2be49]">
                      {item.category}
                    </span>
                    {item.isSignature && (
                      <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#c87e1a] px-2.5 py-1 text-[10px] font-bold text-white">
                        <FlameIcon className="h-3 w-3" />
                        Signature
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-serif text-base font-bold text-[#23150b]">
                          {item.name}
                        </h3>
                        <span className="shrink-0 font-bold text-[#9e5e0d]">
                          {item.priceLabel || `${currency} ${item.price}`}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-[#6f5d52]">
                        {item.description}
                      </p>
                      <p className="mt-2 text-[11px] font-semibold text-[#8c7a6e]">
                        {item.servingSize} · {item.prepTimeMins} mins · Spice:{" "}
                        {item.spiceLevel}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center gap-2 border-t border-[#f4eae0] pt-3">
                      <button
                        type="button"
                        onClick={() => void toggleDishAvailable(item)}
                        className={`flex-1 rounded-xl py-2 text-xs font-bold transition ${
                          item.isAvailable
                            ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "bg-red-50 text-red-700 hover:bg-red-100"
                        }`}
                      >
                        {item.isAvailable ? "In Stock" : "Sold Out"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditDish(item)}
                        className="rounded-xl border border-[#d8c8b6] px-3 py-2 text-xs font-bold text-[#23150b] hover:border-[#c87e1a]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteDish(item)}
                        className="rounded-xl border border-red-200 p-2 text-red-600 hover:bg-red-50"
                        title="Delete Dish"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === "promos" && (
          <section className="grid gap-6 lg:grid-cols-3">
            <form
              onSubmit={createPromo}
              className="h-fit space-y-4 rounded-3xl border border-[#e7d8c0] bg-white p-6 shadow-sm"
            >
              <div className="flex items-center gap-2">
                <TagIcon className="h-5 w-5 text-[#c87e1a]" />
                <h2 className="font-serif text-lg font-bold text-[#23150b]">
                  Create Promo Code
                </h2>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                  Promo Code
                </label>
                <input
                  type="text"
                  required
                  value={promoCodeInput}
                  onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                  placeholder="E.g. EID20"
                  className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3.5 py-2.5 font-mono text-sm uppercase outline-none focus:border-[#c87e1a]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                    Discount (%)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    required
                    value={promoPercentInput}
                    onChange={(e) => setPromoPercentInput(e.target.value)}
                    className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3.5 py-2.5 text-sm outline-none focus:border-[#c87e1a]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                    Min Order ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={promoMinInput}
                    onChange={(e) => setPromoMinInput(e.target.value)}
                    className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3.5 py-2.5 text-sm outline-none focus:border-[#c87e1a]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={promoBusy}
                className="w-full rounded-xl bg-[#23150b] py-3 text-xs font-bold text-[#f2be49] hover:bg-[#3a2414] disabled:opacity-60"
              >
                {promoBusy ? "Creating..." : "Create Promo Code"}
              </button>
            </form>

            <div className="space-y-3 lg:col-span-2">
              {promos.map((promo) => (
                <div
                  key={promo.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e7d8c0] bg-white p-4 shadow-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[#fdf3d7] px-2.5 py-1 font-mono text-sm font-extrabold text-[#9e5e0d]">
                        {promo.code}
                      </span>
                      <span className="text-sm font-bold text-[#23150b]">
                        {promo.discountPercent}% OFF
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#6f5d52]">
                      Minimum order: {currency} {promo.minOrderAmount}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void togglePromoActive(promo)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                        promo.isActive
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {promo.isActive ? "Active" : "Paused"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void removePromo(promo)}
                      className="rounded-xl border border-red-200 p-2 text-red-600 hover:bg-red-50"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === "settings" && settings && (
          <form
            onSubmit={saveSettings}
            className="space-y-6 rounded-3xl border border-[#e7d8c0] bg-white p-6 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#f4eae0] pb-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#23150b]">
                  Kitchen, Payment &amp; Delivery Settings
                </h2>
                <p className="text-xs text-[#6f5d52]">
                  Updates apply directly on Maa Beta Kitchen checkout and storefront.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#e7d8c0] bg-[#fdf9f2] px-4 py-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={settings.isOpen}
                  onChange={(e) =>
                    setSettings({ ...settings, isOpen: e.target.checked })
                  }
                  className="accent-emerald-600"
                />
                {settings.isOpen ? "Kitchen OPEN" : "Kitchen CLOSED"}
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                  Kitchen Name
                </label>
                <input
                  type="text"
                  value={settings.kitchenName}
                  onChange={(e) =>
                    setSettings({ ...settings, kitchenName: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                  Phone Display
                </label>
                <input
                  type="text"
                  value={settings.phone}
                  onChange={(e) =>
                    setSettings({ ...settings, phone: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                  WhatsApp Digits (923...)
                </label>
                <input
                  type="text"
                  value={settings.whatsappNumber}
                  onChange={(e) =>
                    setSettings({ ...settings, whatsappNumber: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                  Contact Email
                </label>
                <input
                  type="email"
                  value={settings.email}
                  onChange={(e) =>
                    setSettings({ ...settings, email: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                  Opening Hours
                </label>
                <input
                  type="text"
                  value={settings.openingHours}
                  onChange={(e) =>
                    setSettings({ ...settings, openingHours: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                  Social Handle
                </label>
                <input
                  type="text"
                  value={settings.socialHandle}
                  onChange={(e) =>
                    setSettings({ ...settings, socialHandle: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                  Delivery Fee ({currency})
                </label>
                <input
                  type="number"
                  value={settings.deliveryFee}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      deliveryFee: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                  Free Delivery Threshold ({currency})
                </label>
                <input
                  type="number"
                  value={settings.freeDeliveryThreshold}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      freeDeliveryThreshold: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                  Change Admin PIN (optional, 4+ chars)
                </label>
                <input
                  type="password"
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value)}
                  placeholder="Leave blank to keep current PIN"
                  className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="border-t border-[#f4eae0] pt-4">
              <h3 className="mb-3 font-serif text-base font-bold text-[#23150b]">
                Payment Receiving Accounts (Shown at Checkout)
              </h3>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                    JazzCash Number
                  </label>
                  <input
                    type="text"
                    value={settings.jazzcashNumber}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        jazzcashNumber: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                    EasyPaisa Number
                  </label>
                  <input
                    type="text"
                    value={settings.easypaisaNumber}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        easypaisaNumber: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                    Bank Account Title
                  </label>
                  <input
                    type="text"
                    value={settings.bankTitle}
                    onChange={(e) =>
                      setSettings({ ...settings, bankTitle: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                    Bank Account / IBAN
                  </label>
                  <input
                    type="text"
                    value={settings.bankAccountNumber}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        bankAccountNumber: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="rounded-xl bg-[#c87e1a] px-6 py-3 text-xs font-bold text-white shadow-sm hover:bg-[#9e5e0d] disabled:opacity-60"
              >
                {savingSettings ? "Saving via API..." : "Save Kitchen Settings"}
              </button>
            </div>
          </form>
        )}
      </main>

      {dishModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#e7d8c0] bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-[#23150b]">
                {editingDishId ? "Edit Dish" : "Add New Dish"}
              </h3>
              <button
                type="button"
                onClick={() => setDishModalOpen(false)}
                className="rounded-lg px-2.5 py-1 text-sm font-bold text-[#7c695d] hover:bg-[#fdf9f2]"
              >
                ✕
              </button>
            </div>

            <form onSubmit={saveDish} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                    Dish Name
                  </label>
                  <input
                    type="text"
                    required
                    value={dishForm.name}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, name: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                    Category
                  </label>
                  <select
                    value={dishForm.category}
                    onChange={(e) =>
                      setDishForm({
                        ...dishForm,
                        category: e.target.value as MenuCategory,
                      })
                    }
                    className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                    Price ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    required={!dishForm.isComingSoon}
                    value={dishForm.price}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, price: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                    Serving Size
                  </label>
                  <input
                    type="text"
                    required
                    value={dishForm.servingSize}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, servingSize: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                    Prep Time (mins)
                  </label>
                  <input
                    type="number"
                    min={5}
                    required
                    value={dishForm.prepTimeMins}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, prepTimeMins: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                    Spice Level
                  </label>
                  <select
                    value={dishForm.spiceLevel}
                    onChange={(e) =>
                      setDishForm({
                        ...dishForm,
                        spiceLevel: e.target.value as SpiceLevel,
                      })
                    }
                    className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2.5 text-sm"
                  >
                    {SPICE_LEVELS.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                  Dish Image (Upload from Device or Paste Path)
                </label>
                <div className="flex items-center gap-3">
                  <img
                    src={resolveMediaUrl(dishForm.image)}
                    alt="Preview"
                    className="h-14 w-14 rounded-xl border border-[#e7d8c0] object-cover"
                  />
                  <div className="flex-1 space-y-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImageFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={imageUploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#c87e1a] bg-[#fdf3d7] px-3 py-1.5 text-xs font-bold text-[#9e5e0d]"
                    >
                      <UploadIcon className="h-3.5 w-3.5" />
                      {imageUploading ? "Uploading to API..." : "Upload Photo"}
                    </button>
                    <input
                      type="text"
                      value={dishForm.image}
                      onChange={(e) =>
                        setDishForm({ ...dishForm, image: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
                {uploadError && (
                  <p className="mt-1 text-xs font-semibold text-red-600">
                    {uploadError}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#4d3e35]">
                  Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={dishForm.description}
                  onChange={(e) =>
                    setDishForm({ ...dishForm, description: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#d8c8b6] bg-[#fdf9f2] px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={dishForm.isSignature}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, isSignature: e.target.checked })
                    }
                    className="accent-[#c87e1a]"
                  />
                  Signature Dish
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={dishForm.isVeg}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, isVeg: e.target.checked })
                    }
                    className="accent-emerald-600"
                  />
                  Vegetarian
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={dishForm.isAvailable}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, isAvailable: e.target.checked })
                    }
                    className="accent-emerald-600"
                  />
                  Available In Stock
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={dishForm.isComingSoon}
                    onChange={(e) =>
                      setDishForm({
                        ...dishForm,
                        isComingSoon: e.target.checked,
                      })
                    }
                    className="accent-amber-600"
                  />
                  Coming Soon
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDishModalOpen(false)}
                  className="rounded-xl border border-[#d8c8b6] px-4 py-2.5 text-xs font-bold text-[#5c4b41]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={dishSaving}
                  className="rounded-xl bg-[#23150b] px-5 py-2.5 text-xs font-bold text-[#f2be49] disabled:opacity-60"
                >
                  {dishSaving ? "Saving..." : "Save Dish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {proofModalUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setProofModalUrl(null)}
        >
          <div
            className="max-w-lg rounded-3xl bg-white p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-serif text-base font-bold text-[#23150b]">
                Customer Payment Screenshot
              </h3>
              <button
                type="button"
                onClick={() => setProofModalUrl(null)}
                className="rounded-lg px-2 py-1 text-sm font-bold text-[#7c695d]"
              >
                ✕
              </button>
            </div>
            <img
              src={proofModalUrl}
              alt="Payment Proof"
              className="max-h-[75vh] w-full rounded-2xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
