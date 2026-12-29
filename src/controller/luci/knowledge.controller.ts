import { CustomError } from '../../middleware/errorHandler';
import { qdrantService } from '../../service/qdrant/qdrant.service';
import { luciHandler } from './luciHandler';

const CATEGORY_MATCHES = 5;

export const initQdrant = luciHandler(async (_req, res) => {
    await qdrantService.initializeCollections();
    res.json({ success: true, message: 'Qdrant initialized' });
});

export const recreateQdrantCollections = luciHandler(async (_req, res) => {
    const result = await qdrantService.recreateCollectionsWithCorrectDimensions();
    res.json({ success: true, message: 'Collections recreated with 1536 dimensions', result });
});

export const syncToQdrant = luciHandler(async (req, res) => {
    const role = req.body?.role === 'artist' ? 'artist' : 'buyer';
    res.json({ success: true, result: await qdrantService.syncMongoToQdrant(role) });
});

export const getQdrantStatus = luciHandler(async (_req, res) => {
    res.json({ success: true, collections: await qdrantService.getCollections() });
});

export const syncCategoriesToQdrant = luciHandler(async (_req, res) => {
    res.json({ success: true, result: await qdrantService.syncCategoryOptionsToQdrant() });
});

export const getAllCategories = luciHandler(async (_req, res) => {
    const categories = await qdrantService.getAllCategories();
    res.json({ success: true, categories, count: categories.length });
});

export const searchCategory = luciHandler(async (req, res) => {
    const description = req.body?.description;
    if (typeof description !== 'string' || !description) throw new CustomError('description is required', 400);
    res.json({ success: true, result: await qdrantService.searchCategoryByDescription(description, CATEGORY_MATCHES) });
});

export const recreateCategoryCollection = luciHandler(async (_req, res) => {
    res.json({ success: true, result: await qdrantService.recreateCategoryCollection() });
});
