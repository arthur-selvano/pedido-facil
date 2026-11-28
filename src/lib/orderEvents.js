const globalForOrderBus = globalThis;

if (!globalForOrderBus.__pfOrderListeners) {
  globalForOrderBus.__pfOrderListeners = new Map();
}

const listenersByStore = globalForOrderBus.__pfOrderListeners;

export function subscribeStoreOrders(storeId, callback) {
  const key = String(storeId);
  if (!listenersByStore.has(key)) {
    listenersByStore.set(key, new Set());
  }
  const set = listenersByStore.get(key);
  set.add(callback);

  return () => {
    set.delete(callback);
    if (set.size === 0) {
      listenersByStore.delete(key);
    }
  };
}

export function emitStoreOrderEvent(storeId, payload) {
  const key = String(storeId);
  const set = listenersByStore.get(key);
  if (!set || set.size === 0) return;

  const event = {
    ...payload,
    timestamp: Date.now(),
  };

  for (const cb of set) {
    try {
      cb(event);
    } catch {
      // Ignora erro em listener desconectado
    }
  }
}
