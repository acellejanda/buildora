import { select } from './buildoraApi.js';

export const injuryCondition = `(iw.involvement_type='Injured' OR iw.medical_attention_required=1)`;
export const injuryJoins = `FROM incident_workers iw
  JOIN safety_incidents si ON si.id=iw.incident_id
  JOIN workers w ON w.id=iw.worker_id
  JOIN projects p ON p.id=si.project_id`;

export async function listHrSafetyReviews({ page = 1, workerId = null } = {}) {
  const condition = injuryCondition + (workerId ? ' AND iw.worker_id=:workerId' : '');
  const replacements = { workerId, limit: 15, offset: (page - 1) * 15 };
  const [data, [counts]] = await Promise.all([
    select(`SELECT iw.id, iw.worker_id, si.id AS incident_id,
      CONCAT(w.first_name,' ',w.last_name) AS worker_name, w.worker_code,
      p.project_name, si.incident_title, si.incident_description,
      DATE_FORMAT(si.incident_date,'%Y-%m-%d %H:%i') AS incident_date,
      si.incident_status, iw.injury_description, iw.injury_severity,
      iw.medical_attention_required, iw.remarks,
      (SELECT GROUP_CONCAT(DISTINCT r.reason SEPARATOR '; ')
        FROM safety_work_restrictions r WHERE r.worker_id=iw.worker_id
        AND (r.project_id=si.project_id OR r.project_id IS NULL) AND r.status='Active') AS work_restrictions
      ${injuryJoins} WHERE ${condition}
      ORDER BY si.incident_date DESC, iw.id DESC LIMIT :limit OFFSET :offset`, replacements),
    select(`SELECT COUNT(*) AS total ${injuryJoins} WHERE ${condition}`, replacements)
  ]);
  return { data, pagination: { page, total: Number(counts.total), totalPages: Math.ceil(Number(counts.total) / 15), limit: 15 } };
}

export async function hrNotificationFeed(page) {
  const feed = `SELECT a.id, a.worker_id, 'attendance' AS destination,
      DATE_FORMAT(a.attendance_date,'%Y-%m-%d') AS attendance_date,
      CONCAT(w.first_name,' ',w.last_name,': attendance on ',DATE_FORMAT(a.attendance_date,'%Y-%m-%d'),' needs HR approval before payroll.') AS detail,
      a.created_at AS event_at
      FROM attendance a JOIN workers w ON w.id=a.worker_id WHERE a.verification_status='Pending'
    UNION ALL
    SELECT iw.id, iw.worker_id, 'safety-reviews' AS destination, NULL AS attendance_date,
      CONCAT(w.first_name,' ',w.last_name,': ',si.incident_title,' at ',p.project_name,
        IF(iw.medical_attention_required=1,' — medical attention required. Review medical leave needs.',' — worker injury needs HR review.')) AS detail,
      GREATEST(iw.updated_at,si.updated_at,iw.created_at) AS event_at
      ${injuryJoins} WHERE ${injuryCondition} AND si.incident_status IN ('Reported','Under Investigation')`;
  const [data, [counts]] = await Promise.all([
    select(`SELECT * FROM (${feed}) hr_feed ORDER BY event_at DESC, destination, id DESC LIMIT :limit OFFSET :offset`, { limit: 15, offset: (page - 1) * 15 }),
    select(`SELECT COUNT(*) AS total, COALESCE(MAX(UNIX_TIMESTAMP(event_at)*1000),0) AS newest_id FROM (${feed}) hr_feed`)
  ]);
  return { data, newest_id: Number(counts.newest_id), pagination: { page, total: Number(counts.total), totalPages: Math.ceil(Number(counts.total) / 15) } };
}
