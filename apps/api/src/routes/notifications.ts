import { requireHandleAccess } from '../lib/user-links.js';
import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { config } from '../config.js';
import { notificationStore, NotificationType } from '../services/notifications.js';
import { renderWeeklyDigestHtml } from '../services/email.js';
import { requireClerkUser } from '../middleware/require-clerk-user.js';

export const notificationsRouter = Router();

// GET /api/notifications?userId=... - List notifications & unread count
notificationsRouter.get('/', requireClerkUser, (req: Request, res: Response) => {
  const userId = res.locals.authenticatedUserId as string;
  const notifications = notificationStore.getNotifications(userId);
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return res.json({
    success: true,
    unreadCount,
    notifications,
  });
});

// PATCH /api/notifications/:id/read - Mark one notification as read
notificationsRouter.patch('/:id/read', requireClerkUser, (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = res.locals.authenticatedUserId as string;

  const updated = notificationStore.markAsRead(userId, id);
  return res.json({ success: updated });
});

// POST /api/notifications/mark-all-read - Mark all as read
notificationsRouter.post('/mark-all-read', requireClerkUser, (req: Request, res: Response) => {
  const userId = res.locals.authenticatedUserId as string;
  notificationStore.markAllAsRead(userId);
  return res.json({ success: true });
});

// GET /api/notifications/preferences?userId=... - Get user preferences (FR-35)
notificationsRouter.get('/preferences', requireClerkUser, (req: Request, res: Response) => {
  const userId = res.locals.authenticatedUserId as string;
  const preferences = notificationStore.getPreferences(userId);
  return res.json({ success: true, preferences });
});

// PUT /api/notifications/preferences - Update preferences (FR-35)
notificationsRouter.put('/preferences', requireClerkUser, (req: Request, res: Response) => {
  const updates = { ...req.body };
  delete updates.userId;
  const preferences = notificationStore.updatePreferences(res.locals.authenticatedUserId, updates);
  return res.json({ success: true, preferences });
});

// POST /api/notifications/create - Emit an in-app alert (FR-33)
notificationsRouter.post('/create', requireClerkUser, async (req: Request, res: Response) => {
  const { type, title, message, link, emailRecipient } = req.body;
  if (!title || !message) {
    return res.status(400).json({ error: 'title and message are required' });
  }

  const result = await notificationStore.createNotification({
    userId: res.locals.authenticatedUserId,
    type: (type as NotificationType) || 'ai_insight',
    title,
    message,
    link,
    emailRecipient,
  });

  return res.json({ success: true, ...result });
});

// POST /api/notifications/digest/trigger - Send weekly email digest (FR-34)
notificationsRouter.post('/digest/trigger', requireClerkUser, requireHandleAccess((req) => req.body?.handle), async (req: Request, res: Response) => {
  const { handle, email } = req.body;
  if (!handle || !email) {
    return res.status(400).json({ error: 'handle and email are required' });
  }

  const result = await notificationStore.triggerWeeklyDigest(res.locals.authenticatedUserId, handle, email);
  return res.json({
    success: result.success,
    message: result.success ? `Weekly digest successfully sent to <${email}>` : 'Email digest opted out or failed.',
    messageId: result.messageId,
  });
});

// GET /api/notifications/digest/preview - Preview the weekly digest email HTML for an existing ingested account
notificationsRouter.get('/digest/preview', requireHandleAccess((req) => req.query.handle), (req: Request, res: Response) => {
  const handle = (req.query.handle as string)?.toLowerCase().replace(/^@/, '');
  if (!handle) {
    res.setHeader('Content-Type', 'text/html');
    return res.status(400).send('<p style="font-family:sans-serif;padding:24px;color:#64748b;">Specify an account handle: <code>/api/notifications/digest/preview?handle=your_account</code></p>');
  }

  const profFile = path.join(config.localStorageDir, 'profiles', `${handle}.json`);
  const postFile = path.join(config.localStorageDir, 'posts', `${handle}.json`);

  if (!fs.existsSync(profFile) && !fs.existsSync(postFile)) {
    res.setHeader('Content-Type', 'text/html');
    return res.status(404).send(`<p style="font-family:sans-serif;padding:24px;color:#64748b;">No ingested data found for @${handle}. Ingest posts first to preview a performance digest.</p>`);
  }

  let followers = 0;
  let postsCount = 0;
  let totalLikes = 0;
  let totalComments = 0;
  let topPostCaption = '';
  let topPostLikes = 0;

  if (fs.existsSync(profFile)) {
    try {
      const p = JSON.parse(fs.readFileSync(profFile, 'utf-8'));
      followers = p.followers_count || 0;
      postsCount = p.posts_count || 0;
    } catch {}
  }

  if (fs.existsSync(postFile)) {
    try {
      const posts = JSON.parse(fs.readFileSync(postFile, 'utf-8'));
      if (Array.isArray(posts) && posts.length > 0) {
        if (!postsCount) postsCount = posts.length;
        for (const post of posts) {
          const likes = post.likesCount ?? post.likes_count ?? 0;
          const comments = post.commentsCount ?? post.comments_count ?? 0;
          totalLikes += likes;
          totalComments += comments;

          if (likes > topPostLikes) {
            topPostLikes = likes;
            topPostCaption = post.caption || '';
          }
        }
      }
    } catch {}
  }

  const avgER = followers > 0 ? (((totalLikes + totalComments) / followers) * 100).toFixed(2) : '0.00';

  const html = renderWeeklyDigestHtml({
    handle,
    followersCount: followers,
    totalPosts: postsCount,
    totalLikes,
    totalComments,
    avgEngagementRate: avgER,
    topPostCaption,
    topPostLikes,
  });

  res.setHeader('Content-Type', 'text/html');
  return res.send(html);
});
