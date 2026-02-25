import { Router } from 'express';
import { socialManager } from '../core/SocialManager.js';

const router = Router();

/** GET /api/social/room/:roomId — room info + recent messages (for page reload) */
router.get('/room/:roomId', (req, res) => {
  const { roomId } = req.params;
  const info = socialManager.getRoomInfo(roomId.toUpperCase());
  if (!info) return res.status(404).json({ error: `Room "${roomId}" not found.` });
  res.json(info);
});

/** GET /api/social/rooms — list all active room IDs (debug/admin) */
router.get('/rooms', (req, res) => {
  const rooms = [];
  socialManager.rooms.forEach((room) => {
    rooms.push({
      id: room.id,
      name: room.name,
      participants: room.participants.length,
      online: room.participants.filter(p => p.online).length,
      messageCount: room.messages.length,
      createdAt: room.createdAt,
    });
  });
  res.json({ rooms });
});

export default router;
