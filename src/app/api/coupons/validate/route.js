import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { checkRateLimit, rateLimitResponse } from "@/lib/security";

export async function POST(request) {
  try {
    const rl = checkRateLimit(request, {
      key: "coupons:validate",
      limit: 30,
      windowMs: 5 * 60 * 1000,
    });
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

    const body = await request.json().catch(() => null);
    const storeId = Number(body?.store_id);
    const code =
      typeof body?.code === "string" ? body.code.trim().toUpperCase() : "";
    const subtotal = Number(body?.subtotal || 0);

    if (!storeId || !code) {
      return NextResponse.json(
        { error: "Informe o código do cupom." },
        { status: 400 },
      );
    }

    const coupon = await prisma.coupons.findFirst({
      where: { store_id: storeId, code, active: true },
    });

    if (!coupon) {
      return NextResponse.json(
        { error: "Cupom inválido ou expirado." },
        { status: 404 },
      );
    }

    const minOrder = Number(coupon.min_order || 0);
    if (subtotal < minOrder) {
      return NextResponse.json(
        {
          error: `Este cupom exige pedido mínimo de R$ ${minOrder.toFixed(2).replace(".", ",")}.`,
        },
        { status: 400 },
      );
    }

    const value = Number(coupon.discount_value);
    const discount =
      coupon.discount_type === "fixed"
        ? Math.min(subtotal, value)
        : Math.min(subtotal, Number(((subtotal * value) / 100).toFixed(2)));

    return NextResponse.json({
      valid: true,
      code: coupon.code,
      discount_type: coupon.discount_type,
      discount_value: value,
      discount,
    });
  } catch (error) {
    console.error("Erro ao validar cupom:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}
