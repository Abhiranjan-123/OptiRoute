import { Router } from 'express';
import {
  signup,
  login,
  googleAuth,
  forgotPassword,
  resetPassword,
  me,
  updateProfilePic,
  logout,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/signup', signup);
router.post('/login', login);
router.post('/google', googleAuth);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.get('/me', requireAuth, me);
router.post('/profile-pic', requireAuth, updateProfilePic);
router.post('/logout', logout);

export default router;
