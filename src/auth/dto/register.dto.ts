export interface RegisterDto {
  name: string;
  email: string;
  password: string;
  /** Creates a new organisation with this name; ignored if orgSlug provided. */
  orgName?: string;
  /** Joins an existing organisation by its slug. */
  orgSlug?: string;
}
