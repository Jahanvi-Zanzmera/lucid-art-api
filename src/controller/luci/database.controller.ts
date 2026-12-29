import { CustomError } from '../../middleware/errorHandler';
import { luciHandler, requireDatabase } from './luciHandler';

const MAX_DOCUMENTS = 100;
/** Password hashes, reset tokens and one-time codes are never readable over HTTP, not even by admins. */
const HIDDEN_COLLECTIONS = /secret/i;

export const getAllCollections = luciHandler(async (_req, res) => {
    const collections = await requireDatabase().listCollections().toArray();
    res.json({
        success: true,
        collections: collections.map(({ name }) => name).filter(name => !HIDDEN_COLLECTIONS.test(name)),
    });
});

export const getCollectionData = luciHandler(async (req, res) => {
    const { collectionName } = req.params;
    if (HIDDEN_COLLECTIONS.test(collectionName) || collectionName.startsWith('system.')) {
        throw new CustomError('This collection cannot be read', 403);
    }
    const limit = Math.min(Math.max(parseInt(String(req.query.limit), 10) || 10, 1), MAX_DOCUMENTS);
    const data = await requireDatabase()
        .collection(collectionName)
        .find({}, { projection: { secretId: 0, password: 0, refreshToken: 0 } })
        .limit(limit)
        .toArray();
    res.json({ success: true, count: data.length, data });
});

export const getDatabaseStats = luciHandler(async (_req, res) => {
    res.json({ success: true, stats: await requireDatabase().stats() });
});
