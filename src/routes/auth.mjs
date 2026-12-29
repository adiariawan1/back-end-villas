import { Router } from 'express';
import { login, register, verifyAdminSession } from '../controllers/auth.mjs';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.get('/verify-admin', verifyAdminSession);

export default router;
