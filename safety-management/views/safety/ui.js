import { isAdmin, isOfficer, isSupervisor } from '../../middleware/role.js';

export function safetyView(req) {
  if (isOfficer(req)) return {
    template: 'safety/safety-officer', title: 'Safety Officer Dashboard', role: isAdmin(req) ? 'System Administrator' : 'Safety Officer',
    subtitle: 'Incidents, inspections, hazards, corrective actions and site compliance.'
  };
  if (isSupervisor(req)) return {
    template: 'safety/site-supervisor', title: 'Site Supervisor Dashboard', role: 'Site Supervisor',
    subtitle: 'Monitor site risks and report hazards or incidents for your assigned projects.'
  };
  return {
    template: 'safety/worker', title: 'Worker Safety Dashboard', role: 'Worker',
    subtitle: 'Report a safety concern and check your own safety information.'
  };
}
