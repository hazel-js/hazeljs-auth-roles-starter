import { Injectable } from '@hazeljs/core';
import { JwtService } from '@hazeljs/auth';
import type { OAuthCallbackHandler, OAuthCallbackResult, SupportedProvider } from '@hazeljs/oauth';
import { OrganizationsRepository } from '../organizations/organizations.repository';
import { UsersRepository } from '../users/users.repository';

export interface OAuthLoginResult {
  token: string;
  user: {
    id: string;
    email: string;
    name: string;
    role: string;
    organizationId: string;
  };
  isNewUser: boolean;
}

/**
 * Bridges the OAuth callback into the application's auth system.
 *
 * Resolved by the DI container, so JwtService, UsersRepository, and
 * OrganizationsRepository are injected normally.
 *
 * Flow:
 *   1. Look up the user by email.
 *   2. If not found — create a new Organisation (derived from the email domain)
 *      and a new User with role "user".
 *   3. Issue a HazelJS JWT with { sub, role, tenantId } — the same shape that
 *      JwtAuthGuard, RoleGuard, and TenantGuard all expect.
 */
@Injectable()
export class OAuthCallbackHandlerService implements OAuthCallbackHandler {
  constructor(
    private readonly jwtService: JwtService,
    private readonly usersRepo: UsersRepository,
    private readonly orgsRepo: OrganizationsRepository,
  ) {}

  async handle(result: OAuthCallbackResult, _provider: SupportedProvider): Promise<OAuthLoginResult> {
    const { user: oauthUser } = result;

    let user = await this.usersRepo.findByEmail(oauthUser.email);
    const isNewUser = !user;

    if (!user) {
      // Derive an org slug from the email domain (e.g. "alice@acme.com" → "acme-com")
      const domain = oauthUser.email.split('@')[1] ?? 'unknown';
      const slug = domain.replace(/[^a-z0-9]+/gi, '-').toLowerCase();

      let org = await this.orgsRepo.findBySlug(slug);
      if (!org) {
        org = await this.orgsRepo.create({
          name: domain,
          slug,
        });
      }

      user = await this.usersRepo.create({
        email:          oauthUser.email,
        name:           oauthUser.name ?? oauthUser.email.split('@')[0],
        password:       '', // no password for OAuth-only accounts
        role:           'user',
        organizationId: org.id,
      });
    }

    const token = this.jwtService.sign({
      sub:      user.id,
      email:    user.email,
      role:     user.role,
      tenantId: user.organizationId,
    });

    return {
      token,
      user: {
        id:             user.id,
        email:          user.email,
        name:           user.name,
        role:           user.role,
        organizationId: user.organizationId,
      },
      isNewUser,
    };
  }
}
