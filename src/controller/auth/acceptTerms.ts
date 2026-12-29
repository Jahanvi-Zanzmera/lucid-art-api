import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import User from '../../model/user.model';
import { invalidateUserCache } from '../../service/auth/userCache.service';

export const acceptTermsController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: errors.array(),
            data: []
        });
    }

    const { email } = req.body;

    try {
        const user = await User.findOne({ email }).exec();
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'USER_NOT_FOUND',
                data: []
            });
        }

        if (user.termsAccepted) {
            return res.status(200).json({
                success: true,
                message: 'Terms already accepted',
                data: [
                    {
                        id: user._id,
                        email: user.email,
                        role: user.role,
                        termsAccepted: true,
                    }
                ]
            });
        }

        await User.findByIdAndUpdate(user._id, {
            termsAccepted: true,
            termsAcceptedAt: new Date()
        });

        await invalidateUserCache(String(user._id));

        return res.status(200).json({
            success: true,
            message: 'Terms accepted successfully',
            data: [
                {
                    id: user._id,
                    email: user.email,
                    role: user.role,
                    termsAccepted: true,
                }
            ]
        });

    } catch (error) {
        console.error('Accept terms error:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: []
        });
    }
};

export default acceptTermsController;

