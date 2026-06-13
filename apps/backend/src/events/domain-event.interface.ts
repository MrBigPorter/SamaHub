import { DomainEvent as IDomainEvent } from '@samahub/shared';

export abstract class BaseDomainEvent implements IDomainEvent {
  abstract eventName: string;
  abstract aggregateId: string;
  occurredOn: Date = new Date();
  abstract payload: Record<string, unknown>;
}
