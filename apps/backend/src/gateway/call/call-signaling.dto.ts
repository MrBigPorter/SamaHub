import { CallMediaType, CallEndReason } from '@samahub/shared';

/**
 * Base payload for all call signaling messages.
 */
export class BaseCallDto {
  sessionId!: string;
  targetId!: string;
}

/**
 * 1. Call Invite (Offer SDP)
 */
export class CallInviteDto extends BaseCallDto {
  mediaType!: CallMediaType;
  sdp!: string;
}

/**
 * 2. Call Accept (Answer SDP)
 */
export class CallAcceptDto extends BaseCallDto {
  sdp!: string;
}

/**
 * 3. ICE Candidate Exchange
 */
export class CallIceCandidateDto extends BaseCallDto {
  candidate!: string;
  sdpMid!: string;
  sdpMLineIndex!: number;
}

/**
 * 4. Call End / Reject / Cancel
 */
export class CallEndDto extends BaseCallDto {
  reason!: CallEndReason;
  conversationId?: string;
  mediaType?: CallMediaType;
  duration?: number;
  startedAt?: number;
}

/**
 * 5. Ringing indicator
 */
export class CallRingingDto extends BaseCallDto {}
