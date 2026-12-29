import { Request, Response, NextFunction } from 'express';
import jwt, { JwtPayload } from 'jsonwebtoken';
import User from '../../model/user.model';
import { getRedisClient } from '../../config/redis';

// Validate JWT secrets on startup
const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET;
if (!JWT_ACCESS_SECRET) {
    throw new Error('JWT_ACCESS_SECRET must be configured in environment variables');
}

export const authenticateToken = async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.split(' ')[1] : undefined;

    if (!token) {
        return res.status(401).json({ success: false, message: 'No token provided', data: [] });
    }

    try {
        const decoded = jwt.verify(token, JWT_ACCESS_SECRET) as JwtPayload | string;
        const payload = typeof decoded === 'string' ? JSON.parse(decoded) : decoded;
        const userId = (payload as any)?.userId || (payload as any)?.sub;
        if (!userId) {
            return res.status(403).json({ success: false, message: 'Invalid token payload', data: [] });
        }

        // Try to get user from Redis cache first
        const redis = getRedisClient();
        const cacheKey = `user:${userId}`;
        let user: any = null;

        if (redis) {
            try {
                const cachedUser = await redis.get(cacheKey);
                if (cachedUser) {
                    user = JSON.parse(cachedUser);
                }
            } catch (redisErr) {
                console.error('Redis get error:', redisErr);
                // Continue without cache on Redis error
            }
        }

        // If not in cache, fetch from database
        if (!user) {
            user = await User.findById(userId).lean();
            if (!user) {
                return res.status(401).json({ success: false, message: 'Account is deactivated or unauthorized', data: [] });
            }

            // Cache the user for 5 minutes if Redis is available
            if (redis) {
                try {
                    await redis.setex(cacheKey, 300, JSON.stringify(user));
                } catch (redisErr) {
                    console.error('Redis set error:', redisErr);
                    // Continue without caching on Redis error
                }
            }
        }

        // Check if terms are accepted - block access if not
        if (!user.termsAccepted) {
            return res.status(403).json({
                success: false,
                message: 'TERMS_NOT_ACCEPTED',
                data: [{
                    email: user.email
                }]
            });
        }

        (req as any).authUser = user; // attach full user for role checks
        req.user = payload as JwtPayload;
        next();
    } catch (err) {
        console.log('Token verification error:', err);
        return res.status(403).json({ success: false, message: 'Invalid token', data: [] });
    }
};

export const authorizeRoles = (...roles: string[]) => {
    return (req: Request, res: Response, next: NextFunction) => {
        const authUser = (req as any).authUser;
        if (!authUser || !roles.includes(authUser.role)) {
            return res.status(403).json({ success: false, message: 'Forbidden', data: [] });
        }
        next();
    };
};
