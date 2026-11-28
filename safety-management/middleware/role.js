export function isAdmin(req) { return req.identity?.roles.includes('System Administrator') || false; }
export function isOfficer(req) { return isAdmin(req) || req.identity?.roles.includes('Safety Officer') || false; }
export function isSupervisor(req) { return req.identity?.roles.includes('Site Supervisor') || false; }
export function isWorker(req) { return req.identity?.roles.includes('Worker') || false; }
export function canReport(req) { return isOfficer(req) || req.identity?.permissions.includes('safety.report') || false; }
export function requireSafety(req, res, next) {
  const i = req.identity;
  if (i && (isOfficer(req) || i.permissions.includes('safety.view') || i.permissions.includes('safety.report'))) return next();
  return res.status(403).json({ message: 'You do not have access to Safety Management.' });
}
