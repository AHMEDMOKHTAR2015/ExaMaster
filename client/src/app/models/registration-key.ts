import { RegistrationKeyStatus } from '../shared/registration-key-status';

export interface RegistrationKey {
  /** The API's id for the key (what the admin screens address). */
  id: string;
  /** What a family types to register: the app's original key uuid, kept by the import. */
  code?: string;
  active: boolean;
  /**
   * The organization an account registering with this key joins.
   *
   * Keys stay in a top-level collection because they are read *before* the
   * caller has a tenant — discovering it is the point. That makes this field
   * the root of trust for the whole registration path: the server gives a
   * self-registered user the key's organization and role, never ones they
   * claim.
   */
  tenantId?: string;
  expiresAt?: number; // Optional - undefined means never expires (for applicationAdmin keys)
  role?: 'userAdmin' | 'applicationAdmin';
  // The following fields are only used for userAdmin keys (parent/child registration)
  parentId?: string;
  usedByParentAt?: number;
  childUseCount?: number;
  maxChildUses?: number;
  /**
   * The key's status, as the API reports it. The API derives it from the key
   * whenever it is asked and never stores it, so it cannot go stale.
   *
   * Optional: without it, the app works it out by the same rule — see
   * `shared/registration-key-status.ts`.
   */
  status?: RegistrationKeyStatus;
}
