import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

function normalizeEmail(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function applyCookies(
  source: NextResponse,
  target: NextResponse
): NextResponse {
  source.cookies.getAll().forEach((cookie) => {
    target.cookies.set(cookie);
  });
  return target;
}

export async function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const isLoginRoute = pathname === '/admin/login';

  let supabaseResponse = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL);

  if (!supabaseUrl || !supabaseAnonKey) {
    if (isLoginRoute) {
      return supabaseResponse;
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/admin/login';
    loginUrl.searchParams.set('error', 'misconfigured');
    return NextResponse.redirect(loginUrl);
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  // Always verify identity server-side via getClaims() — never trust getSession().
  const { data, error } = await supabase.auth.getClaims();
  const claimsEmail =
    !error && data?.claims && typeof data.claims.email === 'string'
      ? normalizeEmail(data.claims.email)
      : '';

  const isAuthenticated = Boolean(!error && data?.claims);
  const isAdmin =
    Boolean(adminEmail) && isAuthenticated && claimsEmail === adminEmail;

  if (isLoginRoute) {
    // Allow an already-verified admin who visits /admin/login cleanly to jump straight to /admin.
    if (isAdmin && !searchParams.get('error')) {
      const adminUrl = request.nextUrl.clone();
      adminUrl.pathname = '/admin';
      adminUrl.search = '';
      return applyCookies(supabaseResponse, NextResponse.redirect(adminUrl));
    }
    return supabaseResponse;
  }

  // Protected /admin routes
  if (!adminEmail) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/admin/login';
    loginUrl.searchParams.set('error', 'misconfigured');
    return applyCookies(supabaseResponse, NextResponse.redirect(loginUrl));
  }

  if (!isAuthenticated) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/admin/login';
    loginUrl.search = '';
    return applyCookies(supabaseResponse, NextResponse.redirect(loginUrl));
  }

  if (!isAdmin) {
    // Valid Supabase session, but not the allowlisted maintainer email: sign out and clear cookies.
    await supabase.auth.signOut();
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/admin/login';
    loginUrl.searchParams.set('error', 'unauthorized');
    return applyCookies(supabaseResponse, NextResponse.redirect(loginUrl));
  }

  return supabaseResponse;
}

export const config = {
  matcher: ['/admin', '/admin/:path*'],
};
