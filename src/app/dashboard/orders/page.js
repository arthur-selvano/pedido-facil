"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PrintReceiptModal from "@/app/components/PrintReceiptModal";
import PdvOrderModal from "@/app/components/PdvOrderModal";
import CashClosingModal from "@/app/components/CashClosingModal";
import {
  loadPrinterPrefs,
  savePrinterPrefs,
  printThermalReceipt,
} from "@/lib/thermalPrint";
import {
  loadSoundPreference,
  saveSoundPreference,
  playNewOrderChime,
} from "@/lib/soundAlert";

const STATUS_CONFIG = {
  pending: {
    label: "Pendente",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
    barClass: "bg-amber-400",
  },
  preparing: {
    label: "Em Preparo",
    badgeClass: "bg-orange-100 text-orange-800 border-orange-300",
    barClass: "bg-orange-500",
  },
  out_for_delivery: {
    label: "Saiu p/ Entrega",
    badgeClass: "bg-zinc-900 text-white border-zinc-900",
    barClass: "bg-zinc-900",
  },
  delivered: {
    label: "Concluído",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
    barClass: "bg-emerald-500",
  },
  canceled: {
    label: "Cancelado",
    badgeClass: "bg-red-100 text-red-700 border-red-300",
    barClass: "bg-red-500",
  },
};

function formatPayment(method) {
  const map = {
    online: "Online (Mercado Pago)",
    pix: "PIX",
    credit_card: "Cartão de Crédito",
    debit_card: "Cartão de Débito",
    card: "Cartão",
    cash: "Dinheiro",
    money: "Dinheiro",
  };
  return map[method] || method;
}

const PAYMENT_STATUS_BADGE = {
  paid: {
    label: "Pago Online ✓",
    className: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
  pending: {
    label: "Aguardando Pagamento",
    className: "bg-amber-100 text-amber-800 border-amber-300",
  },
  failed: {
    label: "Pagamento Recusado",
    className: "bg-red-100 text-red-700 border-red-300",
  },
  refunded: {
    label: "Reembolsado",
    className: "bg-stone-200 text-zinc-700 border-stone-300",
  },
};

function formatPrice(value) {
  return Number(value || 0)
    .toFixed(2)
    .replace(".", ",");
}

async function requestOrders() {
  const response = await fetch("/api/orders");

  if (response.status === 401) {
    return { unauthorized: true };
  }

  if (!response.ok) {
    return { error: "Não foi possível carregar os pedidos." };
  }

  const data = await response.json();
  return { orders: data.orders || [], store: data.store || null };
}

export default function OrdersPage() {
  const router = useRouter();

  const [orders, setOrders] = useState([]);
  const [store, setStore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("active");
  const [updatingId, setUpdatingId] = useState(null);
  const [updatingPaymentId, setUpdatingPaymentId] = useState(null);
  const [error, setError] = useState("");
  const [printerPrefs, setPrinterPrefs] = useState(() => loadPrinterPrefs());
  const [soundEnabled, setSoundEnabled] = useState(() => loadSoundPreference());
  const [previewOrder, setPreviewOrder] = useState(null);
  const [isPdvOpen, setIsPdvOpen] = useState(false);
  const [isCashClosingOpen, setIsCashClosingOpen] = useState(false);
  const [newOrdersAlert, setNewOrdersAlert] = useState(0);
  const [sseConnected, setSseConnected] = useState(false);

  const knownOrderIdsRef = useRef(null);
  const soundEnabledRef = useRef(soundEnabled);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (newOrdersAlert > 0) {
      document.title = `(${newOrdersAlert}) Novo Pedido! — Pedido Fácil`;
    } else {
      document.title = "Gestão de Pedidos — Pedido Fácil";
    }
    return () => {
      document.title = "Pedido Fácil";
    };
  }, [newOrdersAlert]);

  function handleToggleSound() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    saveSoundPreference(next);
    if (next) {
      playNewOrderChime();
    }
  }

  function handleChangePrinterPrefs(nextPrefs) {
    setPrinterPrefs(nextPrefs);
    savePrinterPrefs(nextPrefs);
  }

  function handleQuickPrint(order) {
    printThermalReceipt({
      order,
      store,
      paperWidth: printerPrefs.paperWidth,
      copyMode: printerPrefs.copyMode,
    });
  }

  function handlePdvOrderCreated(newOrder, shouldPrint) {
    setOrders((prev) => [newOrder, ...prev]);
    if (knownOrderIdsRef.current) {
      knownOrderIdsRef.current.add(newOrder.id);
    }
    if (shouldPrint) {
      handleQuickPrint(newOrder);
    }
  }

  function syncIncomingOrders(incomingOrders) {
    if (knownOrderIdsRef.current === null) {
      knownOrderIdsRef.current = new Set(incomingOrders.map((o) => o.id));
      return;
    }

    const newlyArrivedPending = incomingOrders.filter(
      (o) => !knownOrderIdsRef.current.has(o.id) && o.status === "pending",
    );

    for (const o of incomingOrders) {
      knownOrderIdsRef.current.add(o.id);
    }

    if (newlyArrivedPending.length > 0) {
      setNewOrdersAlert((prev) => prev + newlyArrivedPending.length);
      if (soundEnabledRef.current) {
        playNewOrderChime();
      }
    }
  }

  async function fetchOrders() {
    try {
      const result = await requestOrders();

      if (result.unauthorized) {
        router.push("/login");
        return;
      }

      if (result.error) {
        setError(result.error);
        return;
      }

      syncIncomingOrders(result.orders);
      setOrders(result.orders);
      if (result.store) setStore(result.store);
      setError("");
    } catch (err) {
      console.error("Erro ao buscar pedidos:", err);
      setError("Erro de conexão ao atualizar pedidos.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let ignore = false;

    async function loadOrders() {
      try {
        const result = await requestOrders();
        if (ignore) return;

        if (result.unauthorized) {
          router.push("/login");
          return;
        }

        if (result.error) {
          setError(result.error);
          return;
        }

        syncIncomingOrders(result.orders);
        setOrders(result.orders);
        if (result.store) setStore(result.store);
        setError("");
      } catch (err) {
        if (!ignore) {
          console.error("Erro ao buscar pedidos:", err);
          setError("Erro de conexão ao atualizar pedidos.");
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadOrders();
    const interval = setInterval(loadOrders, 30000);

    let eventSource = null;
    if (typeof EventSource !== "undefined") {
      eventSource = new EventSource("/api/orders/stream");
      eventSource.addEventListener("connected", () => {
        if (!ignore) setSseConnected(true);
      });
      eventSource.addEventListener("order_event", () => {
        if (!ignore) loadOrders();
      });
      eventSource.onerror = () => {
        if (!ignore) setSseConnected(false);
      };
    }

    return () => {
      ignore = true;
      clearInterval(interval);
      if (eventSource) eventSource.close();
    };
  }, [router]);

  async function handleTogglePaymentStatus(order) {
    if (order.payment_method === "online") return;
    const nextPaymentStatus =
      order.payment_status === "paid" ? "unpaid" : "paid";
    setUpdatingPaymentId(order.id);
    try {
      const response = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_status: nextPaymentStatus }),
      });

      if (!response.ok) {
        const data = await response.json();
        alert(data.error || "Erro ao atualizar pagamento.");
        return;
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id ? { ...o, payment_status: nextPaymentStatus } : o,
        ),
      );
    } catch (err) {
      console.error("Erro ao alterar pagamento:", err);
      alert("Erro de conexão com o servidor.");
    } finally {
      setUpdatingPaymentId(null);
    }
  }

  async function handleStatusChange(orderId, newStatus) {
    setUpdatingId(orderId);
    try {
      const response = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!response.ok) {
        const data = await response.json();
        alert(data.error || "Erro ao atualizar status.");
        return;
      }

      const targetOrder = orders.find((o) => o.id === orderId);

      setOrders((prev) =>
        prev.map((order) =>
          order.id === orderId ? { ...order, status: newStatus } : order,
        ),
      );

      if (
        newStatus === "preparing" &&
        printerPrefs.autoPrintOnAccept &&
        targetOrder
      ) {
        handleQuickPrint({ ...targetOrder, status: newStatus });
      }
    } catch (err) {
      console.error("Erro ao alterar status:", err);
      alert("Erro de conexão com o servidor.");
    } finally {
      setUpdatingId(null);
    }
  }

  const activeStatuses = ["pending", "preparing", "out_for_delivery"];
  const activeOrders = orders.filter((o) => activeStatuses.includes(o.status));
  const finishedOrders = orders.filter(
    (o) => !activeStatuses.includes(o.status),
  );
  const displayedOrders = filter === "active" ? activeOrders : finishedOrders;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F5]">
        <div className="flex items-center gap-3 text-zinc-600 font-semibold text-sm">
          <span className="w-2.5 h-2.5 rounded-full bg-[#BC0202] animate-ping" />
          Carregando fila de pedidos...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F7F5]">
      <div className="h-1.5 bg-gradient-to-r from-[#BC0202] via-[#D90404] to-[#830000]" />

      <header className="bg-white/90 backdrop-blur-md border-b border-stone-200/80 px-4 sm:px-6 py-3.5 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo.png"
              alt="Logo Pedido Fácil"
              className="h-12 sm:h-14 w-auto object-contain shrink-0 mix-blend-multiply"
            />
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-black text-zinc-900 truncate tracking-tight">
                Gestão de Pedidos
              </h1>
              <p className="inline-flex items-center gap-1.5 text-xs text-zinc-500 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                {sseConnected
                  ? "Tempo real (SSE) conectado"
                  : "Atualização automática ativa"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPdvOpen(true)}
              className="px-3.5 sm:px-4 py-2 bg-gradient-to-b from-[#CF0606] to-[#A80000] hover:from-[#B00000] hover:to-[#830000] text-white text-xs sm:text-sm font-bold rounded-xl transition shadow-xs cursor-pointer"
            >
              + Novo Pedido (PDV)
            </button>
            <button
              type="button"
              onClick={() => setIsCashClosingOpen(true)}
              className="px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs sm:text-sm font-bold rounded-xl transition cursor-pointer"
            >
              Fechamento de Caixa
            </button>
            <button
              type="button"
              onClick={handleToggleSound}
              title={
                soundEnabled
                  ? "Alerta sonoro ativado (clique para silenciar)"
                  : "Alerta sonoro silenciado (clique para ativar)"
              }
              className={`px-3 py-2 text-xs sm:text-sm font-bold rounded-xl border transition cursor-pointer ${
                soundEnabled
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                  : "bg-stone-100 text-zinc-500 border-stone-200 hover:bg-stone-200"
              }`}
            >
              {soundEnabled ? "Som: ON" : "Som: OFF"}
            </button>
            <button
              onClick={fetchOrders}
              className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200/80 text-zinc-800 text-xs sm:text-sm font-bold rounded-xl border border-stone-200 transition cursor-pointer"
            >
              Atualizar
            </button>
            <Link
              href="/dashboard"
              className="px-3.5 py-2 bg-white hover:bg-stone-100 text-zinc-700 text-xs sm:text-sm font-bold rounded-xl border border-stone-200 transition"
            >
              Painel
            </Link>
          </div>
        </div>

        <div className="max-w-6xl mx-auto mt-3 pt-3 border-t border-stone-100 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <Link
            href="/dashboard"
            className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-zinc-600 hover:text-zinc-900 hover:bg-stone-100 transition whitespace-nowrap"
          >
            Visão Geral
          </Link>
          <Link
            href="/dashboard/orders"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-red-50 text-[#BC0202] border border-red-200 whitespace-nowrap"
          >
            Pedidos e Cozinha
            {activeOrders.length > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-black rounded-full bg-[#BC0202] text-white">
                {activeOrders.length}
              </span>
            )}
          </Link>
          <Link
            href="/dashboard/menu"
            className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-zinc-600 hover:text-zinc-900 hover:bg-stone-100 transition whitespace-nowrap"
          >
            Cardápio Digital
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {newOrdersAlert > 0 && (
          <div className="p-3.5 px-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
            <span className="text-sm font-extrabold">
              {newOrdersAlert === 1
                ? "Novo pedido recebido na fila!"
                : `${newOrdersAlert} novos pedidos recebidos na fila!`}
            </span>
            <button
              type="button"
              onClick={() => {
                setNewOrdersAlert(0);
                setFilter("active");
              }}
              className="px-3 py-1 rounded-lg bg-amber-900 hover:bg-amber-800 text-white text-xs font-bold transition cursor-pointer"
            >
              Ciente
            </button>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
            {error}
          </div>
        )}

        {/* Abas Segmentadas + Configuração Rápida de Impressão Térmica */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 bg-white rounded-2xl border border-stone-200/80 shadow-2xs">
            <button
              onClick={() => setFilter("active")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                filter === "active"
                  ? "bg-[#BC0202] text-white shadow-xs"
                  : "text-zinc-600 hover:text-zinc-900 hover:bg-stone-50"
              }`}
            >
              Em Andamento ({activeOrders.length})
            </button>

            <button
              onClick={() => setFilter("finished")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                filter === "finished"
                  ? "bg-[#BC0202] text-white shadow-xs"
                  : "text-zinc-600 hover:text-zinc-900 hover:bg-stone-50"
              }`}
            >
              Concluídos / Cancelados ({finishedOrders.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-white px-3.5 py-2 rounded-2xl border border-stone-200/80 shadow-2xs text-xs">
            <span className="font-extrabold text-zinc-700">Impressora:</span>

            <div className="inline-flex rounded-lg border border-stone-200 overflow-hidden">
              {["58mm", "80mm"].map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() =>
                    handleChangePrinterPrefs({
                      ...printerPrefs,
                      paperWidth: size,
                    })
                  }
                  className={`px-2.5 py-1 font-bold transition cursor-pointer ${
                    printerPrefs.paperWidth === size
                      ? "bg-zinc-900 text-white"
                      : "bg-white text-zinc-600 hover:bg-stone-100"
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>

            <select
              aria-label="Tipo de via para impressão"
              value={printerPrefs.copyMode}
              onChange={(e) =>
                handleChangePrinterPrefs({
                  ...printerPrefs,
                  copyMode: e.target.value,
                })
              }
              className="px-2.5 py-1 rounded-lg border border-stone-200 bg-stone-50 text-zinc-800 font-bold cursor-pointer focus:outline-none focus:border-[#BC0202]"
            >
              <option value="full">Via Completa</option>
              <option value="kitchen">Via Cozinha</option>
              <option value="both">Ambas (2 vias)</option>
            </select>

            <label className="inline-flex items-center gap-1.5 text-zinc-700 font-semibold cursor-pointer select-none pl-1">
              <input
                type="checkbox"
                checked={printerPrefs.autoPrintOnAccept}
                onChange={(e) =>
                  handleChangePrinterPrefs({
                    ...printerPrefs,
                    autoPrintOnAccept: e.target.checked,
                  })
                }
                className="w-3.5 h-3.5 accent-[#BC0202] rounded cursor-pointer"
              />
              Auto-imprimir ao aceitar
            </label>
          </div>
        </div>

        {displayedOrders.length === 0 ? (
          <div className="bg-white rounded-3xl shadow-2xs border border-stone-200/80 p-14 text-center">
            <p className="text-zinc-500 font-semibold text-sm sm:text-base">
              {filter === "active"
                ? "Nenhum pedido em andamento no momento."
                : "Nenhum pedido finalizado ou cancelado ainda."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayedOrders.map((order) => {
              const statusInfo = STATUS_CONFIG[order.status] || {
                label: order.status,
                badgeClass: "bg-stone-100 text-zinc-800 border-stone-300",
                barClass: "bg-stone-400",
              };
              const isUpdating = updatingId === order.id;
              const orderTime = order.created_at
                ? new Date(order.created_at).toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "";

              return (
                <div
                  key={order.id}
                  className="bg-white rounded-3xl shadow-2xs hover:shadow-md transition-shadow border border-stone-200/80 overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className={`h-1.5 ${statusInfo.barClass}`} />

                    <div className="p-5 space-y-4">
                      <div className="flex items-start justify-between gap-2 border-b border-stone-100 pb-3.5">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-lg font-black text-zinc-900 tracking-tight">
                              Pedido #{order.id}
                            </span>
                            {orderTime && (
                              <span className="text-xs text-zinc-400 font-semibold">
                                {orderTime}
                              </span>
                            )}
                          </div>
                          <span
                            className={`inline-block mt-1.5 px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide rounded-md border ${
                              order.delivery_type === "delivery"
                                ? "bg-zinc-100 text-zinc-800 border-zinc-200"
                                : order.delivery_type === "counter"
                                  ? "bg-red-50 text-[#830000] border-red-200"
                                  : "bg-stone-100 text-stone-700 border-stone-200"
                            }`}
                          >
                            {order.delivery_type === "delivery"
                              ? "ENTREGA"
                              : order.delivery_type === "counter"
                                ? "BALCÃO / MESA"
                                : "RETIRADA NO BALCÃO"}
                          </span>
                        </div>

                        <span
                          className={`px-2.5 py-1 text-xs font-bold rounded-xl border shrink-0 ${statusInfo.badgeClass}`}
                        >
                          {statusInfo.label}
                        </span>
                      </div>

                      <div className="text-sm space-y-1">
                        <p className="font-bold text-zinc-900">
                          {order.customer_name}
                        </p>
                        <p className="text-xs text-zinc-500 font-medium">
                          {order.customer_phone}
                        </p>
                        {order.delivery_type === "delivery" &&
                          order.address && (
                            <div className="text-zinc-700 bg-[#F8F7F5] p-3 rounded-xl border border-stone-200/80 mt-2 text-xs leading-relaxed">
                              <strong className="block text-zinc-900 mb-0.5">
                                Endereço de entrega
                                {order.neighborhood
                                  ? ` (${order.neighborhood})`
                                  : ""}
                                :
                              </strong>
                              {order.address}
                            </div>
                          )}
                      </div>

                      <div className="border-t border-stone-100 pt-3">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 mb-2">
                          Itens da Comanda
                        </p>
                        <ul className="space-y-1.5 text-sm">
                          {(order.items || []).map((item) => (
                            <li
                              key={item.id}
                              className="flex items-center justify-between gap-2 text-zinc-800"
                            >
                              <span className="min-w-0">
                                <strong className="text-[#BC0202]">
                                  {item.quantity}x
                                </strong>{" "}
                                {item.product_name}
                                {Array.isArray(item.addons) &&
                                  item.addons.length > 0 && (
                                    <span className="block text-[11px] text-zinc-500 pl-4">
                                      +{" "}
                                      {item.addons.map((a) => a.name).join(", ")}
                                    </span>
                                  )}
                              </span>
                              <span className="text-zinc-500 text-xs font-semibold shrink-0">
                                R${" "}
                                {formatPrice(
                                  Number(item.unit_price) *
                                    Number(item.quantity),
                                )}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {order.notes && (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs leading-relaxed">
                          <strong className="block mb-0.5">Observação:</strong>
                          {order.notes}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-3.5 border-t border-stone-100 bg-stone-50/50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-zinc-500">
                          Pagamento:{" "}
                          <strong className="text-zinc-800">
                            {formatPayment(order.payment_method)}
                          </strong>
                        </span>
                        {order.payment_status === "paid" ? (
                          <span className="px-2 py-0.5 text-[10px] font-extrabold rounded-md border bg-emerald-100 text-emerald-800 border-emerald-300">
                            {order.payment_method === "online"
                              ? "Pago Online ✓"
                              : "Pago ✓"}
                          </span>
                        ) : (
                          PAYMENT_STATUS_BADGE[order.payment_status] && (
                            <span
                              className={`px-2 py-0.5 text-[10px] font-extrabold rounded-md border ${PAYMENT_STATUS_BADGE[order.payment_status].className}`}
                            >
                              {PAYMENT_STATUS_BADGE[order.payment_status].label}
                            </span>
                          )
                        )}
                      </div>
                      <span className="text-base font-black text-zinc-900">
                        R$ {formatPrice(order.total)}
                      </span>
                    </div>

                    {Number(order.discount || 0) > 0 && (
                      <div className="px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
                        <span>
                          Cupom <strong>{order.coupon_code}</strong>
                        </span>
                        <span className="font-bold">
                          -R$ {formatPrice(order.discount)}
                        </span>
                      </div>
                    )}

                    {order.payment_method === "cash" &&
                      order.change_for !== null &&
                      order.change_for !== undefined && (
                        <div className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-center justify-between gap-2">
                          <span>
                            Troco p/{" "}
                            <strong>R$ {formatPrice(order.change_for)}</strong>
                          </span>
                          <span className="font-black text-emerald-800">
                            Levar R${" "}
                            {formatPrice(
                              Math.max(
                                0,
                                Number(order.change_for) - Number(order.total),
                              ),
                            )}
                          </span>
                        </div>
                      )}

                    {order.payment_method !== "online" &&
                      order.status !== "canceled" && (
                        <button
                          type="button"
                          disabled={updatingPaymentId === order.id}
                          onClick={() => handleTogglePaymentStatus(order)}
                          className={`w-full py-1.5 px-3 rounded-xl text-[11px] font-bold border transition cursor-pointer disabled:opacity-50 ${
                            order.payment_status === "paid"
                              ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200"
                              : "bg-white hover:bg-emerald-50 text-zinc-700 hover:text-emerald-800 border-stone-200 hover:border-emerald-300"
                          }`}
                        >
                          {updatingPaymentId === order.id
                            ? "Atualizando pagamento..."
                            : order.payment_status === "paid"
                              ? "Pagamento Confirmado ✓ (desfazer)"
                              : "Confirmar Pagamento Recebido"}
                        </button>
                      )}

                    {order.status === "pending" && (
                      <div className="flex gap-2">
                        <button
                          disabled={isUpdating}
                          onClick={() =>
                            handleStatusChange(order.id, "preparing")
                          }
                          className="flex-1 py-2.5 px-3 bg-gradient-to-b from-[#CF0606] to-[#A80000] hover:from-[#B00000] hover:to-[#830000] disabled:opacity-50 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-xs"
                        >
                          {isUpdating ? "Salvando..." : "Aceitar e Preparar"}
                        </button>
                        <button
                          disabled={isUpdating}
                          onClick={() =>
                            handleStatusChange(order.id, "canceled")
                          }
                          className="py-2.5 px-3 bg-white hover:bg-stone-100 disabled:opacity-50 text-zinc-700 text-xs font-bold rounded-xl border border-stone-200 transition cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    )}

                    {order.status === "preparing" && (
                      <button
                        disabled={isUpdating}
                        onClick={() =>
                          handleStatusChange(
                            order.id,
                            order.delivery_type === "delivery"
                              ? "out_for_delivery"
                              : "delivered",
                          )
                        }
                        className="w-full py-2.5 px-3 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                      >
                        {isUpdating
                          ? "Salvando..."
                          : order.delivery_type === "delivery"
                            ? "Saiu para Entrega"
                            : "Concluir Retirada"}
                      </button>
                    )}

                    {order.status === "out_for_delivery" && (
                      <button
                        disabled={isUpdating}
                        onClick={() =>
                          handleStatusChange(order.id, "delivered")
                        }
                        className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                      >
                        {isUpdating ? "Salvando..." : "Confirmar Entrega"}
                      </button>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleQuickPrint(order)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-white hover:bg-stone-100 text-zinc-800 text-xs font-bold rounded-xl border border-stone-200 transition cursor-pointer"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          className="w-3.5 h-3.5 text-zinc-600"
                          aria-hidden="true"
                        >
                          <path
                            fillRule="evenodd"
                            d="M5 2.75C5 1.784 5.784 1 6.75 1h6.5c.966 0 1.75.784 1.75 1.75v3.552c.377.046.752.097 1.126.153A2.212 2.212 0 0 1 18 8.653v4.097A2.25 2.25 0 0 1 15.75 15h-.241l.305 1.984c.117.76-.47 1.441-1.239 1.441H5.425c-.77 0-1.356-.681-1.239-1.441L4.491 15H4.25A2.25 2.25 0 0 1 2 12.75V8.653c0-1.082.775-2.034 1.874-2.198.374-.056.75-.107 1.126-.153V2.75Zm8.5 3.395a49.11 49.11 0 0 0-7 0V2.75a.25.25 0 0 1 .25-.25h6.5a.25.25 0 0 1 .25.25v3.395ZM6.292 13.5l-.55 3.575h8.516l-.55-3.575H6.292Z"
                            clipRule="evenodd"
                          />
                        </svg>
                        Imprimir Comanda
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewOrder(order)}
                        className="py-2 px-3 bg-white hover:bg-stone-100 text-zinc-600 hover:text-zinc-900 text-xs font-bold rounded-xl border border-stone-200 transition cursor-pointer"
                        title="Pré-visualizar comanda térmica"
                      >
                        Visualizar
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <PrintReceiptModal
        order={previewOrder}
        store={store}
        prefs={printerPrefs}
        onChangePrefs={handleChangePrinterPrefs}
        onClose={() => setPreviewOrder(null)}
      />

      <PdvOrderModal
        isOpen={isPdvOpen}
        store={store}
        onClose={() => setIsPdvOpen(false)}
        onOrderCreated={handlePdvOrderCreated}
      />

      <CashClosingModal
        isOpen={isCashClosingOpen}
        orders={orders}
        store={store}
        paperWidth={printerPrefs.paperWidth}
        onClose={() => setIsCashClosingOpen(false)}
      />
    </div>
  );
}
