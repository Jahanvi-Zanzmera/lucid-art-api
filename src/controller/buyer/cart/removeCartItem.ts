import { Request, Response } from 'express';
import mongoose from 'mongoose';
import CartModel from '../../../model/cart.model';
import { renameIdDeep } from '../../../service/renameId';

export const removeCartItemController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        const { itemId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(itemId)) {
            return res.status(400).json({ success: false, message: 'Invalid cart item id', data: [] });
        }

        const cart = await CartModel.findOne({ buyerId: authUser._id });
        if (!cart) {
            return res.status(404).json({ success: false, message: 'Cart not found', data: [] });
        }

        const item = cart.items.id(itemId);
        if (!item) {
            return res.status(404).json({ success: false, message: 'Cart item not found', data: [] });
        }

        item.deleteOne();
        cart.recalculateTotals();
        const saved = await cart.save();

        return res.status(200).json({
            success: true,
            message: 'Cart item removed',
            data: renameIdDeep(saved.toJSON())
        });
    } catch (error) {
        console.error('removeCartItemController error', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default removeCartItemController;


