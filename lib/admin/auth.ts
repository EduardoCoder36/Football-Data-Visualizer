import { createServerSupabaseClient } from '@/lib/supabase/server';

export function normalizeEmail(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

export function getConfiguredAdminEmail(): string {
  return normalizeEmail(process.env.ADMIN_EMAIL);
}

export function isAllowlistedAdminEmail(email: string | null | undefined): boolean {
  const configured = getConfiguredAdminEmail();
  const candidate = normalizeEmail(email);
  if (!configured || !candidate) return false;
  return candidate === configured;
}

export type VerifiedAdminResult =
  | {
      status: 'authorized';
      email: string;
    }
  | {
      status: 'unauthenticated';
    }
  | {
      status: 'unauthorized';
      email: string | null;
    }
  | {
      status: 'misconfigured';
      reason: string;
    };

/**
 * Verifies the caller's identity on the server using `supabase.auth.getClaims()`
 * (never `getSession()`) and checks the verified email claim against the
 * server-only `ADMIN_EMAIL` allowlist.
 */
export async function verifyAdminAccess(): Promise<VerifiedAdminResult> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return {
      status: 'misconfigured',
      reason: 'Supabase public environment variables are not configured.',
    };
  }

  if (!getConfiguredAdminEmail()) {
    return {
      status: 'misconfigured',
      reason: 'Server-only ADMIN_EMAIL environment variable is not configured.',
    };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims) {
    return { status: 'unauthenticated' };
  }

  const rawEmail =
    typeof data.claims.email === 'string' ? data.claims.email : null;
  const normalizedEmail = normalizeEmail(rawEmail);

  if (!normalizedEmail || !isAllowlistedAdminEmail(normalizedEmail)) {
    return {
      status: 'unauthorized',
      email: normalizedEmail || null,
    };
  }

  return {
    status: 'authorized',
    email: normalizedEmail,
  };
}
