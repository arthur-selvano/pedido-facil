import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateStoreOpenStatus,
  timeStringToDate,
  formatTimeHHMM,
} from "../src/lib/storeHours.js";

test("loja fechada manualmente sempre retorna fechada", () => {
  const res = evaluateStoreOpenStatus({ is_open: false }, []);
  assert.equal(res.isOpen, false);
  assert.equal(res.reason, "manual_closed");
});

test("loja aberta sem store_hours permanece aberta", () => {
  const res = evaluateStoreOpenStatus({ is_open: true }, []);
  assert.equal(res.isOpen, true);
  assert.equal(res.reason, "manual_open");
});

test("respeita horário agendado dentro e fora do expediente (America/Sao_Paulo)", () => {
  // 2026-11-27 é sexta-feira (day_of_week = 5). 20:00 BRT = 23:00 UTC.
  const friday20hBRT = new Date("2026-11-27T23:00:00.000Z");
  const friday15hBRT = new Date("2026-11-27T18:00:00.000Z");

  const rules = [
    {
      day_of_week: 5,
      open_time: timeStringToDate("18:00"),
      close_time: timeStringToDate("23:00"),
      is_closed: false,
    },
  ];

  assert.equal(evaluateStoreOpenStatus({ is_open: true }, rules, friday20hBRT).isOpen, true);
  assert.equal(evaluateStoreOpenStatus({ is_open: true }, rules, friday15hBRT).isOpen, false);
});

test("formatTimeHHMM formata Date UTC corretamente", () => {
  const d = timeStringToDate("09:30");
  assert.equal(formatTimeHHMM(d), "09:30");
});
