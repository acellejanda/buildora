
import {
  one, rows
} from "../../models/project-resource/database.js";

import { check, id } from "./helpers.js";

export const PM = "Project Manager";
export const SS = "Site Supervisor";
export const RM = "Resource Manager";

export async function authenticate(req, res, next) {
  try {
    const trusted = req.user ?? req.session?.user;
    let uid =
      trusted?.id ??
      trusted?.user_id ??
      req.session?.userId;

    if (uid == null && trusted?.email) {
      uid = (
        await one(
          "SELECT id FROM users WHERE email=:email LIMIT 1",
          { email: trusted.email }
        )
      )?.id;
    }

    check(uid != null, 401, "Sign in to BUILDORA first");

    const user = await one(
      "SELECT id,name,email FROM users WHERE id=:id LIMIT 1",
      { id: id(uid) }
    );
    check(user, 401, "Account not found");

    const roleRows = await rows(
      `SELECT r.role_name
       FROM user_roles ur
       JOIN roles r ON r.id=ur.role_id
       WHERE ur.user_id=:id`,
      { id: user.id }
    );

    req.projectResourceUser = {
      ...user,
      roles: roleRows.map(r => r.role_name)
    };

    check(
      req.projectResourceUser.roles.some(
        r => [PM, SS, RM].includes(r)
      ),
      403, "No Project & Resource role"
    );

    next();
  } catch (err) {
    next(err);
  }
}

export const has = (req, role) =>
  req.projectResourceUser.roles.includes(role);

export const permit = (...allowed) => (req, res, next) => {
  try {
    check(
      allowed.some(role => has(req, role)),
      403, "Insufficient role permissions"
    );
    next();
  } catch (err) {
    next(err);
  }
};

export async function project(
  req,
  projectId,
  access = "read",
  tx
) {
  const p = await one(
    "SELECT * FROM projects WHERE id=:id",
    { id: id(projectId) },
    tx
  );
  check(p, 404, "Project not found");

  const managed =
    has(req, PM) &&
    Number(p.project_manager_id) ===
    Number(req.projectResourceUser.id);

  let supervised = false;

  if (has(req, SS)) {
    supervised = !!(await one(
      `SELECT id
       FROM project_supervisors
       WHERE project_id=:project
         AND supervisor_id=:user
         AND assignment_status='Active'
       LIMIT 1`,
      {
        project: p.id,
        user: req.projectResourceUser.id
      },
      tx
    ));
  }

  const allowed =
    access === "manage"
      ? managed
      : access === "supervise"
        ? supervised
        : access === "site"
          ? (managed || supervised)
          : (managed || supervised || has(req, RM));

  check(
    allowed, 403,
    "This project is not assigned to your role"
  );
  return p;
}

export async function scopeIds(req) {
  const userId = req.projectResourceUser.id;

  // Resource Manager can view the resource-related
  // project portfolio.
  if (has(req, RM)) {
    const projects = await rows(
      "SELECT id FROM projects"
    );

    return projects.map(project => project.id);
  }

  const projectIds = new Set();

  // Projects assigned to Project Manager
  if (has(req, PM)) {
    const managedProjects = await rows(
      `SELECT id
       FROM projects
       WHERE project_manager_id = :userId`,
      { userId }
    );

    managedProjects.forEach(project => {
      projectIds.add(project.id);
    });
  }

  // Active project assignments for Site Supervisor
  if (has(req, SS)) {
    const assignedProjects = await rows(
      `SELECT project_id
       FROM project_supervisors
       WHERE supervisor_id = :userId
         AND assignment_status = 'Active'`,
      { userId }
    );

    assignedProjects.forEach(project => {
      projectIds.add(project.project_id);
    });
  }

  return [...projectIds];
}

export const activeProject = p =>
  check(
    !["Cancelled", "Completed"].includes(p.project_status),
    409,
    "Project is closed"
  );
