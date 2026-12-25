import { Router } from 'express';
import { getSiteState } from '../db.js';

import { isPublicResource } from '../resources.js';

const router = Router();
router.get('/', async (_req, res) => {
  const state = await getSiteState();
  res.set('Cache-Control', 'no-store').json({
    profile: state.profile,
    content: (state.content || []).filter((item) => item.published),
    resources: (state.resources || []).filter((item) => isPublicResource(item, state.resources || [])),
    announcements: (state.announcements || []).filter((item) => item.published),
    theme: state.theme || { accent: '#2563eb', mode: 'dark' },
  });
});
export default router;
