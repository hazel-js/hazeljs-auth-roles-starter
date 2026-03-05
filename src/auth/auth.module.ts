import { Module } from '@hazeljs/core';
import { JwtModule, TenantContext } from '@hazeljs/auth';
import { OrganizationsModule } from '../organizations/organizations.module';
import { UsersModule } from '../users/users.module';
import { AppAuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { OAuthCallbackHandlerService } from './oauth-callback.handler';

@Module({
  imports: [
    JwtModule.forRoot({}),
    OrganizationsModule,
    UsersModule,
  ],
  providers: [AppAuthService, TenantContext, OAuthCallbackHandlerService],
  exports: [AppAuthService, TenantContext, OAuthCallbackHandlerService],
  controllers: [AuthController],
})
export class AuthModule {}
