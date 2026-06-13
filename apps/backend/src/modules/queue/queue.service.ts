import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

export interface QueueStats {
  name: string;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  isPaused: boolean;
  total: number;
}

export interface JobStats {
  type: string;
  count: number;
  lastCompleted?: Date;
  lastFailed?: Date;
  avgProcessingTime?: number;
}

export interface QueueMonitoringResponse {
  queues: QueueStats[];
  timestamp: Date;
  totalJobs: number;
}

@Injectable()
export class QueueService {
  private readonly logger = new Logger(QueueService.name);
  private readonly queueNames = ['blog-ai', 'avatar', 'group_settlement'];

  constructor(
    @InjectQueue('blog-ai') private blogAiQueue: Queue,
    @InjectQueue('avatar') private avatarQueue: Queue,
    @InjectQueue('group_settlement') private settlementQueue: Queue,
  ) {}

  async getQueueStats(): Promise<QueueMonitoringResponse> {
    const queuePromises = this.queueNames.map((name) =>
      this.getQueueStatsByName(name),
    );
    const queues = await Promise.all(queuePromises);
    const totalJobs = queues.reduce((sum, q) => sum + q.total, 0);

    return {
      queues,
      timestamp: new Date(),
      totalJobs,
    };
  }

  private async getQueueStatsByName(queueName: string): Promise<QueueStats> {
    let queue: Queue;
    switch (queueName) {
      case 'blog-ai':
        queue = this.blogAiQueue;
        break;
      case 'avatar':
        queue = this.avatarQueue;
        break;
      case 'group_settlement':
        queue = this.settlementQueue;
        break;
      default:
        throw new Error(`Unknown queue: ${queueName}`);
    }

    try {
      const [waiting, active, completed, failed, delayed, isPaused] =
        await Promise.all([
          queue.getWaitingCount(),
          queue.getActiveCount(),
          queue.getCompletedCount(),
          queue.getFailedCount(),
          queue.getDelayedCount(),
          queue.isPaused(),
        ]);

      const total = waiting + active + completed + failed + delayed;

      return {
        name: queueName,
        waiting,
        active,
        completed,
        failed,
        delayed,
        isPaused,
        total,
      };
    } catch (error) {
      this.logger.error(`Failed to get stats for queue ${queueName}:`, error);
      return {
        name: queueName,
        waiting: 0,
        active: 0,
        completed: 0,
        failed: 0,
        delayed: 0,
        isPaused: false,
        total: 0,
      };
    }
  }

  async pauseQueue(queueName: string): Promise<boolean> {
    try {
      const queue = this.getQueueByName(queueName);
      await queue.pause();
      this.logger.log(`Queue ${queueName} paused`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to pause queue ${queueName}:`, error);
      return false;
    }
  }

  async resumeQueue(queueName: string): Promise<boolean> {
    try {
      const queue = this.getQueueByName(queueName);
      await queue.resume();
      this.logger.log(`Queue ${queueName} resumed`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to resume queue ${queueName}:`, error);
      return false;
    }
  }

  async cleanQueue(
    queueName: string,
    grace: number = 1000 * 60 * 60 * 24,
  ): Promise<number> {
    try {
      const queue = this.getQueueByName(queueName);
      const completedJobs = await queue.clean(grace, 1000, 'completed');
      const completedCount = Array.isArray(completedJobs)
        ? completedJobs.length
        : 0;
      const failedJobs = await queue.clean(grace, 1000, 'failed');
      const failedCount = Array.isArray(failedJobs) ? failedJobs.length : 0;

      this.logger.log(
        `Cleaned ${completedCount} completed and ${failedCount} failed jobs from queue ${queueName}`,
      );
      return completedCount + failedCount;
    } catch (error) {
      this.logger.error(`Failed to clean queue ${queueName}:`, error);
      return 0;
    }
  }

  private getQueueByName(queueName: string): Queue {
    switch (queueName) {
      case 'blog-ai':
        return this.blogAiQueue;
      case 'avatar':
        return this.avatarQueue;
      case 'group_settlement':
        return this.settlementQueue;
      default:
        throw new Error(`Unknown queue: ${queueName}`);
    }
  }
}
