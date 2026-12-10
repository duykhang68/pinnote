/**
 * Polar.sh configuration (server-side only — never import from client code;
 * the browser learns readiness from `GET /api/v1/payments/polar/status`).
 *
 * Everything is env-gated: with no credentials configured the module reports
 * `enabled: false` and nothing throws, so the existing QR/bank-transfer
 * activation flow keeps working untouched. Setting the env vars below (and
 * the matching products in the Polar dashboard) flips checkout on.
 *
 *   POLAR_ENV                 'sandbox' (default) | 'production'
 *   POLAR_ACCESS_TOKEN        server token (`polar_oat_…`)
 *   POLAR_WEBHOOK_SECRET      signing secret (`polar_whs_…`)
 *   APP_BASE_URL              public origin for success redirects
 *   POLAR_PRODUCT_PRO_MONTHLY Product ID for the Monthly plan
 *   POLAR_PRODUCT_PRO_YEARLY  Product ID for the Yearly plan
 *   POLAR_PRODUCT_STUDENT     Product ID for the Student plan
 *   POLAR_PRODUCT_LIFETIME    Product ID for the Lifetime plan
 *   POLAR_PRODUCT_PACK_3      optional; falls back to Pro Yearly product
 *   POLAR_API_BASE_URL        optional override (testing / self-hosted mocks)
 */

export type PolarPlanId = 'monthly' | 'yearly' | 'pack-3' | 'student' | 'lifetime' | 'daily-limit' | 'petclub-half-year' | 'petclub-full-year';

export interface PolarReadiness {
  enabled: boolean;
  env: 'sandbox' | 'production';
  consideredProducts: Record<PolarPlanId, boolean>;
  /** Env var NAMES that are still missing (values are never exposed). */
  missing: string[];
}

function serverEnv(): Record<string, string | undefined> {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return proc?.env ?? {};
}

export function getPolarEnvName(): 'sandbox' | 'production' {
  return serverEnv().POLAR_ENV?.trim().toLowerCase() === 'production' ? 'production' : 'sandbox';
}

export function getPolarApiBaseUrl(): string {
  const override = serverEnv().POLAR_API_BASE_URL?.trim().replace(/\/+$/, '');
  if (override) return override;
  return getPolarEnvName() === 'production' ? 'https://api.polar.sh' : 'https://sandbox-api.polar.sh';
}

export function getPolarAccessToken(): string {
  return serverEnv().POLAR_ACCESS_TOKEN?.trim() ?? '';
}

export function getPolarWebhookSecret(): string {
  return serverEnv().POLAR_WEBHOOK_SECRET?.trim() ?? '';
}

export function getAppBaseUrl(requestOrigin?: string): string {
  const configured = serverEnv().APP_BASE_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  return (requestOrigin ?? '').replace(/\/+$/, '');
}

export function getPolarProductId(planId: PolarPlanId): string {
  const env = serverEnv();
  switch (planId) {
    case 'monthly':
      return env.POLAR_PRODUCT_PRO_MONTHLY?.trim() ?? '';
    case 'yearly':
      return env.POLAR_PRODUCT_PRO_YEARLY?.trim() ?? '';
    case 'pack-3':
      return env.POLAR_PRODUCT_PACK_3?.trim() || env.POLAR_PRODUCT_PRO_YEARLY?.trim() || '';
    case 'student':
      return env.POLAR_PRODUCT_STUDENT?.trim() ?? '';
    case 'lifetime':
      return env.POLAR_PRODUCT_LIFETIME?.trim() ?? '';
    case 'daily-limit':
      return env.POLAR_PRODUCT_DAILY_LIMIT?.trim() ?? '';
    case 'petclub-half-year':
      return env.POLAR_PRODUCT_PETCLUB_HALF_YEAR?.trim() ?? '';
    case 'petclub-full-year':
      return env.POLAR_PRODUCT_PETCLUB_FULL_YEAR?.trim() ?? '';
    default:
      return '';
  }
}

const PRODUCT_ENV_NAMES: Record<PolarPlanId, string> = {
  monthly: 'POLAR_PRODUCT_PRO_MONTHLY',
  yearly: 'POLAR_PRODUCT_PRO_YEARLY',
  'pack-3': 'POLAR_PRODUCT_PACK_3',
  student: 'POLAR_PRODUCT_STUDENT',
  lifetime: 'POLAR_PRODUCT_LIFETIME',
  'daily-limit': 'POLAR_PRODUCT_DAILY_LIMIT',
  'petclub-half-year': 'POLAR_PRODUCT_PETCLUB_HALF_YEAR',
  'petclub-full-year': 'POLAR_PRODUCT_PETCLUB_FULL_YEAR',
};

/**
 * Readiness without side effects: checkout is "enabled" when the access
 * token exists and at least one sellable product is configured. Webhook
 * verification additionally needs the webhook secret (reported via missing).
 */
export function getPolarReadiness(): PolarReadiness {
  const missing: string[] = [];
  if (!getPolarAccessToken()) missing.push('POLAR_ACCESS_TOKEN');
  if (!getPolarWebhookSecret()) missing.push('POLAR_WEBHOOK_SECRET');
  const consideredProducts = {} as Record<PolarPlanId, boolean>;
  for (const planId of Object.keys(PRODUCT_ENV_NAMES) as PolarPlanId[]) {
    const configured = Boolean(getPolarProductId(planId));
    consideredProducts[planId] = configured;
    if (!configured && planId !== 'pack-3') missing.push(PRODUCT_ENV_NAMES[planId]);
  }
  const anyProduct = Object.entries(consideredProducts).some(([, ready]) => ready);
  return {
    enabled: Boolean(getPolarAccessToken()) && anyProduct,
    env: getPolarEnvName(),
    consideredProducts,
    missing,
  };
}
