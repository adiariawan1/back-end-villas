import { Router } from 'express';
import {
    getAllPesanan,
    getPesananByKode,
    getPesananById,
    createPesanan,
    updatePesanan,
    updatePesananStatus,
    deletePesanan,
} from '../controllers/pesanan.mjs';

const router = Router();

router.get('/', getAllPesanan);
router.get('/kode/:kodeBooking', getPesananByKode);
router.get('/:id', getPesananById);
router.post('/', createPesanan);
router.put('/:id', updatePesanan);
router.patch('/:id/status', updatePesananStatus);
router.patch('/:id', updatePesanan);
router.delete('/:id', deletePesanan);

export default router;
