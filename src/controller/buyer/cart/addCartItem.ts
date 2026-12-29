import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import mongoose from 'mongoose';
import { CustomError } from '../../../middleware/errorHandler';
import { addCartItem, NewCartItem } from '../../../service/cart/cart.service';
import { renameIdDeep } from '../../../service/renameId';

export const addCartItemController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    const { artworkId, licenseId, quantity, selectedAssetIndex } = req.body as NewCartItem;
    if (!mongoose.isObjectIdOrHexString(artworkId)) {
        throw new CustomError('Invalid artworkId provided', 400);
    }
    if (licenseId && !mongoose.isObjectIdOrHexString(licenseId)) {
        throw new CustomError('Invalid licenseId provided', 400);
    }

    const cart = await addCartItem(String(req.authUser!._id), {
        artworkId, licenseId, quantity,
        selectedAssetIndex: typeof selectedAssetIndex === 'number' ? selectedAssetIndex : undefined,
    });
    return res.status(200).json({ success: true, message: 'Item added to cart', data: renameIdDeep(cart.toJSON()) });
};

export default addCartItemController;
