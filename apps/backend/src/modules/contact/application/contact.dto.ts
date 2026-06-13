import { Field, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class Contact {
  @Field()
  id!: string;

  @Field()
  userId!: string;

  @Field()
  nickname!: string;

  @Field({ nullable: true })
  avatar?: string;

  @Field()
  status!: number;

  @Field()
  createdAt!: Date;
}

@ObjectType()
export class FriendRequest {
  @Field()
  id!: string;

  @Field()
  fromUserId!: string;

  @Field()
  toUserId!: string;

  @Field({ nullable: true })
  message?: string;

  @Field()
  status!: string;

  @Field()
  createdAt!: Date;

  @Field({ nullable: true })
  handledAt?: Date;
}
