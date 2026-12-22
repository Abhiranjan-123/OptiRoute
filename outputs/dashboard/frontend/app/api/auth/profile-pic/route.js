import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/auth';
import { updateUser } from '@/lib/mockDb';

export async function POST(req) {
  const cookieStore = await cookies();
  const token = cookieStore.get('optiroute_token')?.value;
  const payload = token ? await verifyToken(token) : null;

  if (!payload) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { avatar } = await req.json();
  const updated = updateUser(payload.email, { avatar });

  return NextResponse.json({
    success: true,
    user: { id: updated.id, name: updated.name, email: updated.email, avatar: updated.avatar },
  });
}