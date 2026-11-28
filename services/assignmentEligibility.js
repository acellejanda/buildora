import { select, problem, supervisorApi } from './buildoraApi.js';

export function assignmentEligibilityIssue({ inspection, certifications, today, startDate }) {
  if (!inspection || inspection.inspection_status !== 'Passed') {
    return 'Cannot assign worker: the latest site inspection must be Passed. Complete the site inspection first.';
  }
  if (!certifications.length) {
    return 'Cannot assign worker: add a valid worker certificate before creating an assignment.';
  }
  const validOn = startDate > today ? startDate : today;
  const validFrom = startDate < today ? startDate : today;
  const invalid = certifications.find(cert => cert.certification_status !== 'Active'
    || !cert.issue_date || cert.issue_date > validFrom
    || (cert.expiration_date && cert.expiration_date < validOn));
  if (invalid) {
    return `Cannot assign worker: ${invalid.certification_name} is expired, revoked, or not valid on the assignment start date. Update the worker's certificate first.`;
  }
  return null;
}

export async function requireAssignmentEligibility(workerId, projectId, startDate, transaction) {
  const today = supervisorApi.manilaDate();
  const lock = transaction ? ' FOR UPDATE' : '';
  const [inspection] = await select(`SELECT id, inspection_status FROM safety_inspections
    WHERE project_id=:projectId AND inspection_date<=:today
    ORDER BY inspection_date DESC, id DESC LIMIT 1${lock}`, { projectId, today }, transaction);
  const certifications = await select(`SELECT certification_name, certification_status,
    DATE_FORMAT(issue_date, '%Y-%m-%d') AS issue_date,
    DATE_FORMAT(expiration_date, '%Y-%m-%d') AS expiration_date
    FROM worker_certifications WHERE worker_id=:workerId ORDER BY id${lock}`, { workerId }, transaction);
  const issue = assignmentEligibilityIssue({ inspection, certifications, today, startDate });
  if (issue) throw problem(issue, 409);
}
