import type { Request, Response } from 'express';
import { all } from '../db.js';

export function getUser(req: Request, res: Response): void {
  const rows = all('SELECT id, email, name FROM users WHERE id = ?', req.params.id);
  res.json(rows[0] ?? null);
}
