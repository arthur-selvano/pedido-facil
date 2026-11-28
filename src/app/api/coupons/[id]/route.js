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

export async function PATCH(request, { params }) {
  try {
    const auth = await getAuthenticatedStore(request);
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id } = await params;
    const couponId = Number(id);
    if (!Number.isInteger(couponId) || couponId <= 0) {
      return NextResponse.json({ error: "ID inválido." }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    if (typeof body?.active !== "boolean") {
      return NextResponse.json(
        { error: "Informe o status ativo do cupom." },
        { status: 400 },
      );
    }

    const existing = await prisma.coupons.findFirst({
      where: { id: couponId, store_id: auth.store.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Cupom não encontrado." },
        { status: 404 },
      );
    }

    const coupon = await prisma.coupons.update({
      where: { id: couponId },
      data: { active: body.active },
    });

    return NextResponse.json({
      coupon: {
        ...coupon,
        discount_value: Number(coupon.discount_value),
        min_order: Number(coupon.min_order || 0),
      },
    });
  } catch (error) {
    console.error("Erro ao atualizar cupom:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}

export async function DELETE(request, { params }) {
  try {
    const auth = await getAuthenticatedStore(request);
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id } = await params;
    const couponId = Number(id);
    if (!Number.isInteger(couponId) || couponId <= 0) {
      return NextResponse.json({ error: "ID inválido." }, { status: 400 });
    }

    const { count } = await prisma.coupons.deleteMany({
      where: { id: couponId, store_id: auth.store.id },
    });

    if (count === 0) {
      return NextResponse.json(
        { error: "Cupom não encontrado." },
        { status: 404 },
      );
    }

    return NextResponse.json({ message: "Cupom excluído." });
  } catch (error) {
    console.error("Erro ao excluir cupom:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}
