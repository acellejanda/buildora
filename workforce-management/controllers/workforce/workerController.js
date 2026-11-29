import { workerPortal, supervisorApi } from '../../services/buildoraApi.js';

import crypto from "node:crypto";
import { Op } from "sequelize";
import Worker from "../../models/workforce/Worker.js";
import bcrypt from "bcryptjs";
import validator from "validator";
import { User, Role, UserRole, sequelize } from "../../models/userModel.js";
import { hasPermission } from "../../middleware/role.js";
import { auditAdmin } from "../../services/adminAccounts.js";

// ========================================
// BUILDORA WORKFORCE MANAGEMENT
// COMPLETE WORKER CONTROLLER
// ========================================

const EMPLOYMENT_TYPES = [
  "Regular",
  "Contractual",
  "Daily"
];

const EMPLOYMENT_STATUSES = [
  "Active",
  "Inactive",
  "Terminated"
];

// ========================================
// HELPERS
// ========================================

const generateWorkerCode = () => {
  return "WRK-" +
    crypto.randomBytes(8)
      .toString("hex")
      .toUpperCase();
};

const clean = value =>
  String(value ?? "").trim();

const optional = value =>
  clean(value) || null;

const isValidDate = value => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(value + "T00:00:00Z");

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
};

const manilaToday = () => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit"
}).format(new Date());

const validId = value => {
  const id = Number(value);

  return Number.isSafeInteger(id) && id > 0
    ? id
    : null;
};

const validateWorker = (body = {}) => {
  const data = {
    first_name: clean(body.first_name),
    middle_name: optional(body.middle_name),
    last_name: clean(body.last_name),
    contact_number: optional(body.contact_number),
    address: optional(body.address),
    date_of_birth: optional(body.date_of_birth),
    employment_type: clean(
      body.employment_type || "Daily"
    ),
    hire_date: clean(body.hire_date)
  };

  if (!data.first_name || data.first_name.length > 100) {
    return {
      error: "Valid first name is required."
    };
  }

  if (!data.last_name || data.last_name.length > 100) {
    return {
      error: "Valid last name is required."
    };
  }

  if (
    data.middle_name &&
    data.middle_name.length > 100
  ) {
    return {
      error: "Middle name must not exceed 100 characters."
    };
  }

  if (
    data.contact_number &&
    data.contact_number.length > 20
  ) {
    return {
      error: "Contact number must not exceed 20 characters."
    };
  }

  if (data.contact_number) {
    const digits = data.contact_number.replace(/\D/g, "");
    if (!/^\+?[0-9][0-9 ()-]*$/.test(data.contact_number) || digits.length < 7 || digits.length > 15) {
      return { error: "Enter a valid contact number with 7 to 15 digits." };
    }
  }

  if (!isValidDate(data.hire_date)) {
    return {
      error: "A valid hire date is required."
    };
  }

  if (data.hire_date > manilaToday()) {
    return { error: "Hire date cannot be in the future." };
  }

  if (
    data.date_of_birth &&
    !isValidDate(data.date_of_birth)
  ) {
    return {
      error: "Invalid date of birth."
    };
  }

  if (data.date_of_birth && data.date_of_birth > manilaToday()) {
    return { error: "Date of birth cannot be in the future." };
  }

  if (data.date_of_birth && data.date_of_birth > data.hire_date) {
    return { error: "Date of birth must be before the hire date." };
  }

  if (
    !EMPLOYMENT_TYPES.includes(
      data.employment_type
    )
  ) {
    return {
      error: "Invalid employment type."
    };
  }

  return { data };
};

const serverError = (res, message, error) => {
  console.error("[BUILDORA WORKFORCE]", error);

  return res.status(500).json({
    success: false,
    message
  });
};

// ========================================
// 1. LIST WORKERS
// ========================================

export const listWorkers = async (req, res) => {
  try {
    const search = clean(
      req.query.search
    ).slice(0, 100);

    const requestedPage = Number(
      req.query.page || 1
    );

    const page =
      Number.isSafeInteger(requestedPage) &&
      requestedPage > 0
        ? requestedPage
        : 1;

    const limit = 10;

    const where = search
      ? {
          [Op.or]: [
            {
              first_name: {
                [Op.like]: `%${search}%`
              }
            },
            {
              middle_name: {
                [Op.like]: `%${search}%`
              }
            },
            {
              last_name: {
                [Op.like]: `%${search}%`
              }
            },
            {
              worker_code: {
                [Op.like]: `%${search}%`
              }
            }
          ]
        }
      : {};

    const { rows, count } =
      await Worker.findAndCountAll({
        where,
        limit,
        offset: (page - 1) * limit,
        order: [["id", "DESC"]]
      });

    return res.status(200).json({
      success: true,
      message: "Workers loaded successfully.",
      data: rows.map(row => ({ ...row.toJSON(), account_linked: row.user_id !== null })),
      capabilities: { createWorkerAccount: await hasPermission(req.currentUser.id, "users.manage") },
      pagination: {
        total: count,
        page,
        limit,
        totalPages: Math.ceil(count / limit)
      }
    });

  } catch (error) {
    return serverError(
      res,
      "Failed to load workers.",
      error
    );
  }
};

// ========================================
// 2. WORKER STATISTICS
// ========================================

export const workerStatistics = async (req, res) => {
  try {
    const [
      totalWorkers,
      activeWorkers,
      inactiveWorkers,
      terminatedWorkers
    ] = await Promise.all([
      Worker.count(),

      Worker.count({
        where: {
          employment_status: "Active"
        }
      }),

      Worker.count({
        where: {
          employment_status: "Inactive"
        }
      }),

      Worker.count({
        where: {
          employment_status: "Terminated"
        }
      })
    ]);

    return res.status(200).json({
      success: true,
      data: {
        totalWorkers,
        activeWorkers,
        inactiveWorkers,
        terminatedWorkers
      }
    });

  } catch (error) {
    return serverError(
      res,
      "Failed to load worker statistics.",
      error
    );
  }
};

// ========================================
// 3. CREATE WORKER
// ========================================

export const createWorker = async (req, res) => {
  try {
    const body = req.body || {};

    const validation = validateWorker(body);

    if (validation.error) {
      return res.status(400).json({
        success: false,
        message: validation.error
      });
    }

    const status = clean(
      body.employment_status || "Active"
    );

    if (!EMPLOYMENT_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employment status."
      });
    }

    const worker = await Worker.create({
      ...validation.data,
      worker_code: generateWorkerCode(),
      employment_status: status
    });

    return res.status(201).json({
      success: true,
      message: "Worker created successfully.",
      data: worker
    });

  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({
        success: false,
        message: "Duplicate worker information or code."
      });
    }

    return serverError(
      res,
      "Failed to create worker.",
      error
    );
  }
};

// ========================================
// 4. UPDATE WORKER
// ========================================

export const updateWorker = async (req, res) => {
  try {
    const id = validId(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Invalid worker ID."
      });
    }

    const worker = await Worker.findByPk(id);

    if (!worker) {
      return res.status(404).json({
        success: false,
        message: "Worker not found."
      });
    }

    const validation = validateWorker(
      req.body || {}
    );

    if (validation.error) {
      return res.status(400).json({
        success: false,
        message: validation.error
      });
    }

    await worker.update(validation.data);

    return res.status(200).json({
      success: true,
      message: "Worker updated successfully.",
      data: worker
    });

  } catch (error) {
    return serverError(
      res,
      "Failed to update worker.",
      error
    );
  }
};

// ========================================
// 5. DEACTIVATE / REACTIVATE WORKER
// ========================================

export const changeWorkerStatus = async (req, res) => {
  try {
    const id = validId(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Invalid worker ID."
      });
    }

    const status = clean(
      req.body?.employment_status
    );

    if (!["Active", "Inactive"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be Active or Inactive."
      });
    }

    const worker = await Worker.findByPk(id);

    if (!worker) {
      return res.status(404).json({
        success: false,
        message: "Worker not found."
      });
    }

    if (worker.employment_status === "Terminated") {
      return res.status(409).json({
        success: false,
        message: "Terminated workers cannot be reactivated here."
      });
    }

    if (worker.employment_status === status) {
      return res.status(200).json({
        success: true,
        message: "Worker already has this status.",
        data: worker
      });
    }

    await worker.update({
      employment_status: status
    });

    return res.status(200).json({
      success: true,
      message:
        status === "Active"
          ? "Worker reactivated successfully."
          : "Worker deactivated successfully.",
      data: worker
    });

  } catch (error) {
    return serverError(
      res,
      "Failed to update worker status.",
      error
    );
  }
};

// Provision only a new login for an existing profile. The route requires the
// shared users.manage grant, independently of HR's worker CRUD permissions.
export const createWorkerAccount = async (req, res) => {
  const fail = (message, status = 400) => Object.assign(new Error(message), { status });
  try {
    const workerId = validId(req.params.id);
    if (!workerId) throw fail("Invalid worker ID.");
    const body = req.body || {};
    if (Object.keys(body).some(key => !["email", "password", "password_confirmation", "_csrf"].includes(key))) {
      throw fail("Only email, initial password, and password confirmation are accepted.");
    }
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (email.length > 255 || !validator.isEmail(email)) throw fail("Enter a valid email address.");
    const password = body.password;
    if (typeof password !== "string" || password.length < 6 || Buffer.byteLength(password, "utf8") > 72) {
      throw fail("Use an initial password of at least 6 characters and no more than 72 UTF-8 bytes.");
    }
    if (body.password_confirmation !== password) throw fail("Password confirmation does not match.");

    const result = await sequelize.transaction(async transaction => {
      const worker = await Worker.findByPk(workerId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!worker) throw fail("Worker not found.", 404);
      if (worker.user_id !== null) throw fail("This worker already has a linked login account.", 409);
      const role = await Role.findOne({ where: { role_name: "Worker" }, transaction });
      if (!role) throw fail("The existing Worker role is unavailable. Contact your System Administrator.", 409);
      if (await User.findOne({ where: { email }, attributes: ["id"], transaction })) {
        throw fail("This email address already belongs to an account. Use a different email; existing accounts cannot be overwritten.", 409);
      }
      const user = await User.create({
        name: [worker.first_name, worker.middle_name, worker.last_name].filter(Boolean).join(" ").slice(0, 255),
        email,
        password: await bcrypt.hash(password, 12)
      }, { transaction });
      await UserRole.create({ user_id: user.id, role_id: role.id }, { transaction });
      await worker.update({ user_id: user.id }, { transaction });
      await auditAdmin(req.currentUser.id, 'USER_CREATED', user.id,
        `Created Worker login and linked existing worker profile ${worker.id}.`, transaction, req.ip);
      return { worker_id: worker.id, account_linked: true, email };
    });
    return res.status(201).json({ success: true, message: "Worker account created and linked. The worker can now sign in with their email and initial password.", data: result });
  } catch (error) {
    // Sequelize errors can contain SQL parameters, including password hashes.
    // Never log or serialize the error object for this workflow.
    const status = error.status || (error.name === "SequelizeUniqueConstraintError" ? 409 : 500);
    return res.status(status).json({ success: false, message: error.status ? error.message : status === 409
      ? "The email or worker account link already exists. Refresh the worker list before retrying."
      : "Unable to create the worker account. No partial account or profile link was saved." });
  }
};

// Worker account endpoints.
export const personalWorker = (() => {
const {select,error,today,validDate,enumFilter,pagination,sendPage,endpoint} = workerPortal;
const getProfile = endpoint([], async (req, res, profile) => {
  res.json({ success: true, data: { linked: !!profile, account: { name: req.currentUser.name, email: req.currentUser.email }, profile } });
}, false);

const getNotifications = endpoint(['page'], async (req, res, profile) => {
  const pg = pagination(req), worker = profile.id;
  const union = `SELECT CONCAT('schedule-',id) AS event_id, 'Schedule' AS category, work_date AS record_date, schedule_status AS status, CONCAT(shift_type,' shift: ',TIME_FORMAT(start_time,'%h:%i %p'),' - ',TIME_FORMAT(end_time,'%h:%i %p')) AS detail, updated_at AS updated_at, 'schedules' AS destination FROM work_schedules WHERE worker_id=:worker
    UNION ALL SELECT CONCAT('assignment-',wa.id), 'Assignment', wa.start_date, wa.assignment_status, p.project_name, wa.updated_at, 'assignments' FROM worker_assignments wa JOIN projects p ON p.id=wa.project_id WHERE wa.worker_id=:worker
    UNION ALL SELECT CONCAT('attendance-',id), 'Attendance', attendance_date, verification_status, CONCAT(attendance_status, CASE WHEN verification_status='Verified' THEN ' - HR approved for the payroll module' WHEN verification_status='Pending' THEN ' - awaiting HR approval before payroll' ELSE ' - attendance rejected by HR' END), updated_at, 'attendance' FROM attendance WHERE worker_id=:worker

    UNION ALL SELECT CONCAT('task-',ta.id), 'Task', t.due_date, ta.assignment_status, t.task_name, GREATEST(ta.updated_at,t.updated_at), 'assignments' FROM task_assignments ta JOIN project_tasks t ON t.id=ta.task_id WHERE ta.worker_id=:worker`;
  const [rows, totals] = await Promise.all([
    select(`SELECT * FROM (${union}) activity ORDER BY updated_at DESC,event_id DESC LIMIT :limit OFFSET :offset`, { worker, limit: pg.limit, offset: pg.offset }),
    select(`SELECT COUNT(*) AS total FROM (${union}) activity`, { worker })
  ]);
  sendPage(res, rows, totals[0].total, pg);
});
return {getProfile,getNotifications};
})();

// Site Supervisor project endpoints.
export const siteWorker = (() => {
const {STATUSES,failure,select,manilaDate,date,id,choice,page,text,sendPage,currentSupervisor,projectScope,workerScope,params,endpoint} = supervisorApi;
const context = endpoint([], async (req, res, p, projects) => {
  const [workers] = await select(`SELECT COUNT(*) AS total FROM workers w WHERE ${workerScope('w.id', ':today')}`, p);
  res.json({ success: true, data: { assigned: projects.length > 0, projects, workersToday: Number(workers.total), today: p.today } });
}, false);

const listWorkers = endpoint(['page','project_id','search','date'], async (req, res, p) => {
  const pg=page(req);p.day=req.query.date ? date(req.query.date) : p.today;p.search='%'+text(req.query.search)+'%';
  const condition=`${workerScope('w.id',':day')} AND (w.first_name LIKE :search OR w.last_name LIKE :search OR w.worker_code LIKE :search)`;
  const [rows,counts]=await Promise.all([
    select(`SELECT w.id,w.worker_code,w.first_name,w.last_name,w.contact_number,w.employment_type,w.employment_status,w.hire_date
      FROM workers w WHERE ${condition} ORDER BY w.last_name,w.first_name,w.id LIMIT :limit OFFSET :offset`,{...p,...pg}),
    select(`SELECT COUNT(*) AS total FROM workers w WHERE ${condition}`,p)
  ]);
  sendPage(res,rows,counts[0].total,pg);
});

const workerDetails = endpoint(['project_id','date'], async (req,res,p) => {
  p.worker=id(req.params.id);p.day=req.query.date?date(req.query.date):p.today;
  const [worker]=await select(`SELECT w.id,w.worker_code,w.first_name,w.last_name,w.contact_number,w.employment_type,w.employment_status,w.hire_date FROM workers w WHERE w.id=:worker AND ${workerScope('w.id',':day')}`,p);
  if(!worker)throw failure('Worker is outside your assignment for this date.',404,'OUTSIDE_ASSIGNMENT');
  const assignments=await select(`SELECT wa.id,wa.start_date,wa.end_date,wa.assignment_status,p.project_name FROM worker_assignments wa JOIN projects p ON p.id=wa.project_id
    JOIN project_supervisors ps ON ps.project_id=wa.project_id WHERE wa.worker_id=:worker AND ${currentSupervisor('ps')}
    AND wa.assignment_status IN ('Assigned','In Progress') AND wa.start_date<=:day AND (wa.end_date IS NULL OR wa.end_date>=:day)
    AND ps.assigned_date<=:day AND (ps.end_date IS NULL OR ps.end_date>=:day) AND (:project IS NULL OR wa.project_id=:project) ORDER BY p.project_name,wa.id`,p);
  res.json({success:true,data:{worker,assignments}});
});

const eligibleWorkers = endpoint(['project_id','date','search'],async(req,res,p)=>{
  p.day=req.query.date?date(req.query.date):p.today;p.search='%'+text(req.query.search)+'%';
  const rows=await select(`SELECT w.id,w.worker_code,CONCAT(w.first_name,' ',w.last_name) AS worker_name FROM workers w WHERE w.employment_status='Active'
    AND ${workerScope('w.id',':day',true)} AND (w.first_name LIKE :search OR w.last_name LIKE :search OR w.worker_code LIKE :search)
    ORDER BY w.last_name,w.first_name,w.id LIMIT 101`,p);
  let nextAssignmentDate=null;
  if(!rows.length){
    const [next]=await select(`SELECT MIN(wa.start_date) AS next_date FROM worker_assignments wa
      JOIN workers w ON w.id=wa.worker_id JOIN project_supervisors ps ON ps.project_id=wa.project_id
      JOIN projects project ON project.id=wa.project_id
      WHERE w.employment_status='Active' AND wa.assignment_status IN ('Assigned','In Progress')
      AND wa.start_date>:day AND (wa.end_date IS NULL OR wa.end_date>=wa.start_date)
      AND ${currentSupervisor('ps')} AND ps.assigned_date<=wa.start_date AND (ps.end_date IS NULL OR ps.end_date>=wa.start_date)
      AND project.project_status NOT IN ('Completed','Cancelled') AND (:project IS NULL OR wa.project_id=:project)
      AND (w.first_name LIKE :search OR w.last_name LIKE :search OR w.worker_code LIKE :search)`,p);
    nextAssignmentDate=next?.next_date||null;
  }
  res.json({success:true,data:rows.slice(0,100),hasMore:rows.length>100,nextAssignmentDate});
});
return {context,listWorkers,workerDetails,eligibleWorkers};
})();
