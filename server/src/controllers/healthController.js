import { getDatabaseStatus, isDatabaseConnected } from '../config/db.js';
import { getPublicRuleCatalog } from '../engine/rules.js';

export function getHealth(req, res) {
  const db = getDatabaseStatus();
  const connected = isDatabaseConnected();

  return res.status(connected ? 200 : 503).json({
    ok: connected,
    data: {
      service: 'cloudsentry-api',
      status: connected ? 'healthy' : 'degraded',
      uptimeSeconds: Math.round(process.uptime()),
      ruleCount: getPublicRuleCatalog().length,
      database: db,
      mode: 'demonstration-rule-engine',
      timestamp: new Date().toISOString(),
    },
  });
}
