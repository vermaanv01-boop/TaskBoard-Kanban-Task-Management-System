import { Router } from 'express';
import db from '../db.js';
import { requireAuth } from '../auth.js';
import { getTaskForUser, getComment } from '../ownership.js';

const router = Router();
router.use(requireAuth);

router.delete('/:commentId', (req, res) => {
  const comment = getComment(req.params.commentId);
  if (!comment) return res.status(404).json({ error: 'Comment not found' });

  const task = getTaskForUser(comment.task_id, req.user.id);
  if (!task) return res.status(404).json({ error: 'Comment not found' });

  if (String(comment.user_id) !== String(req.user.id)) {
    return res.status(403).json({ error: 'You can only delete your own comments' });
  }

  db.prepare('DELETE FROM comments WHERE id = ?').run(comment.id);
  res.status(204).end();
});

export default router;
