import { getPublicRuleCatalog } from '../engine/rules.js';

export function getRules(req, res) {
  const rules = getPublicRuleCatalog();
  return res.json({
    ok: true,
    data: rules,
  });
}
