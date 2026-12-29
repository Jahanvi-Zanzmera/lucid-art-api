import { Router } from 'express';
import { getMongodbData } from '../controller/luci/luci.controller';

const router = Router();


// MongoDB data routes
router.get("/collections", getMongodbData.getAllCollections);
router.get("/collections/:collectionName", getMongodbData.getCollectionData);
router.get("/stats", getMongodbData.getDatabaseStats);

export const data = router;
export default router;
