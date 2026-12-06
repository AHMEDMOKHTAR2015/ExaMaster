import { Injectable, signal } from '@angular/core';

/**
 * The tenant the signed-in user belongs to, for display and for the app's own
 * models. It is never sent to the API, which reads the caller's organization
 * from their user record on every request.
 *
 * Deliberately has no dependencies of its own: the admin services read it, and
 * `AuthService` imports their barrel, so reading `AuthService` from here would
 * be a module cycle. The data flows the other way instead, with `AuthService` as
 * the sole writer (see `AuthService.setCurrentUser`).
 */
/**
 * Thrown when a service asks for the tenant and there isn't one.
 *
 * A distinct type because the same absence means two very different things, and
 * only one of them is a fault:
 *
 * - `signed-out` — the user left while a load was still in flight. Expected:
 *   an async chain started before sign-out resumes afterwards, asks for the
 *   next page, and finds the session gone. There is no correct answer and
 *   nobody to show one to, so the right response is to abandon the work
 *   quietly.
 * - `unresolved` — somebody is signed in but carries no `tenantId`. That is a
 *   real defect, and it must stay loud.
 */
export class TenantUnavailableError extends Error {
  constructor(
    readonly context: string,
    readonly reason: 'signed-out' | 'unresolved'
  ) {
    super(
      reason === 'signed-out'
        ? `${context}: the session ended before this request could run.`
        : `${context}: no tenant resolved for the current user.`
    );
    this.name = 'TenantUnavailableError';
    Object.setPrototypeOf(this, TenantUnavailableError.prototype);
  }
}

/**
 * Whether a failure is explained by the session having ended rather than by
 * anything being wrong.
 *
 * Signing out clears the tenant synchronously, and the app shell swaps its
 * `router-outlet` the moment `isAuthenticated()` flips — which re-creates
 * whatever admin screen was open, against the route that is still active until
 * the navigation to `/login` completes. That fresh instance loads in its
 * constructor, hits `requireTenantId()` with nothing there, and fails. It is
 * expected, the user is already on their way to the login screen, and nothing
 * they could do would change it, so it must not be reported as an error.
 *
 * Deliberately narrow: only the `signed-out` reason. `unresolved` means a
 * signed-in user whose tenant genuinely failed to resolve, which is a real
 * fault and must still surface.
 */
export function isSessionEndedError(error: unknown): boolean {
  return error instanceof TenantUnavailableError && error.reason === 'signed-out';
}

@Injectable({ providedIn: 'root' })
export class TenantContextService {
  private readonly _tenantId = signal<string | null>(null);

  /**
   * Whether a session has ended.
   *
   * `_tenantId` alone cannot say: it is `null` both before anyone signs in and
   * after they sign out, and those two need different treatment (see
   * {@link TenantUnavailableError}). Set by the same `AuthService` writer, so it
   * can never disagree with the tenant it sits beside.
   */
  private readonly _signedOut = signal<boolean>(false);

  /** The current tenant, or `null` when signed out or not yet resolved. */
  readonly tenantId = this._tenantId.asReadonly();

  /** Called only by `AuthService`, whenever the signed-in user changes. */
  setTenantId(tenantId: string | null): void {
    this._tenantId.set(tenantId);
  }

  /**
   * Called only by `AuthService`, alongside {@link setTenantId}, to record
   * whether the absence of a tenant is because the user left.
   */
  setSignedOut(signedOut: boolean): void {
    this._signedOut.set(signedOut);
  }

  /** True when there is a tenant. Never throws. */
  hasTenant(): boolean {
    return this._tenantId() !== null;
  }

  /**
   * The current tenant, or a thrown error when there isn't one.
   *
   * A placeholder for a missing tenant would be taken for a real organization,
   * so failing loudly is the only safe option.
   *
   * @param context label of the calling service, for the error message.
   */
  requireTenantId(context: string): string {
    const tenantId = this._tenantId();
    if (!tenantId) {
      throw new TenantUnavailableError(context, this._signedOut() ? 'signed-out' : 'unresolved');
    }
    return tenantId;
  }
}
