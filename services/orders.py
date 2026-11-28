from fastapi import HTTPException

from repository.orders import (
    create_order,
    get_items_for_orders,
    get_order_items,
    get_user_orders,
)
from repository.products import get_product_by_id
from schemas.order import OrderItemOut, OrderOut
from services.cart import get_cart


def _build_out(order, rows):
    items = [
        OrderItemOut(
            product_id=row.product_id,
            name=row.name,
            unit_price=row.unit_price,
            quantity=row.quantity,
            line_total=row.line_total,
        )
        for row in rows
    ]
    return OrderOut(
        id=order.id,
        created_at=order.created_at,
        total_price=order.total_price,
        items=items,
    )


def order_to_out(order):
    return _build_out(order, get_order_items(order.id))


def checkout(user_id: int):
    cart = get_cart(user_id)
    if len(cart.items) == 0:
        raise HTTPException(status_code=400, detail="Cart is empty")

    order_items = []
    for item in cart.items:
        product = get_product_by_id(item.product_id)
        # A product can be deleted/hidden between "add to cart" and checkout.
        if product is None:
            raise HTTPException(
                status_code=400, detail=f"{item.name} no longer exists"
            )
        if not product.is_available:
            raise HTTPException(
                status_code=400, detail=f"{product.name} is not available"
            )

        order_items.append({
            "product_id": item.product_id,
            "name": item.name,
            "unit_price": item.unit_price,
            "quantity": item.quantity,
            "line_total": item.line_total,
        })

    order = create_order(user_id, order_items, cart.total_price)
    return order_to_out(order)


def list_orders(user_id: int):
    orders = get_user_orders(user_id)
    items_by_order = get_items_for_orders([o.id for o in orders])
    return [_build_out(o, items_by_order[o.id]) for o in orders]
