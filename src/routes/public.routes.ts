import express from 'express';
import { asyncHandler } from '../middleware/errorHandler';
import { listPublicArtworksController } from '../controller/public/listPublicArtworks';
import { listPublicArtistsController } from '../controller/public/listPublicArtists';
import { validatePublicArtworks, validatePublicArtists } from '../middleware/validation/public.validation';
import { PUBLIC_LIST_ARTWORKS, PUBLIC_LIST_ARTISTS } from './endpoints';

const router = express.Router();

router.get(
    PUBLIC_LIST_ARTWORKS,
    validatePublicArtworks,
    asyncHandler(listPublicArtworksController)
);

router.get(
    PUBLIC_LIST_ARTISTS,
    validatePublicArtists,
    asyncHandler(listPublicArtistsController)
);

export const data = router;


