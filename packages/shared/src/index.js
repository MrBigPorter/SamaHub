"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CallEndReason = exports.CallMediaType = exports.UserStatus = exports.FriendRequestStatus = exports.ContactStatus = exports.ChatMemberRole = exports.MessageType = exports.ConversationStatus = exports.ConversationType = exports.SocketEvents = void 0;
var SocketEvents;
(function (SocketEvents) {
    SocketEvents["MESSAGE_CREATED"] = "message_created";
    SocketEvents["MESSAGE_RECALLED"] = "message_recalled";
    SocketEvents["MESSAGE_DELETED"] = "message_deleted";
    SocketEvents["CONVERSATION_READ"] = "conversation_read";
    SocketEvents["CONVERSATION_UPDATED"] = "conversation_updated";
    SocketEvents["MEMBER_JOINED"] = "member_joined";
    SocketEvents["MEMBER_LEFT"] = "member_left";
    SocketEvents["MEMBER_KICKED"] = "member_kicked";
    SocketEvents["MEMBER_MUTED"] = "member_muted";
    SocketEvents["GROUP_UPDATED"] = "group_updated";
    SocketEvents["GROUP_DISBANDED"] = "group_disbanded";
    SocketEvents["FRIEND_REQUEST_SENT"] = "friend_request_sent";
    SocketEvents["FRIEND_REQUEST_HANDLED"] = "friend_request_handled";
    SocketEvents["CONVERSATION_ADDED"] = "conversation_added";
    SocketEvents["GROUP_APPLY"] = "group_apply";
    SocketEvents["GROUP_APPLY_RESULT"] = "group_apply_result";
    SocketEvents["GROUP_REQUEST_HANDLED"] = "group_request_handled";
    SocketEvents["TYPING_START"] = "typing_start";
    SocketEvents["TYPING_STOP"] = "typing_stop";
    SocketEvents["CONTACT_REQUEST"] = "contact_request";
    SocketEvents["CONTACT_REQUEST_HANDLED"] = "contact_request_handled";
})(SocketEvents || (exports.SocketEvents = SocketEvents = {}));
var ConversationType;
(function (ConversationType) {
    ConversationType["GROUP"] = "GROUP";
    ConversationType["DIRECT"] = "DIRECT";
    ConversationType["SUPPORT"] = "SUPPORT";
    ConversationType["BUSINESS"] = "BUSINESS";
})(ConversationType || (exports.ConversationType = ConversationType = {}));
var ConversationStatus;
(function (ConversationStatus) {
    ConversationStatus[ConversationStatus["NORMAL"] = 1] = "NORMAL";
    ConversationStatus[ConversationStatus["ARCHIVED"] = 2] = "ARCHIVED";
    ConversationStatus[ConversationStatus["MUTED"] = 3] = "MUTED";
})(ConversationStatus || (exports.ConversationStatus = ConversationStatus = {}));
var MessageType;
(function (MessageType) {
    MessageType[MessageType["TEXT"] = 0] = "TEXT";
    MessageType[MessageType["IMAGE"] = 1] = "IMAGE";
    MessageType[MessageType["AUDIO"] = 2] = "AUDIO";
    MessageType[MessageType["VIDEO"] = 3] = "VIDEO";
    MessageType[MessageType["FILE"] = 4] = "FILE";
    MessageType[MessageType["LOCATION"] = 5] = "LOCATION";
    MessageType[MessageType["SYSTEM"] = 99] = "SYSTEM";
})(MessageType || (exports.MessageType = MessageType = {}));
var ChatMemberRole;
(function (ChatMemberRole) {
    ChatMemberRole["OWNER"] = "OWNER";
    ChatMemberRole["ADMIN"] = "ADMIN";
    ChatMemberRole["MEMBER"] = "MEMBER";
})(ChatMemberRole || (exports.ChatMemberRole = ChatMemberRole = {}));
var ContactStatus;
(function (ContactStatus) {
    ContactStatus["STRANGER"] = "STRANGER";
    ContactStatus["FRIEND"] = "FRIEND";
    ContactStatus["SENT"] = "SENT";
    ContactStatus["RECEIVED"] = "RECEIVED";
})(ContactStatus || (exports.ContactStatus = ContactStatus = {}));
var FriendRequestStatus;
(function (FriendRequestStatus) {
    FriendRequestStatus[FriendRequestStatus["PENDING"] = 0] = "PENDING";
    FriendRequestStatus[FriendRequestStatus["ACCEPTED"] = 1] = "ACCEPTED";
    FriendRequestStatus[FriendRequestStatus["REJECTED"] = 2] = "REJECTED";
})(FriendRequestStatus || (exports.FriendRequestStatus = FriendRequestStatus = {}));
var UserStatus;
(function (UserStatus) {
    UserStatus[UserStatus["ACTIVE"] = 1] = "ACTIVE";
    UserStatus[UserStatus["DISABLED"] = 0] = "DISABLED";
})(UserStatus || (exports.UserStatus = UserStatus = {}));
var CallMediaType;
(function (CallMediaType) {
    CallMediaType["AUDIO"] = "audio";
    CallMediaType["VIDEO"] = "video";
})(CallMediaType || (exports.CallMediaType = CallMediaType = {}));
var CallEndReason;
(function (CallEndReason) {
    CallEndReason["MISSED"] = "missed";
    CallEndReason["REJECTED"] = "rejected";
    CallEndReason["CANCELLED"] = "cancelled";
    CallEndReason["COMPLETED"] = "completed";
    CallEndReason["FAILED"] = "failed";
})(CallEndReason || (exports.CallEndReason = CallEndReason = {}));
//# sourceMappingURL=index.js.map