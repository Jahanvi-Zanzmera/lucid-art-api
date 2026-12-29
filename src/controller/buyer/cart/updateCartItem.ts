import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import mongoose from 'mongoose';
import CartModel from '../../../model/cart.model';
import { clampQuantity } from '../../../service/cart/cart.service';
import { renameIdDeep } from '../../../service/renameId';

export const updateCartItemController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    try {
        const authUser = req.authUser!;
        const { itemId } = req.params;
        const { quantity } = req.body as { quantity: number };

        if (!mongoose.Types.ObjectId.isValid(itemId)) {
            return res.status(400).json({ success: false, message: 'Invalid cart item id', data: [] });
        }

        const normalizedQuantity = clampQuantity(quantity);

        const cart = await CartModel.findOne({ buyerId: authUser._id });
        if (!cart) {
            return res.status(404).json({ success: false, message: 'Cart not found', data: [] });
        }

        const item = cart.items.id(itemId);
        if (!item) {
            return res.status(404).json({ success: false, message: 'Cart item not found', data: [] });
        }

        item.quantity = normalizedQuantity;
        cart.recalculateTotals();
        const saved = await cart.save();

        return res.status(200).json({
            success: true,
            message: 'Cart item updated',
            data: renameIdDeep(saved.toJSON())
        });
    } catch (error) {
        console.error('updateCartItemController error', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default updateCartItemController;

