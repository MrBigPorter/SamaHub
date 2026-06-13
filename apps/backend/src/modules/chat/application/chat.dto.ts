import { Field, ObjectType, Int } from '@nestjs/graphql';

@ObjectType()
export class Conversation {
  @Field()
  id!: string;

  @Field()
  type!: number;

  @Field({ nullable: true })
  name?: string;

  @Field({ nullable: true })
  avatar?: string;

  @Field(() => Int)
  unreadCount!: number;

  @Field({ nullable: true })
  lastMessagePreview?: string;

  @Field({ nullable: true })
  lastMessageAt?: Date;

  @Field()
  createdAt!: Date;

  @Field()
  updatedAt!: Date;
}

@ObjectType()
export class Message {
  @Field()
  id!: string;

  @Field()
  conversationId!: string;

  @Field()
  senderId!: string;

  @Field(() => Int)
  type!: number;

  @Field()
  content!: string;

  @Field({ nullable: true })
  meta?: string;

  @Field({ nullable: true })
  clientTempId?: string;

  @Field(() => Int)
  seqId!: number;

  @Field()
  createdAt!: Date;

  @Field({ nullable: true })
  recalledAt?: Date;

  @Field({ nullable: true })
  deletedAt?: Date;
}

@ObjectType()
export class MessagesResult {
  @Field(() => [Message])
  items!: Message[];

  @Field({ nullable: true })
  nextCursor?: string;

  @Field()
  hasMore!: boolean;
}

@ObjectType()
export class BusinessChatResult {
  @Field()
  conversationId!: string;

  @Field()
  type!: string;
}
