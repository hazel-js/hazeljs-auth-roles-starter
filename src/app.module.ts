import { HazelModule } from '@hazeljs/core';
import { ConfigModule } from '@hazeljs/config';
import { TypeOrmModule } from '@hazeljs/typeorm';
import { OAuthModule } from '@hazeljs/oauth';
import { CaslModule } from '@hazeljs/casl';
import { Organization } from './organizations/organization.entity';
import { User } from './users/user.entity';
import { Task } from './tasks/task.entity';
import { AuthModule } from './auth/auth.module';
import { TasksModule } from './tasks/tasks.module';
import { MembersModule } from './members/members.module';
import { OAuthCallbackHandlerService } from './auth/oauth-callback.handler';
import { AppAbilityFactory } from './casl/app-ability.factory';

@HazelModule({
  imports: [
    ConfigModule.forRoot({ envFilePath: '.env' }),

    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      entities: [Organization, User, Task],
      synchronize: process.env.DB_SYNCHRONIZE === 'true',
      logging: process.env.NODE_ENV === 'development',
    }),

    AuthModule,

    // Attribute-level (record-level) authorization — powers ownership checks in TasksService.
    // CaslModule.forRoot() registers AppAbilityFactory + CaslService in the singleton container.
    CaslModule.forRoot({ abilityFactory: AppAbilityFactory }),

    // Social login — OAuthController mounts GET /auth/:provider + /auth/:provider/callback.
    // OAuthCallbackHandlerService issues a HazelJS JWT after the provider handshake,
    // so the response is { token, user } instead of the raw OAuth tokens.
    OAuthModule.forRoot({
      providers: {
        google: {
          clientId:     process.env.GOOGLE_CLIENT_ID     ?? '',
          clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
          redirectUri:  process.env.GOOGLE_REDIRECT_URI  ?? 'http://localhost:3000/auth/google/callback',
        },
        github: {
          clientId:     process.env.GITHUB_CLIENT_ID     ?? '',
          clientSecret: process.env.GITHUB_CLIENT_SECRET ?? '',
          redirectUri:  process.env.GITHUB_REDIRECT_URI  ?? 'http://localhost:3000/auth/github/callback',
        },
      },
      callbackHandler: OAuthCallbackHandlerService,
    }),

    TasksModule,
    MembersModule,
  ],
})
export class AppModule {}
