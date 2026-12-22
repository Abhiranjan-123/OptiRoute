import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/auth';
import { findUserByEmail } from '@/lib/mockDb';

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get('optiroute_token')?.value;
  if (!token) return NextResponse.json({ user: null });

  const payload = await verifyToken(token);
  if (!payload) return NextResponse.json({ user: null });

  const user = findUserByEmail(payload.email);
  if (!user) return NextResponse.json({ user: null });

  return NextResponse.json({
    user: { id: user.id, name: user.name, email: user.email, avatar: user.avatar },
  });
}