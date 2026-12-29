import { Router } from 'express';
import {
  getAllPayments,
  getPaymentsByPesananId,
  getPaymentById,
  createPayment,
  updatePayment,
  updatePaymentStatus,
  deletePayment,
} from '../controllers/payment.mjs';

const router = Router();

router.get('/', getAllPayments);
router.get('/pesanan/:pesananId', getPaymentsByPesananId);
router.get('/:id', getPaymentById);
router.post('/', createPayment);
router.put('/:id', updatePayment);
router.patch('/:id/status', updatePaymentStatus);
router.patch('/:id', updatePayment);
router.delete('/:id', deletePayment);

export default router;
