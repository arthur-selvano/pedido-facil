import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  checkRateLimit,
  rateLimitResponse,
  verifyOrderAccessToken,
} from "@/lib/security";

export async function GET(request) {
  try {
    const rl = checkRateLimit(request, {
      key: "orders:track",
      limit: 60,
      windowMs: 5 * 60 * 1000,
    });
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

    const url = new URL(request.url);
    const orderId = Number(url.searchParams.get("order_id"));
    const token = url.searchParams.get("token");

    if (!orderId || Number.isNaN(orderId)) {
      return NextResponse.json(
        { error: "ID do pedido inválido." },
        { status: 400 },
      );
    }

    if (!verifyOrderAccessToken(orderId, token)) {
      return NextResponse.json(
        { error: "Link de acompanhamento inválido." },
        { status: 403 },
      );
    }

    const order = await prisma.orders.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        customer_name: true,
        delivery_type: true,
        neighborhood: true,
        payment_method: true,
        payment_status: true,
        coupon_code: true,
        discount: true,
        subtotal: true,
        delivery_fee: true,
        total: true,
        status: true,
        created_at: true,
        order_items: {
          select: {
            id: true,
            product_name: true,
            unit_price: true,
            quantity: true,
            addons: true,
          },
        },
        stores: {
          select: {
            name: true,
            slug: true,
            phone: true,
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json(
        { error: "Pedido não encontrado." },
        { status: 404 },
      );
    }

    const { order_items, stores, ...orderData } = order;
    return NextResponse.json({
      order: {
        ...orderData,
        subtotal: Number(orderData.subtotal),
        delivery_fee: Number(orderData.delivery_fee),
        discount: Number(orderData.discount || 0),
        total: Number(orderData.total),
        items: order_items.map((item) => ({
          ...item,
          unit_price: Number(item.unit_price),
        })),
      },
      store: stores,
    });
  } catch (error) {
    console.error("Erro ao rastrear pedido:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}
