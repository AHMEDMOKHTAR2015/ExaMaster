/**
 * A client organization (a school, or a district buying the platform).
 *
 * Its `id` is the organization's slug. What an organization owns (its classes,
 * users, quizzes, participations, …) is kept apart by the API, which answers
 * every request with the caller's own organization's records only.
 */
export interface Tenant {
  id: string;
  name: string;
  /** `false` suspends the whole organization — e.g. a lapsed subscription. */
  active: boolean;
  plan?: 'trial' | 'standard' | 'enterprise';
  /** Epoch milliseconds, matching `RegistrationKey.expiresAt`. */
  createdAt: number;
  branding?: TenantBranding;
  /** Per-tenant feature toggles, keyed by feature name. */
  featureFlags?: Record<string, boolean>;
}

export interface TenantBranding {
  logoUrl?: string;
  primaryColor?: string;
}
