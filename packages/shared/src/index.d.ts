export declare enum SocketEvents {
    MESSAGE_CREATED = "message_created",
    MESSAGE_RECALLED = "message_recalled",
    MESSAGE_DELETED = "message_deleted",
    CONVERSATION_READ = "conversation_read",
    CONVERSATION_UPDATED = "conversation_updated",
    MEMBER_JOINED = "member_joined",
    MEMBER_LEFT = "member_left",
    MEMBER_KICKED = "member_kicked",
    MEMBER_MUTED = "member_muted",
    GROUP_UPDATED = "group_updated",
    GROUP_DISBANDED = "group_disbanded",
    FRIEND_REQUEST_SENT = "friend_request_sent",
    FRIEND_REQUEST_HANDLED = "friend_request_handled",
    CONVERSATION_ADDED = "conversation_added",
    GROUP_APPLY = "group_apply",
    GROUP_APPLY_RESULT = "group_apply_result",
    GROUP_REQUEST_HANDLED = "group_request_handled",
    TYPING_START = "typing_start",
    TYPING_STOP = "typing_stop",
    CONTACT_REQUEST = "contact_request",
    CONTACT_REQUEST_HANDLED = "contact_request_handled"
}
export declare enum ConversationType {
    GROUP = "GROUP",
    DIRECT = "DIRECT",
    SUPPORT = "SUPPORT",
    BUSINESS = "BUSINESS"
}
export declare enum ConversationStatus {
    NORMAL = 1,
    ARCHIVED = 2,
    MUTED = 3
}
export declare enum MessageType {
    TEXT = 0,
    IMAGE = 1,
    AUDIO = 2,
    VIDEO = 3,
    FILE = 4,
    LOCATION = 5,
    SYSTEM = 99
}
export interface MessageMeta {
    width?: number;
    height?: number;
    duration?: number;
    fileName?: string;
    fileSize?: number;
    fileExt?: string;
    lat?: number;
    lng?: number;
    address?: string;
    title?: string;
}
export declare enum ChatMemberRole {
    OWNER = "OWNER",
    ADMIN = "ADMIN",
    MEMBER = "MEMBER"
}
export declare enum ContactStatus {
    STRANGER = "STRANGER",
    FRIEND = "FRIEND",
    SENT = "SENT",
    RECEIVED = "RECEIVED"
}
export declare enum FriendRequestStatus {
    PENDING = 0,
    ACCEPTED = 1,
    REJECTED = 2
}
export declare enum UserStatus {
    ACTIVE = 1,
    DISABLED = 0
}
export declare enum CallMediaType {
    AUDIO = "audio",
    VIDEO = "video"
}
export declare enum CallEndReason {
    MISSED = "missed",
    REJECTED = "rejected",
    CANCELLED = "cancelled",
    COMPLETED = "completed",
    FAILED = "failed"
}
export interface DomainEvent {
    eventName: string;
    aggregateId: string;
    occurredOn: Date;
    payload: Record<string, unknown>;
}
