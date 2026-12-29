import { Request, Response } from 'express';
import CartModel from '../../../model/cart.model';
import { renameIdDeep } from '../../../service/renameId';

export const getCartController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        const cart = await CartModel.findOne({ buyerId: authUser._id }).lean();

        return res.status(200).json({
            success: true,
            message: 'Cart fetched successfully',
            data: cart ? renameIdDeep(cart) : null
        });
    } catch (error) {
        console.error('getCartController error', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default getCartController;


