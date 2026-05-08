import { NextResponse } from 'next/server';

export function middleware(request) {
  const host = (request.headers.get('host') || '').toLowerCase();
  const isLocal =
    host.startsWith('localhost') ||
    host.startsWith('127.0.0.1') ||
    host.startsWith('[::1]') ||
    host.startsWith('0.0.0.0');

  if (!isLocal) {
    return NextResponse.json(
      { error: 'OpenForge is local-only. Refusing non-localhost host.' },
      { status: 403 },
    );
  }
  return NextResponse.next();
}

export const config = {
  matcher: '/((?!_next/static|_next/image|favicon.ico).*)',
};
