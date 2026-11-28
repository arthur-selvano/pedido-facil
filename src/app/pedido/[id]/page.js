"use client";

import { useState, useEffect, use, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

const STEPS = [
  { id: "pending", label: "Pedido Recebido" },
  { id: "preparing", label: "Em Preparo" },
  { id: "out_for_delivery", label: "Saiu para Entrega" },
  { id: "delivered", label: "Concluído" },
];

function formatMoney(v) {
  return Number(v || 0)
    .toFixed(2)
    .replace(".", ",");
}

function TrackOrderContent({ params }) {
  const { id } = use(params);
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const res = await fetch(
          `/api/orders/track?order_id=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}`,
        );
        const json = await res.json();
        if (ignore) return;
        if (!res.ok) {
          setError(json.error || "Não foi possível carregar o pedido.");
          return;
        }
        setData(json);
        setError("");
      } catch {
        if (!ignore) setError("Erro de conexão ao consultar o pedido.");
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    load();
    const interval = setInterval(load, 10000);
    return () => {
      ignore = true;
      clearInterval(interval);
    };
  }, [id, token]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F5] text-sm font-semibold text-zinc-600">
        Carregando acompanhamento do pedido...
      </div>
    );
  }

  if (error || !data?.order) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F5] p-4">
        <div className="bg-white rounded-3xl border border-stone-200 p-6 max-w-md w-full text-center space-y-3">
          <h1 className="text-lg font-black text-zinc-900">
            Pedido não disponível
          </h1>
          <p className="text-sm text-zinc-500">
            {error || "Verifique o link recebido na confirmação do pedido."}
          </p>
          <Link
            href="/"
            className="inline-block px-4 py-2 bg-[#BC0202] text-white text-xs font-bold rounded-xl"
          >
            Voltar ao início
          </Link>
        </div>
      </div>
    );
  }

  const { order, store } = data;
  const visibleSteps =
    order.delivery_type === "delivery"
      ? STEPS
      : STEPS.filter((s) => s.id !== "out_for_delivery");
  const currentIdx = visibleSteps.findIndex((s) => s.id === order.status);

  return (
    <div className="min-h-screen bg-[#F8F7F5] pb-12">
      <div className="h-1.5 bg-gradient-to-r from-[#BC0202] via-[#D90404] to-[#830000]" />
      <main className="max-w-xl mx-auto px-4 py-8 space-y-5">
        <div className="bg-white rounded-3xl border border-stone-200/80 shadow-xs p-6 space-y-5">
          <div className="flex items-start justify-between gap-2 border-b border-stone-100 pb-4">
            <div>
              <p className="text-xs font-bold text-[#BC0202] uppercase">
                {store?.name || "Pedido Fácil"}
              </p>
              <h1 className="text-2xl font-black text-zinc-900 mt-0.5">
                Pedido #{order.id}
              </h1>
              <p className="text-xs text-zinc-500 mt-0.5">
                Atualiza automaticamente a cada 10s
              </p>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-stone-100 text-zinc-800 border border-stone-200">
              {order.delivery_type === "delivery" ? "Entrega" : "Retirada"}
            </span>
          </div>

          {order.status === "canceled" ? (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-bold">
              Este pedido foi cancelado.{" "}
              {store?.phone && `Dúvidas? Fale com a loja: ${store.phone}`}
            </div>
          ) : (
            <ol className="space-y-3">
              {visibleSteps.map((step, idx) => {
                const done = currentIdx >= idx;
                const active = currentIdx === idx;
                return (
                  <li key={step.id} className="flex items-center gap-3">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                        done
                          ? "bg-emerald-600 text-white"
                          : "bg-stone-100 text-zinc-400 border border-stone-200"
                      }`}
                    >
                      {done ? "✓" : idx + 1}
                    </span>
                    <span
                      className={`text-sm font-bold ${
                        active
                          ? "text-[#BC0202]"
                          : done
                            ? "text-zinc-900"
                            : "text-zinc-400"
                      }`}
                    >
                      {step.label}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="border-t border-stone-100 pt-4 space-y-2 text-sm">
            <p className="text-xs font-extrabold uppercase text-zinc-400">
              Resumo dos itens
            </p>
            {(order.items || []).map((item) => (
              <div
                key={item.id}
                className="flex justify-between gap-2 text-zinc-800"
              >
                <span>
                  <strong className="text-[#BC0202]">{item.quantity}x</strong>{" "}
                  {item.product_name}
                  {Array.isArray(item.addons) && item.addons.length > 0 && (
                    <span className="block text-xs text-zinc-500 pl-4">
                      + {item.addons.map((a) => a.name).join(", ")}
                    </span>
                  )}
                </span>
                <span className="font-bold">
                  R$ {formatMoney(item.unit_price * item.quantity)}
                </span>
              </div>
            ))}

            <div className="pt-3 border-t border-dashed border-stone-200 space-y-1 text-xs text-zinc-600">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>R$ {formatMoney(order.subtotal)}</span>
              </div>
              {order.delivery_fee > 0 && (
                <div className="flex justify-between">
                  <span>Taxa de entrega</span>
                  <span>R$ {formatMoney(order.delivery_fee)}</span>
                </div>
              )}
              {order.discount > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Desconto ({order.coupon_code})</span>
                  <span>-R$ {formatMoney(order.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-black text-zinc-900 pt-1">
                <span>Total</span>
                <span>R$ {formatMoney(order.total)}</span>
              </div>
            </div>
          </div>

          {store?.slug && (
            <Link
              href={`/${store.slug}`}
              className="block w-full py-2.5 text-center rounded-xl bg-stone-100 hover:bg-stone-200 text-zinc-800 text-xs font-bold transition"
            >
              Voltar ao cardápio de {store.name}
            </Link>
          )}
        </div>
      </main>
    </div>
  );
}

export default function TrackOrderPage({ params }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8F7F5] text-sm font-semibold text-zinc-600">
          Carregando acompanhamento do pedido...
        </div>
      }
    >
      <TrackOrderContent params={params} />
    </Suspense>
  );
}
