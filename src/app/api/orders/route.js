import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/db";
import { verifyToken } from "@/lib/auth";
import { normalizeWhatsAppNumber, notifyOrderStatus } from "@/lib/whatsapp";
import { resolveMercadoPagoToken } from "@/lib/mercadopago";
import {
  checkRateLimit,
  rateLimitResponse,
  signOrderAccessToken,
} from "@/lib/security";
import { evaluateStoreOpenStatus } from "@/lib/storeHours";
import { emitStoreOrderEvent } from "@/lib/orderEvents";

export async function POST(request) {
  try {
    const rl = checkRateLimit(request, {
      key: "orders:create",
      limit: 15,
      windowMs: 10 * 60 * 1000,
    });
    if (!rl.allowed) {
      return rateLimitResponse(rl.retryAfterSeconds);
    }
    const {
      store_id,
      customer_name,
      customer_phone,
      delivery_type,
      address,
      neighborhood,
      payment_method,
      change_for,
      coupon_code,
      notes,
      items,
    } = await request.json();

    if (
      !store_id ||
      !customer_name ||
      !customer_name.trim() ||
      !customer_phone ||
      !customer_phone.trim() ||
      !payment_method ||
      !Array.isArray(items) ||
      items.length === 0 ||
      items.length > 50
    ) {
      return NextResponse.json(
        {
          error:
            "Preencha todos os dados obrigatórios e adicione itens ao pedido.",
        },
        { status: 400 },
      );
    }

    if (!normalizeWhatsAppNumber(customer_phone)) {
      return NextResponse.json(
        {
          error:
            "Informe um número de WhatsApp válido com DDD (ex.: 34999999999).",
        },
        { status: 400 },
      );
    }

    const finalDeliveryType =
      delivery_type === "pickup" ? "pickup" : "delivery";

    if (finalDeliveryType === "delivery" && (!address || !address.trim())) {
      return NextResponse.json(
        { error: "Informe o endereço completo para entrega." },
        { status: 400 },
      );
    }

    const store = await prisma.stores.findUnique({
      where: { id: Number(store_id) },
      select: {
        id: true,
        name: true,
        slug: true,
        phone: true,
        delivery_fee: true,
        is_open: true,
        whatsapp_instance: true,
        mp_access_token: true,
        store_hours: true,
        delivery_zones: { where: { active: true } },
      },
    });

    if (!store) {
      return NextResponse.json(
        { error: "Loja não encontrada." },
        { status: 404 },
      );
    }

    const openStatus = evaluateStoreOpenStatus(store, store.store_hours);
    if (!openStatus.isOpen) {
      return NextResponse.json(
        {
          error: "A loja está fechada no momento e não está aceitando pedidos.",
        },
        { status: 400 },
      );
    }

    const productIds = items.map((item) => Number(item.product_id));

    const dbProducts = await prisma.products.findMany({
      where: {
        store_id: store.id,
        available: true,
        id: { in: productIds },
      },
      select: {
        id: true,
        name: true,
        price: true,
        addons: true,
      },
    });

    let subtotal = 0;
    const validatedItems = [];

    for (const item of items) {
      const dbProduct = dbProducts.find(
        (p) => p.id === Number(item.product_id),
      );
      const quantity = Number(item.quantity);

      if (
        !dbProduct ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 99
      ) {
        return NextResponse.json(
          {
            error:
              "Um ou mais itens do carrinho são inválidos ou estão indisponíveis.",
          },
          { status: 400 },
        );
      }

      const catalogAddons = Array.isArray(dbProduct.addons)
        ? dbProduct.addons
        : [];
      const selectedAddons = [];
      let addonsExtra = 0;

      if (Array.isArray(item.addons) && catalogAddons.length > 0) {
        const requestedNames = new Set(
          item.addons
            .map((a) => (typeof a === "string" ? a : a?.name))
            .filter(Boolean),
        );
        for (const catalogAddon of catalogAddons) {
          if (requestedNames.has(catalogAddon.name)) {
            const addonPrice = Number(catalogAddon.price || 0);
            addonsExtra += addonPrice;
            selectedAddons.push({
              name: catalogAddon.name,
              price: addonPrice,
            });
          }
        }
      }

      const unitPrice = Number(dbProduct.price) + addonsExtra;
      subtotal += unitPrice * quantity;

      validatedItems.push({
        product_id: dbProduct.id,
        product_name: dbProduct.name,
        unit_price: unitPrice,
        quantity,
        addons: selectedAddons.length > 0 ? selectedAddons : null,
      });
    }

    const isOnlinePayment = payment_method === "online";
    const mpAccessToken = isOnlinePayment
      ? resolveMercadoPagoToken(store)
      : null;

    if (isOnlinePayment && !mpAccessToken) {
      return NextResponse.json(
        {
          error:
            "O pagamento online não está disponível nesta loja no momento. Escolha pagar na entrega ou retirada.",
        },
        { status: 400 },
      );
    }

    let deliveryFee = 0;
    let resolvedNeighborhood = null;

    if (finalDeliveryType === "delivery") {
      const activeZones = store.delivery_zones || [];
      if (activeZones.length > 0) {
        const cleanNeighborhood =
          typeof neighborhood === "string" ? neighborhood.trim() : "";
        const matchedZone = activeZones.find(
          (z) =>
            z.neighborhood.toLowerCase() === cleanNeighborhood.toLowerCase(),
        );
        if (!matchedZone) {
          return NextResponse.json(
            { error: "Selecione um bairro atendido para entrega." },
            { status: 400 },
          );
        }
        deliveryFee = Number(matchedZone.fee || 0);
        resolvedNeighborhood = matchedZone.neighborhood;
      } else {
        deliveryFee = Number(store.delivery_fee || 0);
      }
    }

    let discount = 0;
    let appliedCouponCode = null;
    if (typeof coupon_code === "string" && coupon_code.trim()) {
      const normalizedCode = coupon_code.trim().toUpperCase();
      const coupon = await prisma.coupons.findFirst({
        where: { store_id: store.id, code: normalizedCode, active: true },
      });
      if (!coupon) {
        return NextResponse.json(
          { error: "Cupom de desconto inválido ou inativo." },
          { status: 400 },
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
      const val = Number(coupon.discount_value);
      discount =
        coupon.discount_type === "fixed"
          ? Math.min(subtotal, val)
          : Math.min(subtotal, Number(((subtotal * val) / 100).toFixed(2)));
      appliedCouponCode = coupon.code;
    }

    const total = Math.max(0, Number((subtotal + deliveryFee - discount).toFixed(2)));

    let parsedChangeFor = null;
    if (
      payment_method === "cash" &&
      change_for !== undefined &&
      change_for !== null &&
      String(change_for).trim() !== ""
    ) {
      const normalized = Number(String(change_for).replace(",", "."));
      if (!Number.isFinite(normalized) || normalized < total) {
        return NextResponse.json(
          {
            error:
              "O valor para troco deve ser maior ou igual ao total do pedido.",
          },
          { status: 400 },
        );
      }
      parsedChangeFor = normalized;
    }

    const createdOrder = await prisma.orders.create({
      data: {
        store_id: store.id,
        customer_name: customer_name.trim(),
        customer_phone: customer_phone.trim(),
        delivery_type: finalDeliveryType,
        address: finalDeliveryType === "delivery" ? address.trim() : null,
        neighborhood: resolvedNeighborhood,
        payment_method,
        payment_status: isOnlinePayment ? "pending" : "unpaid",
        change_for: parsedChangeFor,
        coupon_code: appliedCouponCode,
        discount,
        notes: notes ? notes.trim() : null,
        subtotal,
        delivery_fee: deliveryFee,
        total,
        order_items: {
          create: validatedItems,
        },
      },
    });

    emitStoreOrderEvent(store.id, {
      type: "new_order",
      orderId: createdOrder.id,
    });

    // Envia a confirmação no WhatsApp do cliente sem atrasar a resposta.
    after(() =>
      notifyOrderStatus({
        order: createdOrder,
        store,
        status: "pending",
        items: validatedItems,
      }),
    );

    return NextResponse.json(
      {
        message: "Pedido realizado com sucesso!",
        order: createdOrder,
        payment_token: signOrderAccessToken(createdOrder.id),
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Erro ao registrar pedido:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}

export async function GET(request) {
  try {
    const token = request.cookies.get("token")?.value;
    const decoded = verifyToken(token);

    if (!decoded) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }

    const store = await prisma.stores.findFirst({
      where: { user_id: decoded.userId },
      select: {
        id: true,
        name: true,
        phone: true,
        slug: true,
        delivery_fee: true,
      },
    });

    if (!store) {
      return NextResponse.json(
        { error: "Loja não encontrada!" },
        { status: 404 },
      );
    }

    const orders = await prisma.orders.findMany({
      where: { store_id: store.id },
      orderBy: { created_at: "desc" },
      include: {
        order_items: true,
      },
    });

    const ordersWithItems = orders.map(({ order_items, ...order }) => ({
      ...order,
      items: order_items,
    }));

    return NextResponse.json({ orders: ordersWithItems, store });
  } catch (error) {
    console.error("Erro ao listar pedidos:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}
