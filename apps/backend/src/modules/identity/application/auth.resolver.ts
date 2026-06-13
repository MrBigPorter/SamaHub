import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AuthService } from './auth.service';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Public } from '../../../common/decorators/public.decorator';
import { AuthPayload, TokenPayload, UserProfile } from './auth.dto';

@Resolver()
export class AuthResolver {
  constructor(private authService: AuthService) {}

  @Public()
  @Mutation(() => AuthPayload, { name: 'register' })
  async register(
    @Args('phone') phone: string,
    @Args('password') password: string,
    @Args('nickname') nickname: string,
  ): Promise<AuthPayload> {
    return this.authService.register(phone, password, nickname);
  }

  @Public()
  @Mutation(() => AuthPayload, { name: 'login' })
  async login(
    @Args('phone') phone: string,
    @Args('password') password: string,
  ): Promise<AuthPayload> {
    return this.authService.login(phone, password);
  }

  @Public()
  @Mutation(() => TokenPayload, { name: 'refreshToken' })
  async refreshToken(
    @Args('refreshToken') refreshToken: string,
  ): Promise<TokenPayload> {
    return this.authService.refreshToken(refreshToken);
  }

  @Mutation(() => Boolean, { name: 'logout' })
  async logout(
    @CurrentUser() user: any,
    @Args('refreshToken') refreshToken: string,
  ): Promise<boolean> {
    return this.authService.logout(user.id, refreshToken);
  }

  @Query(() => UserProfile, { name: 'me' })
  async me(@CurrentUser() user: any): Promise<UserProfile> {
    return this.authService.getProfile(user.id);
  }

  @Mutation(() => UserProfile, { name: 'updateProfile' })
  async updateProfile(
    @CurrentUser() user: any,
    @Args('nickname', { nullable: true }) nickname?: string,
    @Args('avatar', { nullable: true }) avatar?: string,
  ): Promise<UserProfile> {
    return this.authService.updateProfile(user.id, { nickname, avatar });
  }
}
