import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { API_URL } from '@/lib/api-client/public-env';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

function isAuthorized(request: NextRequest, secret: string): boolean {
  const authorization = request.headers.get('authorization');
  if (!authorization) return false;

  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(authorization);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { ok: false, message: 'A cron titkos kulcs nincs beállítva.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  if (!isAuthorized(request, secret)) {
    return NextResponse.json(
      { ok: false, message: 'Jogosulatlan kérés.' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const upstream = await fetch(`${API_URL.replace(/\/$/, '')}/cron/push-reminders`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'X-Cron-Secret': secret,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(25_000),
    });

    const text = await upstream.text();
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text) as unknown;
      } catch {
        body = null;
      }
    }

    if (body !== null && typeof body === 'object') {
      return NextResponse.json(body, {
        status: upstream.status,
        headers: NO_STORE_HEADERS,
      });
    }

    return NextResponse.json(
      {
        ok: upstream.ok,
        message: upstream.ok
          ? 'A push emlékeztetők ellenőrzése lefutott.'
          : 'A backend nem tudta lefuttatni a push emlékeztetőket.',
      },
      { status: upstream.status, headers: NO_STORE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { ok: false, message: 'A backend nem érhető el a push emlékeztetőkhöz.' },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}
