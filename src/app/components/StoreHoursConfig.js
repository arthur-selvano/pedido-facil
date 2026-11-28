"use client";

import { useState, useEffect } from "react";
import { DAYS_OF_WEEK } from "@/lib/storeHours";

function buildDefaultSchedule() {
  return DAYS_OF_WEEK.map((d) => ({
    day_of_week: d.day,
    open_time: "18:00",
    close_time: "23:00",
    is_closed: false,
  }));
}

export default function StoreHoursConfig() {
  const [enabled, setEnabled] = useState(false);
  const [schedule, setSchedule] = useState(buildDefaultSchedule);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;
    async function loadHours() {
      try {
        const res = await fetch("/api/stores/hours");
        if (!res.ok || ignore) return;
        const data = await res.json();
        const loaded = data.hours || [];
        if (loaded.length > 0) {
          setEnabled(true);
          setSchedule(
            DAYS_OF_WEEK.map((d) => {
              const found = loaded.find((h) => h.day_of_week === d.day);
              return (
                found || {
                  day_of_week: d.day,
                  open_time: "18:00",
                  close_time: "23:00",
                  is_closed: true,
                }
              );
            }),
          );
        }
      } catch {
        // Silencioso
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    loadHours();
    return () => {
      ignore = true;
    };
  }, []);

  function updateDay(day, patch) {
    setSchedule((prev) =>
      prev.map((item) =>
        item.day_of_week === day ? { ...item, ...patch } : item,
      ),
    );
  }

  async function handleSave() {
    setSaving(true);
    setFeedback("");
    setError("");
    try {
      const res = await fetch("/api/stores/hours", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hours: enabled ? schedule : [] }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível salvar os horários.");
        return;
      }
      setFeedback(data.message || "Horários salvos!");
    } catch {
      setError("Erro de conexão ao salvar horários.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bg-white rounded-3xl shadow-2xs p-6 border border-stone-200/80 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-zinc-900">
            Horários de Funcionamento
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Abre e fecha automaticamente o cardápio por dia da semana (horário
            de Brasília). O botão manual de fechar sempre tem prioridade.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-bold text-zinc-800 cursor-pointer select-none bg-stone-50 border border-stone-200 px-3 py-1.5 rounded-xl">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="w-4 h-4 accent-[#BC0202] rounded cursor-pointer"
          />
          Ativar horários automáticos
        </label>
      </div>

      {loading ? (
        <p className="text-xs text-zinc-400">Carregando horários...</p>
      ) : (
        <>
          {enabled && (
            <div className="divide-y divide-stone-100 border border-stone-200/80 rounded-2xl overflow-hidden">
              {DAYS_OF_WEEK.map((d) => {
                const row = schedule.find((s) => s.day_of_week === d.day);
                if (!row) return null;
                return (
                  <div
                    key={d.day}
                    className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-white text-xs"
                  >
                    <span className="font-bold text-zinc-800 w-28">
                      {d.label}
                    </span>

                    <label className="inline-flex items-center gap-1.5 text-zinc-600 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!row.is_closed}
                        onChange={(e) =>
                          updateDay(d.day, { is_closed: !e.target.checked })
                        }
                        className="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer"
                      />
                      {row.is_closed ? "Fechado" : "Aberto"}
                    </label>

                    {!row.is_closed && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="time"
                          value={row.open_time}
                          onChange={(e) =>
                            updateDay(d.day, { open_time: e.target.value })
                          }
                          className="px-2 py-1 rounded-lg border border-stone-300 bg-stone-50 font-bold text-zinc-900"
                        />
                        <span className="text-zinc-400 font-bold">às</span>
                        <input
                          type="time"
                          value={row.close_time}
                          onChange={(e) =>
                            updateDay(d.day, { close_time: e.target.value })
                          }
                          className="px-2 py-1 rounded-lg border border-stone-300 bg-stone-50 font-bold text-zinc-900"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {error && (
            <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
              {error}
            </p>
          )}
          {feedback && (
            <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
              {feedback}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition cursor-pointer"
            >
              {saving ? "Salvando..." : "Salvar Horários"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
