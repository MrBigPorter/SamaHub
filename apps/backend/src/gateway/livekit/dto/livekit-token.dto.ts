import { InputType, Field, ObjectType } from '@nestjs/graphql';

@InputType()
export class RequestLiveKitTokenInput {
  @Field()
  sessionId!: string;

  @Field({ nullable: true })
  roomName?: string; // defaults to sessionId if not provided
}

@ObjectType()
export class LiveKitTokenResponse {
  @Field()
  token!: string;

  @Field()
  url!: string;

  @Field()
  roomName!: string;
}
