import { HttpError } from "../controllers/project-resource/helpers.js";
import { one, rows } from "../models/project-resource/database.js";

export const PM = "Project Manager";
export const SS = "Site Supervisor";
export const RM = "Resource Manager";
export const ADMIN = "System Administrator";

export const has = (req, ...roles) =>
  Boolean(
    req.user?.roles?.some(
      role => role === ADMIN || roles.includes(role)
    )
  );

export function permit(...roles) {
  return (req, res, next) => {
    if (!has(req, ...roles)) {
      return next(
        new HttpError(403, "Access denied for this role.")
      );
    }

    next();
  };
}

export async function scopeIds(req) {
  if (has(req, ADMIN)) return null;

  // Resource Managers can read the resource catalog
  // across projects.
  if (has(req, RM) && !has(req, PM, SS)) {
    return null;
  }

  const ids = [];

  if (has(req, PM)) {
    const projects = await rows(
      `SELECT id FROM projects
       WHERE project_manager_id = :user
         AND project_status <> 'Cancelled'`,
      { user: req.user.id }
    );

    ids.push(...projects.map(row => row.id));
  }

  if (has(req, SS)) {
    const assigned = await rows(
      `SELECT ps.project_id
       FROM project_supervisors ps
       JOIN projects p ON p.id = ps.project_id
       WHERE ps.supervisor_id = :user
         AND ps.assignment_status = 'Active'
         AND p.project_status <> 'Cancelled'`,
      { user: req.user.id }
    );

    ids.push(...assigned.map(row => row.project_id));
  }

  return [...new Set(ids.map(Number))];
}

export async function projectAccess(req, projectId, write = false) {
  if (has(req, ADMIN)) return true;

  if (write) {
    if (!has(req, PM)) return false;

    const project = await one(
      `SELECT id FROM projects
       WHERE id = :project
         AND project_manager_id = :user
         AND project_status <> 'Cancelled'`,
      {
        project: projectId,
        user: req.user.id
      }
    );

    return Boolean(project);
  }

  if (has(req, RM)) return true;

  const ids = await scopeIds(req);

  return ids === null || ids.includes(Number(projectId));
}

export async function requireProject(req, projectId, write = false) {
  const allowed = await projectAccess(req, projectId, write);

  if (!allowed) {
    throw new HttpError(
      403,
      "You do not have permission for this project."
    );
  }
}