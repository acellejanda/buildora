import {
  rows,
  one
} from "../../models/project-resource/database.js";

import { scopeIds } from "../../middleware/role.js";
import { ok } from "./helpers.js";

async function reportData(req) {
  const ids = await scopeIds(req);

  const empty = {
    projects: [],
    tasks: [],
    requests: [],
    finances: { approved_budget: 0 },
    inventory: { materials: 0, low_stock: 0 }
  };

  if (ids !== null && !ids.length) {
    return empty;
  }

  const filter = ids === null
    ? ""
    : "AND p.id IN (:ids)";

  const params = ids === null ? {} : { ids };

  const [projects, tasks, requests, budget, inventory] =
    await Promise.all([
      rows(
        `SELECT p.project_status AS status, COUNT(*) AS total
         FROM projects p
         WHERE 1=1
           AND p.project_status <> 'Cancelled'
           ${filter}
         GROUP BY p.project_status`,
        params
      ),

      rows(
        `SELECT t.task_status AS status, COUNT(*) AS total
         FROM project_tasks t
         JOIN projects p ON p.id = t.project_id
         WHERE 1=1
           AND p.project_status <> 'Cancelled'
           AND t.task_status <> 'Cancelled'
           ${filter}
         GROUP BY t.task_status`,
        params
      ),

      rows(
        `SELECT r.request_status AS status, COUNT(*) AS total
         FROM resource_requests r
         JOIN projects p ON p.id = r.project_id
         WHERE 1=1
           AND p.project_status <> 'Cancelled'
           ${filter}
         GROUP BY r.request_status`,
        params
      ),

      one(
        `SELECT COALESCE(SUM(b.allocated_amount), 0)
           AS approved_budget
         FROM project_budgets b
         JOIN projects p ON p.id = b.project_id
         WHERE b.budget_status = 'Approved'
           AND p.project_status <> 'Cancelled'
           ${filter}`,
        params
      ),

      one(
        `SELECT
           COUNT(*) AS materials,
           COALESCE(SUM(
             CASE
               WHEN material_status = 'Active'
                AND current_stock <= minimum_stock
               THEN 1 ELSE 0
             END
           ), 0) AS low_stock
         FROM materials
         WHERE material_status = 'Active'`
      )
    ]);

  return {
    projects,
    tasks,
    requests,
    finances: {
      approved_budget: Number(budget?.approved_budget || 0)
    },
    inventory: {
      materials: Number(inventory?.materials || 0),
      low_stock: Number(inventory?.low_stock || 0)
    }
  };
}

export async function dashboard(req, res) {
  return ok(res, await reportData(req));
}

export async function reports(req, res) {
  return ok(res, await reportData(req));
}