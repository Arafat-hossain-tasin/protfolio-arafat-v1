import { Router } from 'express';
import { getSiteState } from '../db.js';

const router = Router();
function isPublicResource(item, all) {
  if (!item.published || item.visibility !== 'public') return false;
  let parent = item.parentId;
  while (parent) {
    const folder = all.find(entry => entry.id === parent);
    if (!folder || folder.visibility !== 'public' || !folder.published) return false;
    parent = folder.parentId;
  }
  return true;
}
router.get('/', (_req, res) => {
  const state = getSiteState();
  res.set('Cache-Control', 'no-store').json({
    profile: state.profile,
    content: (state.content || []).filter(item => item.published),
    resources: (state.resources || []).filter(item => isPublicResource(item, state.resources || [])),
    announcements: (state.announcements || []).filter(item => item.published),
    theme: state.theme || { accent: '#2563eb', mode: 'dark' },
  });
});
export default router;
