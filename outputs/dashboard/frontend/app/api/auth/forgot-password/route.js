import { NextResponse } from 'next/server';
import { findUserByEmail, updateUser } from '@/lib/mockDb';

export async function POST(req) {
  const { email, newPassword } = await req.json();
  const user = findUserByEmail(email);

  if (!user) {
    return NextResponse.json({ error: 'No account found with this email' }, { status: 404 });
  }

  if (newPassword) {
    updateUser(email, { password: newPassword });
    return NextResponse.json({ success: true, message: 'Password updated successfully!' });
  }

  return NextResponse.json({
    success: true,
    message: 'Verification code sent! Enter your new password below.',
  });
}