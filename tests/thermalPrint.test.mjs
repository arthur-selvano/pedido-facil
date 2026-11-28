import test from "node:test";
import assert from "node:assert/strict";
import {
  buildThermalReceiptHtml,
  summarizeCashClosing,
} from "../src/lib/thermalPrint.js";

test("buildThermalReceiptHtml gera comanda 58mm com troco, desconto e escape de HTML", () => {
  const html = buildThermalReceiptHtml({
    paperWidth: "58mm",
    copyMode: "full",
    store: { name: "Burger <Top>", phone: "34999999999" },
    order: {
      id: 42,
      customer_name: "Maria",
      customer_phone: "34988887777",
      delivery_type: "delivery",
      neighborhood: "Centro",
      address: "Rua A, 100",
      payment_method: "cash",
      payment_status: "unpaid",
      change_for: 100,
      coupon_code: "PROMO10",
      discount: 5,
      subtotal: 40,
      delivery_fee: 8,
      total: 43,
      notes: "Sem cebola",
      items: [
        {
          id: 1,
          product_name: "X-Bacon",
          unit_price: 40,
          quantity: 1,
          addons: [{ name: "Cheddar Extra", price: 4 }],
        },
      ],
    },
  });

  assert.ok(html.includes("size: 58mm auto;"));
  assert.ok(html.includes("Burger &lt;Top&gt;"));
  assert.ok(html.includes("LEVAR TROCO:"));
  assert.ok(html.includes("R$ 57,00"));
  assert.ok(html.includes("PROMO10"));
  assert.ok(html.includes("Cheddar Extra"));
});

test("summarizeCashClosing consolida formas de pagamento e exclui cancelados do total válido", () => {
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, "0");
  const d = String(today.getDate()).padStart(2, "0");
  const key = `${y}-${m}-${d}`;

  const summary = summarizeCashClosing(
    [
      {
        created_at: today.toISOString(),
        status: "delivered",
        payment_method: "pix",
        payment_status: "paid",
        subtotal: 30,
        delivery_fee: 5,
        total: 35,
      },
      {
        created_at: today.toISOString(),
        status: "preparing",
        payment_method: "cash",
        payment_status: "unpaid",
        subtotal: 20,
        delivery_fee: 0,
        total: 20,
      },
      {
        created_at: today.toISOString(),
        status: "canceled",
        payment_method: "pix",
        payment_status: "unpaid",
        subtotal: 50,
        delivery_fee: 0,
        total: 50,
      },
    ],
    key,
  );

  assert.equal(summary.validCount, 2);
  assert.equal(summary.canceledCount, 1);
  assert.equal(summary.grandTotal, 55);
  assert.equal(summary.paidTotal, 35);
  assert.equal(summary.unpaidTotal, 20);
});
