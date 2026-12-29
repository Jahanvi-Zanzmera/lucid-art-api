import { Request, Response } from 'express';
import CartModel from '../../../model/cart.model';
import { renameIdDeep } from '../../../service/renameId';

export const clearCartController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;

        const cart:any = await CartModel.findOne({ buyerId: authUser._id });
        if (!cart) {
            return res.status(200).json({
                success: true,
                message: 'Cart cleared',
                data: null
            });
        }

        cart.items = [];
        cart.subtotal = 0;
        cart.discountTotal = 0;
        cart.total = 0;
        const saved = await cart.save();

        return res.status(200).json({
            success: true,
            message: 'Cart cleared',
            data: renameIdDeep(saved.toJSON())
        });
    } catch (error) {
        console.error('clearCartController error', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default clearCartController;


