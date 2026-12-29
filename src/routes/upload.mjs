import { Router } from 'express';
import { uploadImage } from '../controllers/upload.mjs';

const router = Router();

router.post('/', uploadImage);

export default router;
