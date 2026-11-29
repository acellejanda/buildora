import assert from "node:assert/strict";
import test from "node:test";

import {
  deleteTarget,
  deleteWorkerProductivityRecords
} from "../controllers/productivity/productivitycontroller.js";
import { sequelize } from "../models/db.js";
import { ProductivityReview } from "../models/productivity/Productivityreview.js";
import { ProductivityTarget } from "../models/productivity/Productivitytarget.js";
import { WorkAccomplishment } from "../models/productivity/Workaccomplishment.js";

const manager = {
  id: 7001,
  name: "Test Manager",
  roles: ["Productivity Manager"]
};

function responseCapture() {
  let status = 200;
  let body = null;

  return {
    res: {
      status(code) {
        status = code;
        return this;
      },
      json(value) {
        body = value;
        return this;
      }
    },
    get status() {
      return status;
    },
    get body() {
      return body;
    }
  };
}

function installQueryStub(queryHandler) {
  const original = sequelize.query;
  const calls = [];

  sequelize.query = async (sql, options = {}) => {
    calls.push({ sql, options });
    return queryHandler(sql, options);
  };

  return {
    calls,
    restore() {
      sequelize.query = original;
    }
  };
}

test("bulk worker deletion preserves linked accounts, profiles, and tasks", async () => {
  const originalTransaction = sequelize.transaction;
  const originalAccomplishmentDestroy = WorkAccomplishment.destroy;
  const originalReviewDestroy = ProductivityReview.destroy;
  let committed = false;
  let accomplishmentWhere;
  let reviewWhere;
  const stub = installQueryStub(async (sql, options) => {
    if (sql.includes("FROM workers") && sql.includes("FOR UPDATE")) {
      return [{
        id: 31,
        user_id: 401,
        employment_status: "Active",
        first_name: "Worker",
        middle_name: null,
        last_name: "A"
      }];
    }

    if (sql.includes("FROM productivity_reviews") && sql.includes("FOR UPDATE")) {
      return [{ id: 51 }, { id: 52 }];
    }

    if (sql.includes("FROM work_accomplishments") && sql.includes("FOR UPDATE")) {
      return [
        {
          id: 61,
          accomplishment_status: "Verified",
          completed_quantity: "20.00",
          work_hours: "4.00"
        },
        {
          id: 62,
          accomplishment_status: "Submitted",
          completed_quantity: "5.00",
          work_hours: "1.00"
        }
      ];
    }

    if (sql.includes("SELECT LAST_INSERT_ID()")) {
      return [{ id: 900 }];
    }

    if (sql.includes("DELETE nr") || sql.includes("DELETE e")) {
      return [{ affectedRows: 0 }, []];
    }

    if (sql.includes("INSERT INTO audit_logs")) {
      return [{ affectedRows: 1 }, []];
    }

    throw new Error(`Unexpected SQL in test: ${sql}`);
  });

  sequelize.transaction = async callback => {
    const result = await callback({ LOCK: { UPDATE: "UPDATE" } });
    committed = true;
    return result;
  };

  WorkAccomplishment.destroy = async options => {
    accomplishmentWhere = options.where;
    return 2;
  };
  ProductivityReview.destroy = async options => {
    reviewWhere = options.where;
    return 2;
  };

  try {
    const captured = responseCapture();
    await deleteWorkerProductivityRecords({
      user: manager,
      params: { workerId: "31" },
      body: { confirmation: "PERMANENT_DELETE" }
    }, captured.res, error => {
      throw error;
    });

    assert.equal(captured.status, 200);
    assert.equal(captured.body.data.reviewCount, 2);
    assert.equal(captured.body.data.accomplishmentCount, 2);
    assert.deepEqual(accomplishmentWhere, { worker_id: 31 });
    assert.deepEqual(reviewWhere, { worker_id: 31 });
    assert.equal(committed, true);

    const statements = stub.calls.map(call => call.sql);
    const recipientDelete = stub.calls.find(
      call => call.sql.includes("DELETE nr")
    );
    assert.deepEqual(
      recipientDelete.options.replacements,
      ["work_accomplishment", 31, "productivity_review", 31, 401]
    );
    assert.equal(statements.some(sql => /DELETE\s+(?:FROM\s+)?workers/i.test(sql)), false);
    assert.equal(statements.some(sql => /DELETE\s+(?:FROM\s+)?users/i.test(sql)), false);
    assert.equal(statements.some(sql => /DELETE\s+(?:FROM\s+)?task_assignments/i.test(sql)), false);
  } finally {
    stub.restore();
    sequelize.transaction = originalTransaction;
    WorkAccomplishment.destroy = originalAccomplishmentDestroy;
    ProductivityReview.destroy = originalReviewDestroy;
  }
});

test("target deletion permanently removes only linked accomplishments and target", async () => {
  const originalTransaction = sequelize.transaction;
  const originalTargetFind = ProductivityTarget.findByPk;
  const originalAccomplishmentFind = WorkAccomplishment.findAll;
  const originalAccomplishmentDestroy = WorkAccomplishment.destroy;
  let targetDeleted = false;
  let accomplishmentsDeleted;
  const target = {
    id: 81,
    project_id: 15,
    task_id: 22,
    target_name: "Test target",
    target_status: "In Progress",
    destroy: async () => {
      targetDeleted = true;
    }
  };
  const stub = installQueryStub(async sql => {
    if (sql.includes("SELECT LAST_INSERT_ID()")) {
      return [{ id: 901 }];
    }

    if (sql.includes("INSERT INTO audit_logs")) {
      return [{ affectedRows: 1 }, []];
    }

    if (sql.includes("DELETE nr") || sql.includes("DELETE e")) {
      return [{ affectedRows: 0 }, []];
    }

    if (sql.includes("SELECT DISTINCT u.id") && sql.includes("task_assignments")) {
      return [{ id: 401 }];
    }

    if (sql.includes("SELECT DISTINCT u.id") && sql.includes("project_supervisors")) {
      return [{ id: 402 }];
    }

    if (sql.includes("INSERT INTO notification_events")) {
      return [{ insertId: 902 }, []];
    }

    if (sql.includes("INSERT INTO notification_recipients")) {
      return [{ affectedRows: 2 }, []];
    }

    throw new Error(`Unexpected SQL in test: ${sql}`);
  });

  sequelize.transaction = async callback =>
    callback({ LOCK: { UPDATE: "UPDATE" } });
  ProductivityTarget.findByPk = async () => target;
  WorkAccomplishment.findAll = async () => [
    {
      id: 91,
      worker_id: 31,
      accomplishment_status: "Verified",
      completed_quantity: "20.00",
      work_hours: "4.00"
    },
    {
      id: 92,
      worker_id: 32,
      accomplishment_status: "Submitted",
      completed_quantity: "5.00",
      work_hours: "1.00"
    }
  ];
  WorkAccomplishment.destroy = async options => {
    accomplishmentsDeleted = options.where;
    return 2;
  };

  try {
    const captured = responseCapture();
    await deleteTarget({
      user: manager,
      params: { id: "81" },
      body: { confirmation: "PERMANENT_DELETE" }
    }, captured.res, error => {
      throw error;
    });

    assert.equal(captured.status, 200);
    assert.equal(captured.body.data.deleted, true);
    assert.equal(captured.body.data.accomplishmentCount, 2);
    assert.deepEqual(accomplishmentsDeleted, { target_id: 81 });
    assert.equal(targetDeleted, true);
    assert.equal(target.target_status, "In Progress");
  } finally {
    stub.restore();
    sequelize.transaction = originalTransaction;
    ProductivityTarget.findByPk = originalTargetFind;
    WorkAccomplishment.findAll = originalAccomplishmentFind;
    WorkAccomplishment.destroy = originalAccomplishmentDestroy;
  }
});

test("permanent deletion requires a manager role and explicit confirmation", async () => {
  const handlers = [
    {
      handler: deleteWorkerProductivityRecords,
      params: { workerId: "31" },
      role: "Worker"
    },
    {
      handler: deleteTarget,
      params: { id: "81" },
      role: "Site Supervisor"
    }
  ];

  for (const { handler, params, role } of handlers) {
    const captured = responseCapture();
    await handler({
      user: { id: 900, roles: [role] },
      params,
      body: { confirmation: "PERMANENT_DELETE" }
    }, captured.res, error => {
      throw error;
    });
    assert.equal(captured.status, 403);
  }

  const captured = responseCapture();
  await deleteTarget({
    user: manager,
    params: { id: "81" },
    body: {}
  }, captured.res, error => {
    throw error;
  });
  assert.equal(captured.status, 400);
});

test("a failed dependent delete rejects the transaction and does not report success", async () => {
  const originalTransaction = sequelize.transaction;
  const originalAccomplishmentDestroy = WorkAccomplishment.destroy;
  const originalReviewDestroy = ProductivityReview.destroy;
  const originalConsoleError = console.error;
  let rolledBack = false;
  const stub = installQueryStub(async sql => {
    if (sql.includes("FROM workers") && sql.includes("FOR UPDATE")) {
      return [{
        id: 31,
        user_id: 401,
        employment_status: "Active",
        first_name: "Worker",
        middle_name: null,
        last_name: "A"
      }];
    }

    if (sql.includes("FROM productivity_reviews") && sql.includes("FOR UPDATE")) {
      return [{ id: 51 }];
    }

    if (sql.includes("FROM work_accomplishments") && sql.includes("FOR UPDATE")) {
      return [{ id: 61, accomplishment_status: "Verified", completed_quantity: "1", work_hours: "1" }];
    }

    if (sql.includes("SELECT LAST_INSERT_ID()")) {
      return [{ id: 900 }];
    }

    if (sql.includes("DELETE nr") || sql.includes("DELETE e")) {
      return [{ affectedRows: 0 }, []];
    }

    if (sql.includes("INSERT INTO audit_logs")) {
      return [{ affectedRows: 1 }, []];
    }

    throw new Error(`Unexpected SQL in test: ${sql}`);
  });

  sequelize.transaction = async callback => {
    try {
      const result = await callback({ LOCK: { UPDATE: "UPDATE" } });
      return result;
    } catch (error) {
      rolledBack = true;
      throw error;
    }
  };
  WorkAccomplishment.destroy = async () => {
    throw new Error("Simulated dependent delete failure.");
  };
  ProductivityReview.destroy = async () => 1;
  console.error = () => {};

  try {
    const captured = responseCapture();
    await deleteWorkerProductivityRecords({
      user: manager,
      params: { workerId: "31" },
      body: { confirmation: "PERMANENT_DELETE" }
    }, captured.res, error => {
      throw error;
    });

    assert.equal(rolledBack, true);
    assert.equal(captured.status, 500);
    assert.equal(captured.body.success, false);
  } finally {
    stub.restore();
    sequelize.transaction = originalTransaction;
    WorkAccomplishment.destroy = originalAccomplishmentDestroy;
    ProductivityReview.destroy = originalReviewDestroy;
    console.error = originalConsoleError;
  }
});
