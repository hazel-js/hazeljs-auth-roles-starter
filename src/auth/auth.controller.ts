import { Controller, Get, Post, Body, UseGuards } from '@hazeljs/core';
import { JwtAuthGuard, CurrentUser } from '@hazeljs/auth';
import { AppAuthService } from './auth.service';
import { UsersRepository } from '../users/users.repository';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Controller('/auth')
export class AuthController {
  constructor(
    private readonly authService: AppAuthService,
    private readonly usersRepo: UsersRepository,
  ) {}

  /**
   * Register a new user.
   * Supply orgName to create a fresh organisation, or orgSlug to join an existing one.
   *
   * POST /auth/register
   * Body: { name, email, password, orgName? | orgSlug? }
   */
  @Post('/register')
  register(@Body() body: RegisterDto) {
    return this.authService.register(body);
  }

  /**
   * Exchange credentials for a JWT.
   *
   * POST /auth/login
   * Body: { email, password }
   */
  @Post('/login')
  login(@Body() body: LoginDto) {
    return this.authService.login(body);
  }

  /**
   * Return the profile of the currently authenticated user.
   *
   * GET /auth/me   (requires Bearer token)
   */
  @UseGuards(JwtAuthGuard)
  @Get('/me')
  async me(@CurrentUser('sub') userId: string) {
    const user = await this.usersRepo.findById(userId);
    if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });
    return user;
  }
}
