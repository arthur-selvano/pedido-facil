import { NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/db";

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

    const zones = await prisma.delivery_zones.findMany({
      where: { store_id: auth.store.id },
      orderBy: { neighborhood: "asc" },
    });

    return NextResponse.json({
      zones: zones.map((z) => ({ ...z, fee: Number(z.fee) })),
    });
  } catch (error) {
    console.error("Erro ao listar bairros:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    const auth = await getAuthenticatedStore(request);
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json().catch(() => null);
    const neighborhood =
      typeof body?.neighborhood === "string" ? body.neighborhood.trim() : "";
    const fee = Number(body?.fee);

    if (!neighborhood || neighborhood.length > 100) {
      return NextResponse.json(
        { error: "Informe o nome do bairro (máx. 100 caracteres)." },
        { status: 400 },
      );
    }

    if (!Number.isFinite(fee) || fee < 0 || fee > 9999) {
      return NextResponse.json(
        { error: "Informe uma taxa de entrega válida." },
        { status: 400 },
      );
    }

    const zone = await prisma.delivery_zones.create({
      data: {
        store_id: auth.store.id,
        neighborhood,
        fee,
        active: true,
      },
    });

    return NextResponse.json(
      {
        message: "Bairro adicionado com sucesso!",
        zone: { ...zone, fee: Number(zone.fee) },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { error: "Este bairro já está cadastrado." },
        { status: 409 },
      );
    }
    console.error("Erro ao cadastrar bairro:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}
