import { NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatTimeHHMM, timeStringToDate } from "@/lib/storeHours";

async function getAuthenticatedStore(request) {
  const token = request.cookies.get("token")?.value;
  const decoded = verifyToken(token);
  if (!decoded) return { error: "Não autorizado.", status: 401 };

  const store = await prisma.stores.findFirst({
    where: { user_id: decoded.userId },
    select: { id: true },
  });
  if (!store) return { error: "Loja não encontrada.", status: 404 };
  return { store };
}

export async function GET(request) {
  try {
    const auth = await getAuthenticatedStore(request);
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const rows = await prisma.store_hours.findMany({
      where: { store_id: auth.store.id },
      orderBy: { day_of_week: "asc" },
    });

    const hours = rows.map((row) => ({
      day_of_week: row.day_of_week,
      open_time: formatTimeHHMM(row.open_time),
      close_time: formatTimeHHMM(row.close_time),
      is_closed: Boolean(row.is_closed),
    }));

    return NextResponse.json({ hours });
  } catch (error) {
    console.error("Erro ao buscar horários:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}

export async function PUT(request) {
  try {
    const auth = await getAuthenticatedStore(request);
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json().catch(() => null);
    const items = Array.isArray(body?.hours) ? body.hours : null;

    if (!items) {
      return NextResponse.json(
        { error: "Envie a lista de horários." },
        { status: 400 },
      );
    }

    // Se vier lista vazia, desativa automação de horários
    const normalized = [];
    const seenDays = new Set();

    for (const item of items) {
      const day = Number(item.day_of_week);
      if (!Number.isInteger(day) || day < 0 || day > 6 || seenDays.has(day)) {
        return NextResponse.json(
          { error: "Dia da semana inválido na grade de horários." },
          { status: 400 },
        );
      }
      seenDays.add(day);

      const openDate = timeStringToDate(item.open_time || "18:00");
      const closeDate = timeStringToDate(item.close_time || "23:00");
      if (!openDate || !closeDate) {
        return NextResponse.json(
          { error: "Formato de horário inválido. Use HH:MM." },
          { status: 400 },
        );
      }

      normalized.push({
        store_id: auth.store.id,
        day_of_week: day,
        open_time: openDate,
        close_time: closeDate,
        is_closed: Boolean(item.is_closed),
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.store_hours.deleteMany({ where: { store_id: auth.store.id } });
      if (normalized.length > 0) {
        await tx.store_hours.createMany({ data: normalized });
      }
    });

    return NextResponse.json({
      message:
        normalized.length > 0
          ? "Horários de funcionamento salvos com sucesso!"
          : "Horários automáticos desativados.",
      hours: normalized.map((h) => ({
        day_of_week: h.day_of_week,
        open_time: formatTimeHHMM(h.open_time),
        close_time: formatTimeHHMM(h.close_time),
        is_closed: h.is_closed,
      })),
    });
  } catch (error) {
    console.error("Erro ao salvar horários:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}
