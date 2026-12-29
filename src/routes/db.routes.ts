import { Router } from 'express';
import { getAllCollections, getCollectionData, getDatabaseStats } from '../controller/luci/database.controller';
import { authenticateToken, authorizeRoles } from '../middleware/utils/authMiddleware';

const router = Router();

router.use(authenticateToken, authorizeRoles('admin'));

router.get('/collections', getAllCollections);
router.get('/collections/:collectionName', getCollectionData);
router.get('/stats', getDatabaseStats);

export const data = router;
export default router;
