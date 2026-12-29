import { Router } from 'express';
import userRoutes from './user.mjs';
import serviceRoutes from './service.mjs';
import fotoRoutes from './foto.mjs';
import pesananRoutes from './pesanan.mjs';
import paymentRoutes from './payment.mjs';
import authRoutes from './auth.mjs';
import { getFotosByServiceId } from '../controllers/foto.mjs';

const router = Router();

router.get('/services/:serviceId/fotos', getFotosByServiceId);
router.use('/users', userRoutes);
router.use('/services', serviceRoutes);
router.use('/fotos', fotoRoutes);
router.use('/pesanan', pesananRoutes);
router.use('/payments', paymentRoutes);
router.use('/auth', authRoutes);

export default router;
