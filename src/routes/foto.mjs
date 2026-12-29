import { Router } from 'express';
import {
  getAllFotos,
  getFotosByServiceId,
  getFotoById,
  createFoto,
  updateFoto,
  deleteFoto,
} from '../controllers/foto.mjs';

const router = Router();

router.get('/', getAllFotos);
router.get('/service/:serviceId', getFotosByServiceId);
router.get('/:id', getFotoById);
router.post('/', createFoto);
router.put('/:id', updateFoto);
router.patch('/:id', updateFoto);
router.delete('/:id', deleteFoto);

export default router;
