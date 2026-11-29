import { sequelize } from '../../models/db.js';
import { workerPortal, supervisorApi } from '../../services/buildoraApi.js';

import { Op } from "sequelize";

import Attendance from "../../models/workforce/Attendance.js";
import Worker from "../../models/workforce/Worker.js";

// ==========================================
// BUILDORA ATTENDANCE CONTROLLER
// ==========================================

const STATUSES = [
  "Present",
  "Absent",
  "Late",
  "Half Day",
  "On Leave"
];

const clean = value =>
  String(value ?? "").trim();

const validId = value => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0
    ? id
    : null;
};

const validDate = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(value + "T00:00:00Z");

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
};

const fail = (res, error, message) => {
  console.error("[WORKFORCE ATTENDANCE]", error);

  return res.status(500).json({
    success: false,
    message
  });
};

// ==========================================
// VALIDATE DATETIME INPUT
// Accepts YYYY-MM-DDTHH:mm
// or YYYY-MM-DD HH:mm:ss
// ==========================================

function parseDateTime(value, date) {
  if (!value) return null;

  const input = clean(value);

  const match = input.match(
    /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/
  );

  if (!match) {
    throw new Error("Invalid time format.");
  }

  const [, day, hour, minute, second = "00"] = match;

  if (day !== date) {
    throw new Error(
      "Time entries must match the attendance date."
    );
  }

  const h = Number(hour);
  const m = Number(minute);
  const s = Number(second);

  if (h > 23 || m > 59 || s > 59) {
    throw new Error("Invalid time value.");
  }

  return {
    value: new Date(`${day}T${hour}:${minute}:${second}+08:00`),
    seconds: h * 3600 + m * 60 + s
  };
}

// ==========================================
// ATTENDANCE INPUT
// ==========================================

function validateInput(body) {
  const workerId = validId(body.worker_id);
  const date = clean(body.attendance_date);
  const status = clean(body.attendance_status);

  if (!workerId) {
    throw new Error("Valid worker ID is required.");
  }

  if (!validDate(date)) {
    throw new Error("Valid attendance date is required.");
  }

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date());
  if (date > today) throw new Error("Attendance cannot be recorded for a future date.");

  if (!STATUSES.includes(status)) {
    throw new Error("Invalid attendance status.");
  }

  let timeIn = parseDateTime(body.time_in, date);
  let timeOut = parseDateTime(body.time_out, date);

  if (
    (timeIn && !timeOut) ||
    (!timeIn && timeOut)
  ) {
    throw new Error(
      "Enter both Time In and Time Out, or leave both blank."
    );
  }

  if (status === "Absent" || status === "On Leave") {
    if (timeIn || timeOut) {
      throw new Error(
        "Absent and On Leave records cannot have work hours."
      );
    }
  }

  if (["Present", "Late", "Half Day"].includes(status) && (!timeIn || !timeOut)) {
    throw new Error("Time In and Time Out are required for this attendance status.");
  }

  let totalHours = 0;

  if (timeIn && timeOut) {
    const seconds = timeOut.seconds - timeIn.seconds;

    if (seconds <= 0) {
      throw new Error(
        "Time Out must be later than Time In."
      );
    }

    totalHours = Number(
      (seconds / 3600).toFixed(2)
    );

    if (totalHours > 24) {
      throw new Error("Invalid work hours.");
    }
  }

  const remarks = clean(body.remarks);

  if (remarks.length > 5000) {
    throw new Error("Remarks are too long.");
  }

  return {
    worker_id: workerId,
    attendance_date: date,
    time_in: timeIn?.value || null,
    time_out: timeOut?.value || null,
    total_work_hours: totalHours,
    attendance_status: status,
    remarks: remarks || null
  };
}

// ==========================================
// GET ATTENDANCE RECORDS
// ==========================================

export const listAttendance = async (req, res) => {
  try {
    const requestedPage = Number(
      req.query.page || 1
    );

    const page =
      Number.isSafeInteger(requestedPage) &&
      requestedPage > 0
        ? requestedPage
        : 1;

    const limit = 15;
    const where = {};

    const date = clean(req.query.date);
    const status = clean(req.query.status);
    const workerId = clean(req.query.worker_id);

    if (date) {
      if (!validDate(date)) {
        return res.status(400).json({
          success: false,
          message: "Invalid date filter."
        });
      }

      where.attendance_date = date;
    }

    if (status) {
      if (!STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid attendance status filter."
        });
      }

      where.attendance_status = status;
    }

    if (workerId) {
      const id = validId(workerId);

      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Invalid worker filter."
        });
      }

      where.worker_id = id;
    }

    const { rows, count } =
      await Attendance.findAndCountAll({
        where,
        limit,
        offset: (page - 1) * limit,
        order: [
          ["attendance_date", "DESC"],
          ["id", "DESC"]
        ]
      });

    // Look up worker names without changing
    // the existing Sequelize associations.
    const ids = [
      ...new Set(rows.map(r => r.worker_id))
    ];

    const workers = ids.length
      ? await Worker.findAll({
          where: {
            id: { [Op.in]: ids }
          },
          attributes: [
            "id",
            "worker_code",
            "first_name",
            "last_name"
          ],
          raw: true
        })
      : [];

    const byId = new Map(
      workers.map(worker => [worker.id, worker])
    );

    const data = rows.map(record => {
      const value = record.toJSON();
      const worker = byId.get(value.worker_id);

      return {
        ...value,
        worker_code: worker?.worker_code || null,
        worker_name: worker
          ? `${worker.first_name} ${worker.last_name}`
          : "Unknown Worker"
      };
    });

    return res.status(200).json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    });

  } catch (error) {
    return fail(
      res,
      error,
      "Failed to load attendance records."
    );
  }
};

// ==========================================
// RECORD DAILY ATTENDANCE
// ==========================================

export const createAttendance = async (req, res) => {
  try {
    let data;

    try {
      data = validateInput(req.body || {});
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    const worker = await Worker.findByPk(data.worker_id);

    if (!worker) {
      return res.status(404).json({
        success: false,
        message: "Worker not found."
      });
    }

    if (worker.employment_status !== "Active") {
      return res.status(409).json({
        success: false,
        message:
          "Attendance can only be recorded for active workers."
      });
    }

    const existing = await Attendance.findOne({
      where: {
        worker_id: data.worker_id,
        attendance_date: data.attendance_date
      }
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message:
          "Attendance already exists for this worker and date."
      });
    }

    const record = await Attendance.create({
      ...data,
      schedule_id: null,
      verification_status: "Pending",
      verified_by: null,
      verified_at: null
    });

    return res.status(201).json({
      success: true,
      message: "Attendance recorded successfully.",
      data: record
    });

  } catch (error) {
    return fail(
      res,
      error,
      "Failed to record attendance."
    );
  }
};

// ==========================================
// UPDATE PENDING ATTENDANCE
// ==========================================

export const updateAttendance = async (req, res) => {
  try {
    const id = validId(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Invalid attendance ID."
      });
    }

    const record = await Attendance.findByPk(id);

    if (!record) {
      return res.status(404).json({
        success: false,
        message: "Attendance record not found."
      });
    }

    if (record.verification_status !== "Pending") {
      return res.status(409).json({
        success: false,
        message:
          "Only pending attendance can be edited."
      });
    }

    let data;

    try {
      data = validateInput({
        ...req.body,
        worker_id: record.worker_id,
        attendance_date: record.attendance_date
      });
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    const [changed] = await Attendance.update({ time_in: data.time_in, time_out: data.time_out, total_work_hours: data.total_work_hours, attendance_status: data.attendance_status, remarks: data.remarks }, { where: { id, verification_status: 'Pending' } });
    if (!changed) return res.status(409).json({ success: false, message: 'Only pending attendance can be edited.' });
    await record.reload();

    return res.status(200).json({
      success: true,
      message: "Attendance updated successfully.",
      data: record
    });

  } catch (error) {
    return fail(
      res,
      error,
      "Failed to update attendance."
    );
  }
};

// ==========================================
// VERIFY OR REJECT ATTENDANCE
// HR MANAGER ONLY - ENFORCE IN ROUTES
// ==========================================

export const deleteAttendance = async (req, res) => {
  try {
    const id = validId(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid attendance ID.' });
    const record = await Attendance.findByPk(id);
    if (!record) return res.status(404).json({ success: false, message: 'Attendance record not found.' });
    // Keep the pending condition in the DELETE so a concurrent review wins safely.
    const deleted = await Attendance.destroy({ where: { id, verification_status: 'Pending' } });
    if (!deleted) return res.status(409).json({ success: false, message: 'Only pending attendance can be deleted.' });
    return res.json({ success: true, message: 'Pending attendance deleted.' });
  } catch (error) {
    return fail(res, error, 'Failed to delete attendance.');
  }
};

export const verifyAttendance = async (req, res) => {
  try {
    const id = validId(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Invalid attendance ID."
      });
    }

    const action = clean(
      req.body?.verification_status
    );

    if (!["Verified", "Rejected"].includes(action)) {
      return res.status(400).json({
        success: false,
        message:
          "Verification status must be Verified or Rejected."
      });
    }

    const reviewerId = validId(
      req.currentUser?.id
    );

    if (!reviewerId) {
      return res.status(401).json({
        success: false,
        message: "Reviewer session is invalid."
      });
    }

    const record = await Attendance.findByPk(id);

    if (!record) {
      return res.status(404).json({
        success: false,
        message: "Attendance record not found."
      });
    }

    if (record.verification_status !== "Pending") {
      return res.status(409).json({
        success: false,
        message:
          "Attendance has already been reviewed."
      });
    }

    const [changed] = await Attendance.update({ verification_status: action, verified_by: reviewerId, verified_at: new Date() }, { where: { id, verification_status: 'Pending' } });
    if (!changed) return res.status(409).json({ success: false, message: 'Attendance has already been reviewed.' });
    await record.reload();

    return res.status(200).json({
      success: true,
      message:
        action === "Verified"
          ? "Attendance verified successfully."
          : "Attendance rejected successfully.",
      data: record
    });

  } catch (error) {
    return fail(
      res,
      error,
      "Failed to review attendance."
    );
  }
};

// Worker account endpoints.
export const personalAttendance = (() => {
const {select,error,today,validDate,enumFilter,pagination,sendPage,endpoint} = workerPortal;
const getAttendance = endpoint(['page','date','status','verification'], async (req, res, profile) => {
  const pg = pagination(req), where = { worker_id: profile.id };
  if (req.query.date) where.attendance_date = validDate(req.query.date);
  if (req.query.status) where.attendance_status = enumFilter(req.query.status, ['Present','Absent','Late','Half Day','On Leave']);
  if (req.query.verification) where.verification_status = enumFilter(req.query.verification, ['Pending','Verified','Rejected']);
  const { rows, count } = await Attendance.findAndCountAll({ where, limit: pg.limit, offset: pg.offset, order: [['attendance_date','DESC'],['id','DESC']], attributes: ['id','attendance_date','time_in','time_out','total_work_hours','attendance_status','verification_status','verified_at','remarks'] });
  sendPage(res, rows, count, pg);
});
return {getAttendance};
})();

// Site Supervisor project endpoints.
export const siteAttendance = (() => {
const {STATUSES,failure,select,manilaDate,date,id,choice,page,text,sendPage,currentSupervisor,projectScope,workerScope,params,endpoint} = supervisorApi;
const listAttendance = endpoint(['page','project_id','date','status','verification'],async(req,res,p)=>{
  const pg=page(req);let condition=workerScope('a.worker_id','a.attendance_date');
  if(req.query.date){p.day=date(req.query.date);condition+=' AND a.attendance_date=:day';}
  if(req.query.status){p.status=choice(req.query.status,STATUSES);condition+=' AND a.attendance_status=:status';}
  if(req.query.verification){p.verification=choice(req.query.verification,['Pending','Verified','Rejected']);condition+=' AND a.verification_status=:verification';}
  const [rows,count]=await Promise.all([
    select(`SELECT a.id,a.attendance_date,DATE_SUB(a.time_in, INTERVAL 8 HOUR) AS time_in,DATE_SUB(a.time_out, INTERVAL 8 HOUR) AS time_out,a.total_work_hours,a.attendance_status,a.verification_status,a.remarks,w.worker_code,CONCAT(w.first_name,' ',w.last_name) AS worker_name
      FROM attendance a JOIN workers w ON w.id=a.worker_id WHERE ${condition} ORDER BY a.attendance_date DESC,a.id DESC LIMIT :limit OFFSET :offset`,{...p,...pg}),
    select(`SELECT COUNT(*) AS total FROM attendance a WHERE ${condition}`,p)
  ]);sendPage(res,rows,count[0].total,pg);
});

const recordAttendance = endpoint(['project_id'],async(req,res,p)=>{
  const b=req.body||{};
  const allowed=['_csrf','worker_id','attendance_date','attendance_status','time_in','time_out','remarks'];
  for(const key of Object.keys(b))if(!allowed.includes(key))throw failure('Unsupported attendance field. Review status and hours are managed by the server.');
  const workerId=id(b.worker_id),day=date(b.attendance_date),status=choice(b.attendance_status,STATUSES);
  if(day>p.today)throw failure('Attendance cannot be recorded for a future date.');
  const parseTime=value=>{
    if(value===undefined||value===null||value==='')return null;
    if(typeof value!=='string'||!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value))throw failure('Time must use HH:mm format.');
    const [h,m,s='00']=value.split(':');return {seconds:Number(h)*3600+Number(m)*60+Number(s),value:new Date(`${day}T${h}:${m}:${s}+08:00`)};
  };
  const timeIn=parseTime(b.time_in),timeOut=parseTime(b.time_out);
  if(!!timeIn!==!!timeOut)throw failure('Enter both Time In and Time Out, or leave both blank.');
  if(['Absent','On Leave'].includes(status)&&(timeIn||timeOut))throw failure('Absent and On Leave records cannot contain work hours.');
  if(['Present','Late','Half Day'].includes(status)&&!timeIn)throw failure('Time In and Time Out are required for this attendance status.');
  if(timeIn&&timeOut.seconds<=timeIn.seconds)throw failure('Time Out must be later than Time In on the same day.');
  const remarks=text(b.remarks,5000)||null;
  const saved=await sequelize.transaction(async transaction=>{
    const worker=await Worker.findByPk(workerId,{transaction,lock:transaction.LOCK.UPDATE});
    const auth=await select(`SELECT wa.id FROM worker_assignments wa JOIN project_supervisors ps ON ps.project_id=wa.project_id JOIN projects p ON p.id=wa.project_id
      WHERE wa.worker_id=:worker AND ${currentSupervisor('ps')} AND wa.assignment_status IN ('Assigned','In Progress')
      AND wa.start_date<=:day AND (wa.end_date IS NULL OR wa.end_date>=:day) AND ps.assigned_date<=:day AND (ps.end_date IS NULL OR ps.end_date>=:day)
      AND p.project_status NOT IN ('Completed','Cancelled') AND (:project IS NULL OR wa.project_id=:project) LIMIT 1 FOR UPDATE`,{...p,worker:workerId,day},transaction);
    if(!auth.length||!worker)throw failure('Worker is not assigned to an accessible open project on this date.',403,'OUTSIDE_ASSIGNMENT');
    if(worker.employment_status!=='Active')throw failure('Attendance can only be recorded for active workers.',409);
    if(await Attendance.findOne({where:{worker_id:workerId,attendance_date:day},transaction}))throw failure('Attendance already exists for this worker and date.',409,'DUPLICATE_ATTENDANCE');
    return Attendance.create({worker_id:workerId,attendance_date:day,attendance_status:status,time_in:timeIn?.value||null,time_out:timeOut?.value||null,total_work_hours:timeIn?Number(((timeOut.seconds-timeIn.seconds)/3600).toFixed(2)):0,remarks,schedule_id:null,verification_status:'Pending',verified_by:null,verified_at:null},{transaction});
  });
  res.status(201).json({success:true,message:'Attendance recorded and sent for HR verification.',data:{id:saved.id,attendance_date:saved.attendance_date,attendance_status:saved.attendance_status,verification_status:saved.verification_status,total_work_hours:saved.total_work_hours}});
});
return {listAttendance,recordAttendance};
})();
