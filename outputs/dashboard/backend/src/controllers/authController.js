import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { User } from '../models/User.js';

const isProd = process.env.NODE_ENV === 'production';

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/',
  };
}

function getGoogleClient() {
  return new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
}

function signAuthToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function attachTokenCookie(res, token) {
  res.cookie('optiroute_token', token, {
    ...getCookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function safeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    provider: user.provider,
    avatar: user.avatar,
  };
}

export async function signup(req, res) {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const exists = await User.findOne({ email: normalizedEmail });
    if (exists) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      provider: 'local',
    });

    // No JWT cookie on signup — user must log in explicitly
    return res.status(201).json({
      success: true,
      requiresLogin: true,
      message: 'Your profile is created, please log in.',
    });
  } catch {
    return res.status(500).json({ error: 'Signup failed' });
  }
}

export async function login(req, res) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signAuthToken(user._id.toString());
    attachTokenCookie(res, token);

    return res.json({ success: true, token, user: safeUser(user) });
  } catch {
    return res.status(500).json({ error: 'Login failed' });
  }
}

export async function googleAuth(req, res) {
  try {
    const { idToken } = req.body;
    if (!idToken || !process.env.GOOGLE_CLIENT_ID) {
      return res
        .status(400)
        .json({ error: 'Valid Google idToken and GOOGLE_CLIENT_ID are required' });
    }

    const googleClient = getGoogleClient();
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    const verifiedEmail = payload?.email?.toLowerCase().trim();
    if (!verifiedEmail) {
      return res.status(401).json({ error: 'Google account email missing' });
    }

    const verifiedName = payload.name?.trim() || 'Google User';
    const googleId = payload.sub;
    const verifiedAvatar = payload.picture || '';

    let user = await User.findOne({ email: verifiedEmail });
    if (!user) {
      user = await User.create({
        name: verifiedName,
        email: verifiedEmail,
        provider: 'google',
        googleId,
        avatar: verifiedAvatar,
      });
    } else {
      let dirty = false;
      if (!user.googleId && googleId) {
        user.googleId = googleId;
        dirty = true;
      }
      if (!user.avatar && verifiedAvatar) {
        user.avatar = verifiedAvatar;
        dirty = true;
      }
      if (dirty) await user.save();
    }

    const token = signAuthToken(user._id.toString());
    attachTokenCookie(res, token);

    return res.json({ success: true, token, user: safeUser(user) });
  } catch {
    return res.status(401).json({ error: 'Google authentication failed' });
  }
}

export async function forgotPassword(req, res) {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) return res.status(404).json({ error: 'No account found with this email' });

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    user.resetOtpHash = crypto.createHash('sha256').update(otp).digest('hex');
    user.resetOtpExpires = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    // TODO: Send OTP via email provider (Resend/Nodemailer) in production
    return res.json({
      success: true,
      message: 'OTP generated. Valid for 15 minutes.',
      ...(process.env.NODE_ENV !== 'production' ? { devOtp: otp } : {}),
    });
  } catch {
    return res.status(500).json({ error: 'Could not process forgot password' });
  }
}

export async function resetPassword(req, res) {
  try {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword) {
      return res.status(400).json({ error: 'Email, OTP, and newPassword are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || !user.resetOtpHash || !user.resetOtpExpires) {
      return res.status(400).json({ error: 'Invalid or expired reset request' });
    }

    if (user.resetOtpExpires.getTime() < Date.now()) {
      return res.status(400).json({ error: 'OTP expired' });
    }

    const incomingHash = crypto.createHash('sha256').update(String(otp)).digest('hex');
    if (incomingHash !== user.resetOtpHash) {
      return res.status(400).json({ error: 'Invalid OTP' });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.provider = 'local';
    user.resetOtpHash = null;
    user.resetOtpExpires = null;
    await user.save();

    return res.json({ success: true, message: 'Password updated successfully' });
  } catch {
    return res.status(500).json({ error: 'Password reset failed' });
  }
}

export async function me(req, res) {
  return res.json({ user: safeUser(req.user) });
}

export async function updateProfilePic(req, res) {
  try {
    const { avatar } = req.body;
    if (!avatar || typeof avatar !== 'string') {
      return res.status(400).json({ error: 'Avatar image string is required' });
    }

    req.user.avatar = avatar;
    await req.user.save();

    return res.json({ success: true, user: safeUser(req.user) });
  } catch {
    return res.status(500).json({ error: 'Could not update profile picture' });
  }
}

export async function logout(req, res) {
  res.clearCookie('optiroute_token', getCookieOptions());
  return res.json({ success: true });
}
