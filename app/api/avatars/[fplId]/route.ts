import { NextRequest, NextResponse } from 'next/server';
import { normalizeHexColor, renderPixelPortraitSvg } from '@/lib/avatars/pixelPortrait';

const FPL_BOOTSTRAP_URL = 'https://fantasy.premierleague.com/api/bootstrap-static/';
const PL_PHOTO_BASE_URL = 'https://resources.premierleague.com/premierleague/photos/players/110x140';
const MAP_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SVG_CACHE_ENTRIES = 500;

interface FplElementLite {
  id?: number;
  code?: number;
  photo?: string;
}

interface FplPhotoCache {
  map: Map<number, number>;
  expiresAt: number;
}

let photoMapCache: FplPhotoCache | null = null;
let photoMapInFlight: Promise<Map<number, number>> | null = null;
const svgCache = new Map<string, string>();

async function getFplPhotoMap(): Promise<Map<number, number>> {
  const now = Date.now();
  if (photoMapCache && photoMapCache.expiresAt > now) {
    return photoMapCache.map;
  }
  if (photoMapInFlight) {
    return photoMapInFlight;
  }

  photoMapInFlight = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(FPL_BOOTSTRAP_URL, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'SplitPitch/1.0 (+https://splitpitch.app)',
        },
        next: { revalidate: 86400 },
      });
      if (!res.ok) {
        throw new Error(`FPL bootstrap HTTP ${res.status}`);
      }
      const data = (await res.json()) as { elements?: FplElementLite[] };
      const map = new Map<number, number>();
      for (const el of data.elements || []) {
        if (typeof el.id !== 'number') continue;
        let code = typeof el.code === 'number' ? el.code : NaN;
        if ((!Number.isFinite(code) || code <= 0) && typeof el.photo === 'string') {
          const parsed = parseInt(el.photo.replace(/\D+/g, ''), 10);
          if (Number.isFinite(parsed) && parsed > 0) {
            code = parsed;
          }
        }
        if (Number.isFinite(code) && code > 0) {
          map.set(el.id, code);
        }
      }
      photoMapCache = {
        map,
        expiresAt: Date.now() + MAP_TTL_MS,
      };
      return map;
    } finally {
      clearTimeout(timer);
      photoMapInFlight = null;
    }
  })();

  return photoMapInFlight;
}

function setCachedSvg(key: string, svg: string): void {
  if (svgCache.size >= MAX_SVG_CACHE_ENTRIES) {
    const oldestKey = svgCache.keys().next().value;
    if (oldestKey) {
      svgCache.delete(oldestKey);
    }
  }
  svgCache.set(key, svg);
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ fplId: string }> }
): Promise<NextResponse> {
  const { fplId: rawFplId } = await context.params;
  const fplId = Number(rawFplId);
  if (!Number.isInteger(fplId) || fplId <= 0) {
    return NextResponse.json({ error: 'Invalid fplId' }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const primary = normalizeHexColor(searchParams.get('primary'), '#10B981');
  const secondary = normalizeHexColor(searchParams.get('secondary'), '#0F172A');
  const trim = normalizeHexColor(searchParams.get('trim'), '#34D399');

  const cacheKey = `${fplId}:${primary}:${secondary}:${trim}`;
  const cachedSvg = svgCache.get(cacheKey);
  if (cachedSvg) {
    return new NextResponse(cachedSvg, {
      status: 200,
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      },
    });
  }

  try {
    const photoMap = await getFplPhotoMap();
    const photoCode = photoMap.get(fplId);
    if (!photoCode) {
      return NextResponse.json({ error: 'Player headshot not found' }, { status: 404 });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    let pngBytes: Uint8Array;
    try {
      const photoRes = await fetch(`${PL_PHOTO_BASE_URL}/p${photoCode}.png`, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'SplitPitch/1.0 (+https://splitpitch.app)',
        },
        next: { revalidate: 86400 },
      });
      if (!photoRes.ok) {
        return NextResponse.json({ error: 'Headshot image unavailable' }, { status: 404 });
      }
      const arrayBuf = await photoRes.arrayBuffer();
      pngBytes = new Uint8Array(arrayBuf);
    } finally {
      clearTimeout(timer);
    }

    const svg = renderPixelPortraitSvg(pngBytes, { primary, secondary, trim });
    setCachedSvg(cacheKey, svg);

    return new NextResponse(svg, {
      status: 200,
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      },
    });
  } catch (err) {
    console.error(`[avatars/${fplId}] Failed to generate pixel portrait:`, err);
    return NextResponse.json({ error: 'Portrait generation failed' }, { status: 404 });
  }
}
