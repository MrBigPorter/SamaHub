import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BaseDomainEvent } from './domain-event.interface';

@Injectable()
export class EventBusService {
  private readonly logger = new Logger(EventBusService.name);

  constructor(private eventEmitter: EventEmitter2) {}

  async publish(event: BaseDomainEvent): Promise<void> {
    this.logger.debug(`Publishing event: ${event.eventName} (${event.aggregateId})`);
    await this.eventEmitter.emitAsync(event.eventName, event);
  }
}
