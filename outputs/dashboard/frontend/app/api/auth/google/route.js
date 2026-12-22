import { NextResponse } from 'next/server';
import { createUser, findUserByEmail } from '@/lib/mockDb';
import { signToken } from '@/lib/auth';

export async function POST(req) {
  try {
    const { email, name, avatar } = await req.json();
    const googleEmail = email || 'user.google@optiroute.ai';
    const googleName = name || 'Google Explorer';

    let user = findUserByEmail(googleEmail);
    if (!user) {
      user = createUser({
        name: googleName,
        email: googleEmail,
        password: 'GOOGLE_OAUTH_USER',
        avatar: avatar || '',
      });
    }

    const token = await signToken({ id: user.id, email: user.email, name: user.name });
    const res = NextResponse.json({
      success: true,
      user: { id: user.id, name: user.name, email: user.email, avatar: user.avatar },
    });

    res.cookies.set('optiroute_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (err) {
    return NextResponse.json({ error: 'Google sign-in failed' }, { status: 500 });
  }
}