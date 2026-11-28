"use client";

import { useState, useEffect } from "react";

function formatMoney(value) {
  return Number(value || 0)
    .toFixed(2)
    .replace(".", ",");
}

export default function CouponsAndZonesConfig() {
  const [coupons, setCoupons] = useState([]);
  const [zones, setZones] = useState([]);

  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState("percent");
  const [discountValue, setDiscountValue] = useState("");
  const [minOrder, setMinOrder] = useState("");
  const [couponError, setCouponError] = useState("");
  const [savingCoupon, setSavingCoupon] = useState(false);

  const [neighborhood, setNeighborhood] = useState("");
  const [zoneFee, setZoneFee] = useState("");
  const [zoneError, setZoneError] = useState("");
  const [savingZone, setSavingZone] = useState(false);

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const [cRes, zRes] = await Promise.all([
          fetch("/api/coupons"),
          fetch("/api/delivery-zones"),
        ]);
        if (ignore) return;
        if (cRes.ok) {
          const data = await cRes.json();
          setCoupons(data.coupons || []);
        }
        if (zRes.ok) {
          const data = await zRes.json();
          setZones(data.zones || []);
        }
      } catch {
        // Silencioso
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, []);

  async function handleCreateCoupon(e) {
    e.preventDefault();
    setCouponError("");
    setSavingCoupon(true);
    try {
      const res = await fetch("/api/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          discount_type: discountType,
          discount_value: Number(discountValue),
          min_order: Number(minOrder || 0),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCouponError(data.error || "Erro ao criar cupom.");
        return;
      }
      setCoupons((prev) => [data.coupon, ...prev]);
      setCode("");
      setDiscountValue("");
      setMinOrder("");
    } catch {
      setCouponError("Erro de conexão.");
    } finally {
      setSavingCoupon(false);
    }
  }

  async function handleToggleCoupon(coupon) {
    const res = await fetch(`/api/coupons/${coupon.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !coupon.active }),
    });
    if (res.ok) {
      const data = await res.json();
      setCoupons((prev) =>
        prev.map((c) => (c.id === coupon.id ? data.coupon : c)),
      );
    }
  }

  async function handleDeleteCoupon(id) {
    const res = await fetch(`/api/coupons/${id}`, { method: "DELETE" });
    if (res.ok) {
      setCoupons((prev) => prev.filter((c) => c.id !== id));
    }
  }

  async function handleCreateZone(e) {
    e.preventDefault();
    setZoneError("");
    setSavingZone(true);
    try {
      const res = await fetch("/api/delivery-zones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          neighborhood,
          fee: Number(zoneFee || 0),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setZoneError(data.error || "Erro ao cadastrar bairro.");
        return;
      }
      setZones((prev) =>
        [...prev, data.zone].sort((a, b) =>
          a.neighborhood.localeCompare(b.neighborhood),
        ),
      );
      setNeighborhood("");
      setZoneFee("");
    } catch {
      setZoneError("Erro de conexão.");
    } finally {
      setSavingZone(false);
    }
  }

  async function handleDeleteZone(id) {
    const res = await fetch(`/api/delivery-zones/${id}`, { method: "DELETE" });
    if (res.ok) {
      setZones((prev) => prev.filter((z) => z.id !== id));
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Cupons de Desconto */}
      <div className="bg-white rounded-3xl shadow-2xs p-6 border border-stone-200/80 space-y-4">
        <div>
          <h2 className="text-lg font-black text-zinc-900">
            Cupons de Desconto
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Crie códigos promocionais em porcentagem ou valor fixo para o
            checkout.
          </p>
        </div>

        {couponError && (
          <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
            {couponError}
          </p>
        )}

        <form onSubmit={handleCreateCoupon} className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Código (ex: PRIMEIRA10)"
              className="px-3 py-2 bg-stone-50 border border-stone-300 rounded-xl text-xs font-bold text-zinc-900 focus:outline-none focus:border-[#BC0202]"
            />
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value)}
              className="px-3 py-2 bg-stone-50 border border-stone-300 rounded-xl text-xs font-bold text-zinc-900"
            >
              <option value="percent">Desconto (%)</option>
              <option value="fixed">Valor Fixo (R$)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              placeholder={discountType === "percent" ? "Ex: 10 (%)" : "Ex: 5,00 (R$)"}
              className="px-3 py-2 bg-stone-50 border border-stone-300 rounded-xl text-xs text-zinc-900 focus:outline-none focus:border-[#BC0202]"
            />
            <input
              type="number"
              step="0.01"
              min="0"
              value={minOrder}
              onChange={(e) => setMinOrder(e.target.value)}
              placeholder="Pedido mín. R$ (opcional)"
              className="px-3 py-2 bg-stone-50 border border-stone-300 rounded-xl text-xs text-zinc-900 focus:outline-none focus:border-[#BC0202]"
            />
          </div>
          <button
            type="submit"
            disabled={savingCoupon}
            className="w-full py-2 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition cursor-pointer"
          >
            {savingCoupon ? "Salvando..." : "Criar Cupom"}
          </button>
        </form>

        {coupons.length > 0 && (
          <ul className="divide-y divide-stone-100 border border-stone-200/80 rounded-2xl overflow-hidden text-xs">
            {coupons.map((c) => (
              <li
                key={c.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white"
              >
                <div>
                  <span className="font-black text-zinc-900">{c.code}</span>
                  <span className="ml-2 text-zinc-600 font-semibold">
                    {c.discount_type === "fixed"
                      ? `R$ ${formatMoney(c.discount_value)}`
                      : `${c.discount_value}%`}
                    {c.min_order > 0
                      ? ` (mín. R$ ${formatMoney(c.min_order)})`
                      : ""}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleToggleCoupon(c)}
                    className={`px-2 py-1 rounded-lg font-bold border cursor-pointer ${
                      c.active
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-stone-100 text-zinc-500 border-stone-200"
                    }`}
                  >
                    {c.active ? "Ativo" : "Pausado"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCoupon(c.id)}
                    className="px-2 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 font-bold cursor-pointer"
                  >
                    Excluir
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Taxas de Entrega por Bairro */}
      <div className="bg-white rounded-3xl shadow-2xs p-6 border border-stone-200/80 space-y-4">
        <div>
          <h2 className="text-lg font-black text-zinc-900">
            Taxa de Entrega por Bairro
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Se cadastrar bairros aqui, o cliente escolherá o bairro no checkout
            e a taxa será aplicada automaticamente.
          </p>
        </div>

        {zoneError && (
          <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
            {zoneError}
          </p>
        )}

        <form onSubmit={handleCreateZone} className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              placeholder="Nome do bairro (ex: Centro)"
              className="col-span-2 px-3 py-2 bg-stone-50 border border-stone-300 rounded-xl text-xs text-zinc-900 focus:outline-none focus:border-[#BC0202]"
            />
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={zoneFee}
              onChange={(e) => setZoneFee(e.target.value)}
              placeholder="Taxa R$"
              className="px-3 py-2 bg-stone-50 border border-stone-300 rounded-xl text-xs text-zinc-900 focus:outline-none focus:border-[#BC0202]"
            />
          </div>
          <button
            type="submit"
            disabled={savingZone}
            className="w-full py-2 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition cursor-pointer"
          >
            {savingZone ? "Adicionando..." : "Adicionar Bairro"}
          </button>
        </form>

        {zones.length > 0 && (
          <ul className="divide-y divide-stone-100 border border-stone-200/80 rounded-2xl overflow-hidden text-xs max-h-52 overflow-y-auto">
            {zones.map((z) => (
              <li
                key={z.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white"
              >
                <span className="font-bold text-zinc-900">{z.neighborhood}</span>
                <div className="flex items-center gap-2">
                  <span className="font-black text-[#BC0202]">
                    {z.fee === 0 ? "Grátis" : `R$ ${formatMoney(z.fee)}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteZone(z.id)}
                    className="px-2 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 font-bold cursor-pointer"
                  >
                    Remover
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
