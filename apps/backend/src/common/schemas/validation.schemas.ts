import { z } from 'zod';

// ─── Identity ───

export const registerSchema = z.object({
  phone: z
    .string()
    .min(10, 'Phone number must be at least 10 digits')
    .max(20, 'Phone number too long')
    .regex(/^\+?[1-9]\d{9,19}$/, 'Invalid phone number format'),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(64, 'Password too long')
    .regex(
      /^(?=.*[a-zA-Z])(?=.*\d)/,
      'Password must contain at least one letter and one number',
    ),
  nickname: z
    .string()
    .min(1, 'Nickname is required')
    .max(30, 'Nickname too long')
    .regex(
      /^[\p{L}\p{N}_\s\-]+$/u,
      'Nickname can only contain letters, numbers, underscores, spaces, and hyphens',
    ),
});

export const loginSchema = z.object({
  phone: z
    .string()
    .min(10, 'Phone number must be at least 10 digits')
    .max(20, 'Phone number too long'),
  password: z.string().min(1, 'Password is required').max(64, 'Password too long'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

// ─── Chat ───

export const sendMessageSchema = z.object({
  conversationId: z.string().length(32, 'Invalid conversation ID'),
  content: z
    .string()
    .min(1, 'Message content cannot be empty')
    .max(5000, 'Message content too long'),
  type: z
    .number()
    .int()
    .min(0, 'Invalid message type')
    .max(10, 'Invalid message type')
    .optional()
    .default(0),
  meta: z
    .string()
    .max(2000, 'Message meta too long')
    .optional()
    .nullable()
    .default(null),
});

export const createConversationSchema = z.object({
  participantIds: z
    .array(z.string().length(32, 'Invalid participant ID'))
    .min(1, 'At least one participant required')
    .max(100, 'Too many participants'),
  name: z
    .string()
    .max(100, 'Conversation name too long')
    .optional()
    .nullable()
    .default(null),
});

// ─── Group ───

export const createGroupSchema = z.object({
  name: z
    .string()
    .min(1, 'Group name is required')
    .max(50, 'Group name too long'),
  description: z
    .string()
    .max(500, 'Description too long')
    .optional()
    .default(''),
  avatar: z
    .string()
    .max(500, 'Avatar URL too long')
    .optional()
    .nullable()
    .default(null),
  memberIds: z
    .array(z.string().length(32, 'Invalid member ID'))
    .min(1, 'At least one member required')
    .max(200, 'Too many members'),
});

// ─── Contact ───

export const sendFriendRequestSchema = z.object({
  targetUserId: z.string().length(32, 'Invalid user ID'),
  message: z
    .string()
    .max(200, 'Friend request message too long')
    .optional()
    .default(''),
});

// ─── File ───

export const getUploadTokenSchema = z.object({
  module: z.enum(['avatar', 'message', 'group', 'post'], {
    errorMap: () => ({ message: 'Invalid module. Must be one of: avatar, message, group, post' }),
  }),
  fileName: z
    .string()
    .min(1, 'File name is required')
    .max(255, 'File name too long')
    .regex(/^[\w\-. ]+$/, 'Invalid file name characters'),
  mimeType: z
    .string()
    .min(1, 'MIME type is required')
    .max(100, 'MIME type too long'),
});

// ─── Notification ───

export const registerPushTokenSchema = z.object({
  pushToken: z
    .string()
    .min(1, 'Push token is required')
    .max(512, 'Push token too long'),
  platform: z.enum(['ios', 'android', 'web'], {
    errorMap: () => ({ message: 'Platform must be one of: ios, android, web' }),
  }),
});

// ─── Type exports ───

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type CreateGroupInput = z.infer<typeof createGroupSchema>;
