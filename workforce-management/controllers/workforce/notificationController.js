import { endpoint } from '../../services/buildoraApi.js';
import { hrNotificationFeed, listHrSafetyReviews } from '../../services/hrSafetyReviews.js';
import { id } from '../../services/buildoraApi.js';
export const notifications = endpoint(async(req,res)=>{
  const page=Math.max(1,Math.min(100000,parseInt(req.query.page,10)||1));
  res.json({success:true,...await hrNotificationFeed(page)});
});

export const safetyReviews = endpoint(async(req,res)=>{
  const page=Math.max(1,Math.min(100000,parseInt(req.query.page,10)||1));
  const workerId=req.query.worker_id?id(req.query.worker_id):null;
  res.json({success:true,...await listHrSafetyReviews({page,workerId})});
});

import { supervisorApi } from '../../services/buildoraApi.js';
export const supervisorNotifications = supervisorApi.endpoint(['page'],async(req,res,p)=>{
 const pg=supervisorApi.page(req);
 const where=supervisorApi.workerScope('a.worker_id','a.attendance_date')+" AND a.verification_status IN ('Verified','Rejected') AND a.verified_at IS NOT NULL";
 const [rows,counts]=await Promise.all([
  supervisorApi.select(`SELECT a.id,a.attendance_date,a.verification_status,a.verified_at,CONCAT(w.first_name,' ',w.last_name) AS worker_name FROM attendance a JOIN workers w ON w.id=a.worker_id WHERE ${where} ORDER BY a.verified_at DESC,a.id DESC LIMIT :limit OFFSET :offset`,{...p,...pg}),
  supervisorApi.select(`SELECT COUNT(*) AS total,COALESCE(MAX(UNIX_TIMESTAMP(a.verified_at)*1000),0) AS newest_id FROM attendance a WHERE ${where}`,p)
 ]);
 res.json({success:true,data:rows.map(r=>({...r,detail:r.worker_name+': attendance on '+r.attendance_date+(r.verification_status==='Verified'?' approved by HR.':' rejected by HR.'),destination:'attendance'})),newest_id:Number(counts[0].newest_id),pagination:{page:pg.page,total:Number(counts[0].total),totalPages:Math.ceil(counts[0].total/pg.limit)}});
},false);
