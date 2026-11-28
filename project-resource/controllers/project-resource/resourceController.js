import {
  rows,
  one,
  run,
  insert,
  atomic,
  createCoded,
  audit,
  today
} from "../../models/project-resource/database.js";

import {
  HttpError,
  check,
  id,
  text,
  optional,
  choice,
  money,
  quantity,
  ymd,
  limitFields,
  ok
} from "./helpers.js";

import {
  scopeIds
} from "../../middleware/role.js";

const CONDITIONS = ["Excellent", "Good", "Fair", "Poor"];

function found(value, label = "Record") {
  if (!value) {
    throw new HttpError(404, `${label} not found.`);
  }
  return value;
}

async function updateFields(table, recordId, data) {
  const fields = Object.keys(data);
  check(fields.length > 0, "No fields supplied.");

  return run(
    `UPDATE ${table}
     SET ${fields.map(key => `\`${key}\` = :${key}`).join(", ")}
     WHERE id = :id`,
    { ...data, id: recordId }
  );
}

async function projectExists(projectId) {
  return Boolean(
    await one(
      "SELECT id FROM projects WHERE id = :id",
      { id: projectId }
    )
  );
}

async function projectRecords(req, query) {
  const ids = await scopeIds(req);

  if (ids !== null && !ids.length) return [];

  return rows(
    `${query}
       AND p.project_status <> 'Cancelled'
     ${
       ids === null ? "" : " AND p.id IN (:ids)"
     }
     ORDER BY r.id DESC`,
    ids === null ? {} : { ids }
  );
}

// MATERIAL INVENTORY

export async function getMaterials(req, res) {
  return ok(
    res,
    await rows(
      `SELECT * FROM materials
       WHERE material_status <> 'Inactive'
       ORDER BY id DESC`
    )
  );
}

export async function createMaterial(req, res) {
  const b = req.body;

  const data = {
    material_name: text(
      b.material_name, "Material name", 3, 150
    ),
    category: optional(b.category, 100),
    description: optional(b.description),
    unit_of_measure: text(
      b.unit_of_measure, "Unit", 1, 50
    ),
    minimum_stock: money(b.minimum_stock ?? 0),
    unit_cost: money(b.unit_cost ?? 0)
  };

  const created = await atomic(async tx => {
    const material = await createCoded(
      "materials",
      "material_code",
      "MAT",
      data,
      tx
    );

    await audit(
      req.user.id,
      "material.create",
      material.id,
      material.material_code,
      tx
    );

    return material;
  });

  return ok(res, created, 201);
}

export async function updateMaterial(req, res) {
  const materialId = id(req.params.id);

  const material = found(
    await one(
      `SELECT id, material_status
       FROM materials WHERE id = :id`,
      { id: materialId }
    ),
    "Material"
  );

  check(
    material.material_status === "Active",
    "Archived materials cannot be updated.",
    409
  );

  const data = limitFields(req.body, [
    "material_name",
    "category",
    "description",
    "unit_of_measure",
    "minimum_stock",
    "unit_cost"
  ]);

  if (data.material_name !== undefined) {
    data.material_name = text(
      data.material_name, "Material name", 3, 150
    );
  }

  for (const key of ["category", "description"]) {
    if (data[key] !== undefined) {
      data[key] = optional(
        data[key],
        key === "category" ? 100 : 2000
      );
    }
  }

  if (data.unit_of_measure !== undefined) {
    data.unit_of_measure = text(
      data.unit_of_measure, "Unit", 1, 50
    );
  }

  for (const key of ["minimum_stock", "unit_cost"]) {
    if (data[key] !== undefined) {
      data[key] = money(data[key]);
    }
  }

  await updateFields("materials", materialId, data);

  await audit(
    req.user.id,
    "material.update",
    materialId,
    "Material updated"
  );

  return ok(
    res,
    await one(
      "SELECT * FROM materials WHERE id = :id",
      { id: materialId }
    )
  );
}

export async function deleteMaterial(req, res) {
  const materialId = id(req.params.id);

  const material = found(
    await one(
      "SELECT * FROM materials WHERE id = :id",
      { id: materialId }
    ),
    "Material"
  );

  check(
    material.material_status === "Active",
    "Material is already archived.",
    409
  );

  check(
    Number(material.current_stock) === 0,
    "Material stock must be zero before archiving.",
    409
  );

  await atomic(async tx => {
    await run(
      `UPDATE materials
       SET material_status = 'Inactive'
       WHERE id = :id`,
      { id: materialId },
      tx
    );

    await audit(
      req.user.id,
      "material.delete",
      materialId,
      material.material_code,
      tx
    );
  });

  return ok(res, { id: materialId, archived: true });
}

// EQUIPMENT

export async function getEquipment(req, res) {
  return ok(
    res,
    await rows(
      `SELECT * FROM equipment
       WHERE equipment_status <> 'Retired'
       ORDER BY id DESC`
    )
  );
}

export async function createEquipment(req, res) {
  const b = req.body;

  const data = {
    equipment_name: text(
      b.equipment_name, "Equipment name", 3, 150
    ),
    equipment_type: optional(b.equipment_type, 100),
    description: optional(b.description),
    brand: optional(b.brand, 100),
    model: optional(b.model, 100),
    serial_number: optional(b.serial_number, 100),
    condition_status: choice(
      b.condition_status || "Good",
      CONDITIONS,
      "Condition"
    )
  };

  const created = await atomic(async tx => {
    const equipment = await createCoded(
      "equipment",
      "equipment_code",
      "EQP",
      data,
      tx
    );

    await audit(
      req.user.id,
      "equipment.create",
      equipment.id,
      equipment.equipment_code,
      tx
    );

    return equipment;
  });

  return ok(res, created, 201);
}

export async function updateEquipment(req, res) {
  const equipmentId = id(req.params.id);

  const equipment = found(
    await one(
      `SELECT id, equipment_status
       FROM equipment WHERE id = :id`,
      { id: equipmentId }
    ),
    "Equipment"
  );

  check(
    equipment.equipment_status !== "Retired",
    "Archived equipment cannot be updated.",
    409
  );

  const data = limitFields(req.body, [
    "equipment_name",
    "equipment_type",
    "description",
    "brand",
    "model",
    "serial_number",
    "condition_status",
    "next_maintenance_date"
  ]);

  if (data.equipment_name !== undefined) {
    data.equipment_name = text(
      data.equipment_name, "Equipment name", 3, 150
    );
  }

  for (const key of [
    "equipment_type",
    "description",
    "brand",
    "model",
    "serial_number"
  ]) {
    if (data[key] !== undefined) {
      data[key] = optional(
        data[key],
        key === "description" ? 2000 : 100
      );
    }
  }

  if (data.condition_status !== undefined) {
    data.condition_status = choice(
      data.condition_status,
      CONDITIONS,
      "Condition"
    );
  }

  if (data.next_maintenance_date !== undefined) {
    data.next_maintenance_date = ymd(
      data.next_maintenance_date,
      "Next maintenance date",
      true
    );
  }

  await updateFields("equipment", equipmentId, data);

  await audit(
    req.user.id,
    "equipment.update",
    equipmentId,
    "Equipment updated"
  );

  return ok(
    res,
    await one(
      "SELECT * FROM equipment WHERE id = :id",
      { id: equipmentId }
    )
  );
}

export async function deleteEquipment(req, res) {
  const equipmentId = id(req.params.id);

  const equipment = found(
    await one(
      "SELECT * FROM equipment WHERE id = :id",
      { id: equipmentId }
    ),
    "Equipment"
  );

  check(
    equipment.equipment_status === "Available",
    "Only available equipment can be archived.",
    409
  );

  await atomic(async tx => {
    await run(
      `UPDATE equipment
       SET equipment_status = 'Retired'
       WHERE id = :id`,
      { id: equipmentId },
      tx
    );

    await audit(
      req.user.id,
      "equipment.delete",
      equipmentId,
      equipment.equipment_code,
      tx
    );
  });

  return ok(res, { id: equipmentId, archived: true });
}

// RESOURCE REQUESTS

export async function getRequests(req, res) {
  const requests = await projectRecords(
    req,
    `SELECT r.*, p.project_name
     FROM resource_requests r
     JOIN projects p ON p.id = r.project_id
     WHERE 1=1`
  );

  if (!requests.length) return ok(res, []);

  const items = await rows(
    `SELECT i.*, m.material_name, e.equipment_name
     FROM resource_request_items i
     LEFT JOIN materials m ON m.id = i.material_id
     LEFT JOIN equipment e ON e.id = i.equipment_id
     WHERE i.request_id IN (:ids)
     ORDER BY i.id`,
    { ids: requests.map(request => request.id) }
  );

  const grouped = new Map();

  for (const item of items) {
    if (!grouped.has(item.request_id)) {
      grouped.set(item.request_id, []);
    }
    grouped.get(item.request_id).push(item);
  }

  return ok(
    res,
    requests.map(request => ({
      ...request,
      items: grouped.get(request.id) || []
    }))
  );
}

export async function createRequest(req, res) {
  const b = req.body;
  const projectId = id(b.project_id);

  // A Site Supervisor must be assigned to the project.
  const scopedIds = await scopeIds(req);

  check(
    scopedIds === null || scopedIds.includes(projectId),
    "Project is not assigned to you.",
    403
  );

  check(
    Array.isArray(b.items) &&
    b.items.length > 0 &&
    b.items.length <= 15,
    "Provide 1–15 request items."
  );

  const prepared = [];

  for (const item of b.items) {
    const type = choice(
      item.resource_type,
      ["Material", "Equipment"],
      "Resource type"
    );

    const resourceId = id(
      type === "Material"
        ? item.material_id
        : item.equipment_id
    );

    const requested = quantity(
      item.requested_quantity
    );

    if (type === "Equipment") {
      check(
        requested === 1,
        "Equipment quantity must equal 1."
      );
    }

    const table = type === "Material"
      ? "materials"
      : "equipment";

    const resource = await one(
      type === "Material"
        ? `SELECT id FROM ${table}
           WHERE id = :id
             AND material_status = 'Active'`
        : `SELECT id FROM ${table}
           WHERE id = :id
             AND equipment_status <> 'Retired'`,
      { id: resourceId }
    );

    check(resource, `${type} not found or archived.`, 404);

    prepared.push({
      resource_type: type,
      material_id: type === "Material" ? resourceId : null,
      equipment_id: type === "Equipment" ? resourceId : null,
      requested_quantity: requested
    });
  }

  const created = await atomic(async tx => {
    const request = await createCoded(
      "resource_requests",
      "request_code",
      "REQ",
      {
        project_id: projectId,
        requested_by: req.user.id,
        request_date: today(),
        needed_date: ymd(
          b.needed_date,
          "Needed date",
          true
        ),
        priority: choice(
          b.priority || "Medium",
          ["Low", "Medium", "High", "Urgent"],
          "Priority"
        ),
        purpose: text(
          b.purpose, "Request purpose", 3, 2000
        )
      },
      tx
    );

    for (const item of prepared) {
      await insert(
        `INSERT INTO resource_request_items
         (
           request_id, resource_type,
           material_id, equipment_id,
           requested_quantity
         )
         VALUES
         (
           :request, :resource_type,
           :material_id, :equipment_id,
           :requested_quantity
         )`,
        {
          ...item,
          request: request.id
        },
        tx
      );
    }

    await audit(
      req.user.id,
      "request.create",
      request.id,
      request.request_code,
      tx
    );

    return request;
  });

  return ok(res, created, 201);
}

export async function decideRequest(req, res) {
  const requestId = id(req.params.id);
  const decision = choice(
    req.params.decision,
    ["approve", "reject"],
    "Decision"
  );

  const initial = found(
    await one(
      "SELECT * FROM resource_requests WHERE id = :id",
      { id: requestId }
    ),
    "Request"
  );

  // Only the PM who manages this project can approve.
  const owned = await one(
    `SELECT id FROM projects
     WHERE id = :project
       AND project_manager_id = :user`,
    {
      project: initial.project_id,
      user: req.user.id
    }
  );

  check(owned, "You cannot approve this project's requests.", 403);

  const result = await atomic(async tx => {
    const request = found(
      await one(
        `SELECT * FROM resource_requests
         WHERE id = :id FOR UPDATE`,
        { id: requestId },
        tx
      ),
      "Request"
    );

    check(
      request.request_status === "Pending",
      "Only pending requests can be decided.",
      409
    );

    const status =
      decision === "approve" ? "Approved" : "Rejected";

    await run(
      `UPDATE resource_requests
       SET request_status = :status,
           approved_by = :user,
           approved_at = NOW()
       WHERE id = :id`,
      {
        id: requestId,
        user: req.user.id,
        status
      },
      tx
    );

    if (decision === "approve") {
      await run(
        `UPDATE resource_request_items
         SET approved_quantity = requested_quantity
         WHERE request_id = :id`,
        { id: requestId },
        tx
      );
    }

    await audit(
      req.user.id,
      `request.${decision}`,
      requestId,
      request.request_code,
      tx
    );

    return {
      id: requestId,
      request_status: status
    };
  });

  return ok(res, result);
}

// STOCK MOVEMENTS

async function stockChange(materialId, type, amount, context, tx) {
  const material = found(
    await one(
      `SELECT *
       FROM materials
       WHERE id = :id
       FOR UPDATE`,
      { id: materialId },
      tx
    ),
    "Material"
  );

  check(
    material.material_status === "Active",
    "Material is inactive.",
    409
  );

  const increasing =
    type === "Stock In" || type === "Return";

  const current = Number(material.current_stock);
  const updated =
    current + (increasing ? amount : -amount);

  check(
    updated >= 0,
    "Insufficient material stock.",
    409
  );

  await run(
    `UPDATE materials
     SET current_stock = :stock
     WHERE id = :id`,
    {
      id: materialId,
      stock: updated
    },
    tx
  );

  const movementId = await insert(
    `INSERT INTO material_stock_movements
     (
       material_id, project_id,
       recorded_by, movement_type,
       quantity, reference_number, remarks
     )
     VALUES
     (
       :material, :project,
       :user, :type,
       :quantity, :reference, :remarks
     )`,
    {
      material: materialId,
      project: context.project_id || null,
      user: context.user,
      type,
      quantity: amount,
      reference: context.reference || null,
      remarks: context.remarks || null
    },
    tx
  );

  return {
    id: movementId,
    current_stock: updated
  };
}

export async function getMovements(req, res) {
  return ok(
    res,
    await rows(
      `SELECT msm.*, m.material_name, p.project_name
       FROM material_stock_movements msm
       LEFT JOIN materials m ON m.id = msm.material_id
       LEFT JOIN projects p ON p.id = msm.project_id
       ORDER BY msm.id DESC
       LIMIT 500`
    )
  );
}

export async function moveStock(req, res) {
  const materialId = id(req.params.id);
  const b = req.body;

  const type = choice(
    b.movement_type,
    ["Stock In", "Stock Out", "Return"],
    "Movement type"
  );

  const amount = quantity(b.quantity);

  const projectId = b.project_id
    ? id(b.project_id)
    : null;

  if (projectId) {
    check(
      await projectExists(projectId),
      "Project not found.",
      404
    );
  }

  const movement = await atomic(async tx => {
    const result = await stockChange(
      materialId,
      type,
      amount,
      {
        user: req.user.id,
        project_id: projectId,
        reference: optional(
          b.reference_number, 100
        ),
        remarks: optional(b.remarks)
      },
      tx
    );

    await audit(
      req.user.id,
      "stock.movement",
      materialId,
      `${type} ${amount}`,
      tx
    );

    return result;
  });

  return ok(res, movement, 201);
}

// EQUIPMENT ALLOCATIONS

export async function getAllocations(req, res) {
  return ok(
    res,
    await projectRecords(
      req,
      `SELECT r.*, e.equipment_name, p.project_name
       FROM equipment_allocations r
       JOIN equipment e ON e.id = r.equipment_id
       JOIN projects p ON p.id = r.project_id
       WHERE 1=1`
    )
  );
}

export async function allocateEquipment(req, res) {
  const projectId = id(req.body.project_id);
  const equipmentId = id(req.body.equipment_id);

  check(
    await projectExists(projectId),
    "Project not found.",
    404
  );

  const allocation = await atomic(async tx => {
    const equipment = found(
      await one(
        `SELECT * FROM equipment
         WHERE id = :id FOR UPDATE`,
        { id: equipmentId },
        tx
      ),
      "Equipment"
    );

    check(
      equipment.equipment_status === "Available",
      "Equipment is not available.",
      409
    );

    const allocationId = await insert(
      `INSERT INTO equipment_allocations
       (
         equipment_id, project_id, allocated_by,
         allocation_date, expected_return_date,
         condition_on_release, remarks
       )
       VALUES
       (
         :equipment, :project, :user,
         :date, :returnDate,
         :condition, :remarks
       )`,
      {
        equipment: equipmentId,
        project: projectId,
        user: req.user.id,
        date: today(),
        returnDate: ymd(
          req.body.expected_return_date,
          "Expected return date",
          true
        ),
        condition: equipment.condition_status,
        remarks: optional(req.body.remarks)
      },
      tx
    );

    await run(
      `UPDATE equipment
       SET equipment_status = 'In Use'
       WHERE id = :id`,
      { id: equipmentId },
      tx
    );

    await audit(
      req.user.id,
      "equipment.allocate",
      allocationId,
      `Project #${projectId}`,
      tx
    );

    return {
      id: allocationId,
      equipment_id: equipmentId
    };
  });

  return ok(res, allocation, 201);
}

export async function returnEquipment(req, res) {
  const allocationId = id(req.params.id);

  const condition = choice(
    req.body.condition_on_return,
    CONDITIONS,
    "Condition on return"
  );

  const result = await atomic(async tx => {
    const allocation = found(
      await one(
        `SELECT * FROM equipment_allocations
         WHERE id = :id FOR UPDATE`,
        { id: allocationId },
        tx
      ),
      "Allocation"
    );

    check(
      ["Allocated", "In Use"].includes(
        allocation.allocation_status
      ),
      "Equipment has already been returned.",
      409
    );

    await run(
      `UPDATE equipment_allocations
       SET allocation_status = 'Returned',
           actual_return_date = :date,
           condition_on_return = :condition
       WHERE id = :id`,
      {
        id: allocationId,
        date: today(),
        condition
      },
      tx
    );

    await run(
      `UPDATE equipment
       SET condition_status = :condition,
           equipment_status = :status
       WHERE id = :id`,
      {
        id: allocation.equipment_id,
        condition,
        status: condition === "Poor"
          ? "Under Maintenance"
          : "Available"
      },
      tx
    );

    await audit(
      req.user.id,
      "equipment.return",
      allocationId,
      `Returned: ${condition}`,
      tx
    );

    return {
      id: allocationId,
      allocation_status: "Returned"
    };
  });

  return ok(res, result);
}

export async function getEquipmentChecks(req, res) {
  const ids = await scopeIds(req);

  if (ids !== null && !ids.length) {
    return ok(res, { equipment: [] });
  }

  const equipment = await rows(
    `SELECT DISTINCT e.*
     FROM equipment e
     JOIN equipment_allocations a
       ON a.equipment_id = e.id
     WHERE a.allocation_status IN ('Allocated', 'In Use')
     ${
       ids === null ? "" : "AND a.project_id IN (:ids)"
     }
     ORDER BY e.equipment_name`,
    ids === null ? {} : { ids }
  );

  return ok(res, { equipment });
}

// RESOURCE FULFILLMENT

async function updateRequestStatus(requestId, tx) {
  const items = await rows(
    `SELECT approved_quantity, fulfilled_quantity
     FROM resource_request_items
     WHERE request_id = :id`,
    { id: requestId },
    tx
  );

  const completed =
    items.length > 0 &&
    items.every(item =>
      Number(item.approved_quantity) > 0 &&
      Number(item.fulfilled_quantity) >=
      Number(item.approved_quantity)
    );

  const partially = items.some(item =>
    Number(item.fulfilled_quantity) > 0
  );

  const status =
    completed ? "Fulfilled" :
    partially ? "Partially Fulfilled" :
    "Approved";

  await run(
    `UPDATE resource_requests
     SET request_status = :status
     WHERE id = :id`,
    { id: requestId, status },
    tx
  );

  return status;
}

export async function fulfillItem(req, res) {
  const itemId = id(req.params.id);

  const result = await atomic(async tx => {
    const item = found(
      await one(
        `SELECT
           i.*, r.project_id,
           r.request_code, r.request_status
         FROM resource_request_items i
         JOIN resource_requests r
           ON r.id = i.request_id
         WHERE i.id = :id
         FOR UPDATE`,
        { id: itemId },
        tx
      ),
      "Request item"
    );

    check(
      ["Approved", "Partially Fulfilled"].includes(
        item.request_status
      ),
      "Request has not been approved.",
      409
    );

    const remaining =
      Number(item.approved_quantity) -
      Number(item.fulfilled_quantity);

    check(
      remaining > 0,
      "Request item already fulfilled.",
      409
    );

    let fulfilled = 1;

    if (item.resource_type === "Material") {
      fulfilled = quantity(req.body.quantity);

      check(
        fulfilled <= remaining,
        "Quantity exceeds approved remaining quantity.",
        409
      );
    } else {
      check(
        remaining === 1,
        "Equipment quantity must be 1.",
        409
      );

      const equipment = found(
        await one(
          `SELECT * FROM equipment
           WHERE id = :id FOR UPDATE`,
          { id: item.equipment_id },
          tx
        ),
        "Equipment"
      );

      check(
        equipment.equipment_status === "Available",
        "Equipment is unavailable.",
        409
      );

      await insert(
        `INSERT INTO equipment_allocations
         (
           equipment_id, project_id, allocated_by,
           allocation_date, expected_return_date,
           condition_on_release, remarks
         )
         VALUES
         (
           :equipment, :project, :user,
           :date, :returnDate,
           :condition, :remarks
         )`,
        {
          equipment: item.equipment_id,
          project: item.project_id,
          user: req.user.id,
          date: today(),
          returnDate: ymd(
            req.body.expected_return_date,
            "Return date",
            true
          ),
          condition: equipment.condition_status,
          remarks: `Resource request ${item.request_code}`
        },
        tx
      );

      await run(
        `UPDATE equipment
         SET equipment_status = 'In Use'
         WHERE id = :id`,
        { id: item.equipment_id },
        tx
      );
    }

    await run(
      `UPDATE resource_request_items
       SET fulfilled_quantity = fulfilled_quantity + :amount
       WHERE id = :id`,
      { id: itemId, amount: fulfilled },
      tx
    );

    const status = await updateRequestStatus(
      item.request_id,
      tx
    );

    await audit(
      req.user.id,
      "request.fulfill",
      item.request_id,
      `Fulfilled item #${itemId}`,
      tx
    );

    return {
      id: itemId,
      fulfilled,
      request_status: status
    };
  });

  return ok(res, result);
}

// SUPPLIERS

export async function getSuppliers(req, res) {
  return ok(
    res,
    await rows(
      "SELECT * FROM suppliers ORDER BY supplier_name"
    )
  );
}

export async function createSupplier(req, res) {
  const b = req.body;

  const data = {
    supplier_name: text(
      b.supplier_name, "Supplier name", 3, 150
    ),
    contact_person: optional(b.contact_person, 150),
    contact_number: optional(b.contact_number, 30),
    email: optional(b.email, 150),
    address: optional(b.address)
  };

  const supplier = await atomic(async tx => {
    const created = await createCoded(
      "suppliers",
      "supplier_code",
      "SUP",
      data,
      tx
    );

    await audit(
      req.user.id,
      "supplier.create",
      created.id,
      created.supplier_code,
      tx
    );

    return created;
  });

  return ok(res, supplier, 201);
}

// RECEIPTS

export async function getReceipts(req, res) {
  return ok(
    res,
    await rows(
      `SELECT r.*, s.supplier_name
       FROM material_receipts r
       JOIN suppliers s ON s.id = r.supplier_id
       ORDER BY r.id DESC
       LIMIT 500`
    )
  );
}

export async function createReceipt(req, res) {
  const b = req.body;

  const supplierId = id(b.supplier_id);
  const projectId = b.project_id
    ? id(b.project_id)
    : null;

  const supplier = await one(
    `SELECT id FROM suppliers
     WHERE id = :id
       AND supplier_status = 'Active'`,
    { id: supplierId }
  );

  check(supplier, "Supplier not found or inactive.", 404);

  if (projectId) {
    check(
      await projectExists(projectId),
      "Project not found.",
      404
    );
  }

  check(
    Array.isArray(b.items) &&
    b.items.length >= 1 &&
    b.items.length <= 20,
    "Receipt must have 1–20 items."
  );

  const items = b.items.map(item => ({
    material_id: id(item.material_id),
    received_quantity: quantity(item.received_quantity),
    unit_cost: money(item.unit_cost),
    item_condition: choice(
      item.item_condition || "Good",
      ["Good", "Damaged", "Rejected"],
      "Item condition"
    )
  }));

  for (const item of items) {
    check(
      await one(
        `SELECT id FROM materials
         WHERE id = :id
           AND material_status = 'Active'`,
        { id: item.material_id }
      ),
      "Material not found or archived.",
      404
    );
  }

  const receipt = await atomic(async tx => {
    const created = await createCoded(
      "material_receipts",
      "receipt_code",
      "RCPT",
      {
        supplier_id: supplierId,
        project_id: projectId,
        received_by: req.user.id,
        delivery_reference: optional(
          b.delivery_reference, 100
        ),
        receipt_date: today(),
        receipt_status: "Received"
      },
      tx
    );

    for (const item of items) {
      await insert(
        `INSERT INTO material_receipt_items
         (
           receipt_id, material_id,
           ordered_quantity, received_quantity,
           unit_cost, item_condition
         )
         VALUES
         (
           :receipt, :material,
           :quantity, :quantity,
           :unitCost, :condition
         )`,
        {
          receipt: created.id,
          material: item.material_id,
          quantity: item.received_quantity,
          unitCost: item.unit_cost,
          condition: item.item_condition
        },
        tx
      );
    }

    await audit(
      req.user.id,
      "receipt.create",
      created.id,
      created.receipt_code,
      tx
    );

    return created;
  });

  return ok(res, receipt, 201);
}