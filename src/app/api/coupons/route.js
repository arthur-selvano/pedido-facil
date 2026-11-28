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

    const coupons = await prisma.coupons.findMany({
      where: { store_id: auth.store.id },
      orderBy: { created_at: "desc" },
    });

    return NextResponse.json({
      coupons: coupons.map((c) => ({
        ...c,
        discount_value: Number(c.discount_value),
        min_order: Number(c.min_order || 0),
      })),
    });
  } catch (error) {
    console.error("Erro ao listar cupons:", error);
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
    const code =
      typeof body?.code === "string"
        ? body.code.trim().toUpperCase().replace(/\s+/g, "")
        : "";
    const discountType =
      body?.discount_type === "fixed" ? "fixed" : "percent";
    const discountValue = Number(body?.discount_value);
    const minOrder = Number(body?.min_order || 0);

    if (!code || code.length < 2 || code.length > 50 || !/^[A-Z0-9_-]+$/.test(code)) {
      return NextResponse.json(
        { error: "Código do cupom inválido. Use letras e números (ex.: PRIMEIRA10)." },
        { status: 400 },
      );
    }

    if (
      !Number.isFinite(discountValue) ||
      discountValue <= 0 ||
      (discountType === "percent" && discountValue > 100)
    ) {
      return NextResponse.json(
        { error: "Valor de desconto inválido." },
        { status: 400 },
      );
    }

    if (!Number.isFinite(minOrder) || minOrder < 0) {
      return NextResponse.json(
        { error: "Pedido mínimo inválido." },
        { status: 400 },
      );
    }

    const coupon = await prisma.coupons.create({
      data: {
        store_id: auth.store.id,
        code,
        discount_type: discountType,
        discount_value: discountValue,
        min_order: minOrder,
        active: true,
      },
    });

    return NextResponse.json(
      {
        message: "Cupom criado com sucesso!",
        coupon: {
          ...coupon,
          discount_value: Number(coupon.discount_value),
          min_order: Number(coupon.min_order || 0),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { error: "Já existe um cupom com este código." },
        { status: 409 },
      );
    }
    console.error("Erro ao criar cupom:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}
