export interface CartLine {
    quantity?: number;
    unitPrice?: number;
}

export interface CartTotals {
    subtotal: number;
    total: number;
}

export function calculateCartTotals(items: Iterable<CartLine>, discountTotal = 0): CartTotals {
    let subtotal = 0;
    for (const { quantity = 0, unitPrice = 0 } of items) subtotal += quantity * unitPrice;
    return { subtotal, total: Math.max(0, subtotal - discountTotal) };
}
