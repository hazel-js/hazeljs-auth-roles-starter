import { Injectable } from '@hazeljs/core';
import { JwtService } from '@hazeljs/auth';
import * as bcrypt from 'bcryptjs';
import { OrganizationsRepository } from '../organizations/organizations.repository';
import { UsersRepository } from '../users/users.repository';
import { User, UserRole } from '../users/user.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AppAuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly usersRepo: UsersRepository,
    private readonly orgsRepo: OrganizationsRepository,
  ) {}

  async register(dto: RegisterDto): Promise<{ token: string; user: Omit<User, 'password'> }> {
    const existing = await this.usersRepo.findByEmail(dto.email);
    if (existing) {
      throw Object.assign(new Error('Email already registered'), { statusCode: 409 });
    }

    let organizationId: string;

    if (dto.orgSlug) {
      const org = await this.orgsRepo.findBySlug(dto.orgSlug);
      if (!org) {
        throw Object.assign(new Error(`Organisation "${dto.orgSlug}" not found`), { statusCode: 404 });
      }
      organizationId = org.id;
    } else if (dto.orgName) {
      const slug = dto.orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const existingOrg = await this.orgsRepo.findBySlug(slug);
      if (existingOrg) {
        throw Object.assign(new Error(`Organisation slug "${slug}" already taken`), { statusCode: 409 });
      }
      const org = await this.orgsRepo.create({ name: dto.orgName, slug });
      organizationId = org.id;
    } else {
      throw Object.assign(new Error('Provide orgName (create) or orgSlug (join)'), { statusCode: 400 });
    }

    const hashed = await bcrypt.hash(dto.password, 10);
    const user = await this.usersRepo.create({
      name: dto.name,
      email: dto.email,
      password: hashed,
      role: 'user' as UserRole,
      organizationId,
    });

    const token = this.issueToken(user);
    const { password: _pw, ...safeUser } = user as User & { password: string };
    return { token, user: safeUser };
  }

  async login(dto: LoginDto): Promise<{ token: string; user: Omit<User, 'password'> }> {
    const user = await this.usersRepo.findByEmailWithPassword(dto.email);
    if (!user) {
      throw Object.assign(new Error('Invalid credentials'), { statusCode: 401 });
    }

    const valid = await bcrypt.compare(dto.password, user.password);
    if (!valid) {
      throw Object.assign(new Error('Invalid credentials'), { statusCode: 401 });
    }

    const token = this.issueToken(user);
    const { password: _pw, ...safeUser } = user as User & { password: string };
    return { token, user: safeUser };
  }

  private issueToken(user: User): string {
    return this.jwtService.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.organizationId,
    });
  }
}
