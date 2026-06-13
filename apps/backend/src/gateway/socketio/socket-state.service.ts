import { Injectable } from '@nestjs/common';
import { Server } from 'socket.io';

/**
 * Holds the Socket.IO server instance for sharing between
 * the gateway and event handler registry.
 */
@Injectable()
export class SocketStateService {
  private _server: Server | null = null;

  get server(): Server {
    if (!this._server) {
      throw new Error('Socket.IO server not initialized yet');
    }
    return this._server;
  }

  setServer(server: Server): void {
    this._server = server;
  }
}
