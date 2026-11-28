export const DAYS_OF_WEEK = [
  { day: 0, label: "Domingo", short: "Dom" },
  { day: 1, label: "Segunda-feira", short: "Seg" },
  { day: 2, label: "Terça-feira", short: "Ter" },
  { day: 3, label: "Quarta-feira", short: "Qua" },
  { day: 4, label: "Quinta-feira", short: "Qui" },
  { day: 5, label: "Sexta-feira", short: "Sex" },
  { day: 6, label: "Sábado", short: "Sáb" },
];

/**
 * Extrai "HH:MM" de um objeto Date (Time do Postgres via Prisma) ou string.
 */
export function formatTimeHHMM(value) {
  if (!value) return "18:00";
  if (typeof value === "string") {
    const match = value.match(/(\d{2}):(\d{2})/);
    if (match) return `${match[1]}:${match[2]}`;
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "18:00";
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function timeStringToDate(hhmm) {
  const match = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return new Date(
    `1970-01-01T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00.000Z`,
  );
}

function toMinutes(hhmm) {
  const [h, m] = formatTimeHHMM(hhmm).split(":").map(Number);
  return h * 60 + m;
}

/**
 * Retorna dia da semana (0..6) e minutos atuais no fuso America/Sao_Paulo.
 */
export function getBrazilNowParts(now = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const weekdayMap = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const wd = parts.find((p) => p.type === "weekday")?.value || "Mon";
  const hour = Number(parts.find((p) => p.type === "hour")?.value || 0) % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value || 0);

  return {
    dayOfWeek: weekdayMap[wd] ?? 0,
    minutes: hour * 60 + minute,
  };
}

/**
 * Avalia se a loja está aberta considerando:
 * 1) Botão manual `is_open === false` sempre fecha a loja.
 * 2) Se não houver horários configurados em `store_hours`, respeita apenas `is_open`.
 * 3) Se houver `store_hours`, verifica a janela do dia atual (incluindo virada após meia-noite).
 */
export function evaluateStoreOpenStatus(store, hours = [], now = new Date()) {
  if (!store || store.is_open === false) {
    return { isOpen: false, reason: "manual_closed", todaySchedule: null };
  }

  if (!Array.isArray(hours) || hours.length === 0) {
    return { isOpen: true, reason: "manual_open", todaySchedule: null };
  }

  const { dayOfWeek, minutes } = getBrazilNowParts(now);
  const todayRule = hours.find((h) => Number(h.day_of_week) === dayOfWeek);
  const yesterdayRule = hours.find(
    (h) => Number(h.day_of_week) === (dayOfWeek + 6) % 7,
  );

  // Verifica se ontem abriu e fechou após a meia-noite (ex.: 18:00 às 02:00)
  if (yesterdayRule && !yesterdayRule.is_closed) {
    const yOpen = toMinutes(yesterdayRule.open_time);
    const yClose = toMinutes(yesterdayRule.close_time);
    if (yClose <= yOpen && minutes < yClose) {
      return {
        isOpen: true,
        reason: "overnight_open",
        todaySchedule: {
          open: formatTimeHHMM(yesterdayRule.open_time),
          close: formatTimeHHMM(yesterdayRule.close_time),
        },
      };
    }
  }

  if (!todayRule) {
    return { isOpen: true, reason: "no_rule_today", todaySchedule: null };
  }

  const todaySchedule = todayRule.is_closed
    ? null
    : {
        open: formatTimeHHMM(todayRule.open_time),
        close: formatTimeHHMM(todayRule.close_time),
      };

  if (todayRule.is_closed) {
    return { isOpen: false, reason: "closed_today", todaySchedule: null };
  }

  const openMin = toMinutes(todayRule.open_time);
  const closeMin = toMinutes(todayRule.close_time);

  const isWithin =
    closeMin > openMin
      ? minutes >= openMin && minutes < closeMin
      : minutes >= openMin; // vira a meia-noite

  return {
    isOpen: isWithin,
    reason: isWithin ? "scheduled_open" : "outside_hours",
    todaySchedule,
  };
}
