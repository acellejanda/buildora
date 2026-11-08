
import {
  rows, one, run, insert, atomic
} from "../../models/project-resource/database.js";

import {
  check, success, id, text, number, enumeration,
  day, today, code, pagination
} from "./helpers.js";

import {
  project, scopeIds, activeProject, has, PM, SS, RM
} from "./auth.js";

const conditions = ["Excellent", "Good", "Fair", "Poor"];

// ======================================
// MATERIALS
// ======================================

export async function listMaterials(req, res) {
  success(res, await rows(
    `SELECT * FROM materials
     ORDER BY id DESC LIMIT :limit OFFSET :offset`,
    pagination(req)
  ));
}

export async function createMaterial(req, res) {
  const b = req.body;

  const mid = await insert(
    `INSERT INTO materials
     (material_code,material_name,description,category,
      unit_of_measure,current_stock,minimum_stock,
      unit_cost,material_status)
     VALUES
     (:code,:name,:description,:category,
      :unit,0,:minimum,:cost,'Active')`,
    {
      code: text(b.material_code, "material_code", 50),
      name: text(b.material_name, "material_name", 150),
      description: text(b.description, "description", 10000, true),
      category: text(b.category, "category", 100, true),
      unit: text(b.unit_of_measure, "unit_of_measure", 50),
      minimum: number(b.minimum_stock ?? 0, "minimum_stock"),
      cost: number(b.unit_cost ?? 0, "unit_cost")
    }
  );

  success(
    res,
    await one("SELECT * FROM materials WHERE id=:id", { id: mid }),
    201
  );
}

export async function updateMaterial(req, res) {
  const mid = id(req.params.id);
  const m = await one(
    "SELECT * FROM materials WHERE id=:id",
    { id: mid }
  );
  check(m, 404, "Material not found");

  const b = req.body;

  // Stock is only changed through stock movement workflows.
  await run(
    `UPDATE materials
     SET material_name=:name,description=:description,
         category=:category,unit_of_measure=:unit,
         minimum_stock=:minimum,unit_cost=:cost,
         material_status=:status
     WHERE id=:id`,
    {
      id: mid,
      name: text(b.material_name ?? m.material_name, "material_name", 150),
      description: text(b.description ?? m.description, "description", 10000, true),
      category: text(b.category ?? m.category, "category", 100, true),
      unit: text(b.unit_of_measure ?? m.unit_of_measure, "unit_of_measure", 50),
      minimum: number(b.minimum_stock ?? m.minimum_stock, "minimum_stock"),
      cost: number(b.unit_cost ?? m.unit_cost, "unit_cost"),
      status: enumeration(
        b.material_status, ["Active", "Inactive"],
        "material_status", m.material_status
      )
    }
  );

  success(
    res,
    await one("SELECT * FROM materials WHERE id=:id", { id: mid })
  );
}

// ======================================
// STOCK MOVEMENTS
// ======================================

export async function stock(req, res) {
  const mid = id(req.params.id);
  const b = req.body;

  const type = enumeration(
    b.movement_type,
    ["Stock In", "Stock Out", "Return"],
    "movement_type"
  );

  const qty = number(b.quantity, "quantity", false);
  const projectId = b.project_id ? id(b.project_id) : null;

  if (projectId) await project(req, projectId);

  const result = await atomic(async tx => {
    const m = await one(
      `SELECT * FROM materials WHERE id=:id FOR UPDATE`,
      { id: mid }, tx
    );

    check(
      m && m.material_status === "Active",
      409,
      "Material not found or inactive"
    );

    const delta = type === "Stock Out" ? -qty : qty;

    check(
      Number(m.current_stock) + delta >= -0.000001,
      409, "Insufficient stock"
    );

    await run(
      `UPDATE materials
       SET current_stock=current_stock+:delta
       WHERE id=:id`,
      { id: mid, delta }, tx
    );

    const movement = await insert(
      `INSERT INTO material_stock_movements
       (material_id,project_id,recorded_by,movement_type,
        quantity,reference_number,remarks)
       VALUES
       (:material,:project,:by,:type,:qty,:reference,:remarks)`,
      {
        material: mid,
        project: projectId,
        by: req.projectResourceUser.id,
        type, qty,
        reference: text(b.reference_number, "reference_number", 100, true),
        remarks: text(b.remarks, "remarks", 10000, true)
      },
      tx
    );

    return {
      id: movement,
      material_id: mid,
      movement_type: type,
      quantity: qty,
      current_stock: Number(
        (Number(m.current_stock) + delta).toFixed(2)
      )
    };
  });

  success(res, result, 201);
}

export async function listMovements(req, res) {
  const pg = pagination(req);

  if (has(req, RM)) {
    return success(res, await rows(
      `SELECT * FROM material_stock_movements
       ORDER BY id DESC LIMIT :limit OFFSET :offset`,
      pg
    ));
  }

  const ids = await scopeIds(req);
  if (!ids.length) return success(res, []);

  success(res, await rows(
    `SELECT * FROM material_stock_movements
     WHERE project_id IN (:ids)
     ORDER BY id DESC LIMIT :limit OFFSET :offset`,
    { ids, ...pg }
  ));
}

// ======================================
// EQUIPMENT
// ======================================

export async function listEquipment(req, res) {
  success(res, await rows(
    `SELECT * FROM equipment
     ORDER BY id DESC LIMIT :limit OFFSET :offset`,
    pagination(req)
  ));
}

export async function createEquipment(req, res) {
  const b = req.body;

  const eid = await insert(
    `INSERT INTO equipment
     (equipment_code,equipment_name,equipment_type,
      description,brand,model,serial_number,
      purchase_date,purchase_cost,
      equipment_status,condition_status)
     VALUES
     (:code,:name,:type,:description,:brand,:model,
      :serial,:purchase,:cost,'Available',:condition)`,
    {
      code: text(b.equipment_code, "equipment_code", 50),
      name: text(b.equipment_name, "equipment_name", 150),
      type: text(b.equipment_type, "equipment_type", 100, true),
      description: text(b.description, "description", 10000, true),
      brand: text(b.brand, "brand", 100, true),
      model: text(b.model, "model", 100, true),
      serial: text(b.serial_number, "serial_number", 100, true),
      purchase: day(b.purchase_date, "purchase_date", true),
      cost: b.purchase_cost == null
        ? null : number(b.purchase_cost, "purchase_cost"),
      condition: enumeration(
        b.condition_status, conditions,
        "condition_status", "Good"
      )
    }
  );

  success(
    res,
    await one("SELECT * FROM equipment WHERE id=:id", { id: eid }),
    201
  );
}

export async function updateEquipment(req, res) {
  const eid = id(req.params.id);
  const e = await one(
    "SELECT * FROM equipment WHERE id=:id",
    { id: eid }
  );
  check(e, 404, "Equipment not found");

  const b = req.body;

  await run(
    `UPDATE equipment
     SET equipment_name=:name,equipment_type=:type,
         description=:description,
         condition_status=:condition,
         next_maintenance_date=:nextDate
     WHERE id=:id`,
    {
      id: eid,
      name: text(b.equipment_name ?? e.equipment_name, "equipment_name", 150),
      type: text(b.equipment_type ?? e.equipment_type, "equipment_type", 100, true),
      description: text(b.description ?? e.description, "description", 10000, true),
      condition: enumeration(
        b.condition_status, conditions,
        "condition_status", e.condition_status
      ),
      nextDate: day(
        b.next_maintenance_date ?? e.next_maintenance_date,
        "next_maintenance_date", true
      )
    }
  );

  success(
    res,
    await one("SELECT * FROM equipment WHERE id=:id", { id: eid })
  );
}

// ======================================
// EQUIPMENT ALLOCATION HELPER
// ======================================

async function createAllocation(
  req, equipmentId, projectId, body, tx
) {
  const e = await one(
    `SELECT * FROM equipment WHERE id=:id FOR UPDATE`,
    { id: id(equipmentId) }, tx
  );

  check(e, 404, "Equipment not found");
  check(
    e.equipment_status === "Available",
    409, "Equipment is not available"
  );

  const worker = body.assigned_to ? id(body.assigned_to) : null;

  if (worker) {
    check(
      await one(
        `SELECT id FROM worker_assignments
         WHERE worker_id=:worker AND project_id=:project
           AND assignment_status IN ('Assigned','In Progress')`,
        { worker, project: projectId }, tx
      ),
      409, "Worker not assigned to project"
    );
  }

  const aid = await insert(
    `INSERT INTO equipment_allocations
     (equipment_id,project_id,allocated_by,assigned_to,
      allocation_date,expected_return_date,
      allocation_status,condition_on_release,remarks)
     VALUES
     (:equipment,:project,:by,:worker,:date,:expected,
      'Allocated',:condition,:remarks)`,
    {
      equipment: e.id,
      project: projectId,
      by: req.projectResourceUser.id,
      worker,
      date: today(),
      expected: day(
        body.expected_return_date,
        "expected_return_date", true
      ),
      condition: e.condition_status,
      remarks: text(body.remarks, "remarks", 10000, true)
    },
    tx
  );

  await run(
    `UPDATE equipment SET equipment_status='In Use'
     WHERE id=:id`,
    { id: e.id }, tx
  );

  return {
    id: aid,
    equipment_id: e.id,
    project_id: projectId
  };
}

// ======================================
// EQUIPMENT ALLOCATIONS
// ======================================

export async function listAllocations(req, res) {
  const ids = await scopeIds(req);
  if (!ids.length) return success(res, []);

  success(res, await rows(
    `SELECT a.*,e.equipment_name,p.project_name
     FROM equipment_allocations a
     JOIN equipment e ON e.id=a.equipment_id
     JOIN projects p ON p.id=a.project_id
     WHERE a.project_id IN (:ids)
     ORDER BY a.id DESC
     LIMIT :limit OFFSET :offset`,
    { ids, ...pagination(req) }
  ));
}

export async function allocate(req, res) {
  const pid = id(req.body.project_id);
  await project(req, pid);

  const result = await atomic(tx =>
    createAllocation(
      req, req.body.equipment_id, pid, req.body, tx
    )
  );

  success(res, result, 201);
}

export async function returnEquipment(req, res) {
  const aid = id(req.params.id);

  const condition = enumeration(
    req.body.condition_on_return,
    conditions, "condition_on_return", "Good"
  );

  const result = await atomic(async tx => {
    const a = await one(
      `SELECT * FROM equipment_allocations
       WHERE id=:id FOR UPDATE`,
      { id: aid }, tx
    );

    check(a, 404, "Allocation not found");
    check(
      ["Allocated", "In Use"].includes(a.allocation_status),
      409, "Allocation already closed"
    );

    await run(
      `UPDATE equipment_allocations
       SET allocation_status='Returned',
           actual_return_date=:date,
           condition_on_return=:condition
       WHERE id=:id`,
      { id: aid, date: today(), condition }, tx
    );

    await run(
      `UPDATE equipment
       SET equipment_status=:status,
           condition_status=:condition
       WHERE id=:id`,
      {
        id: a.equipment_id,
        condition,
        status: condition === "Poor"
          ? "Under Maintenance" : "Available"
      },
      tx
    );

    return { id: aid, allocation_status: "Returned" };
  });

  success(res, result);
}

// ======================================
// RESOURCE REQUESTS
// ======================================

function normalizeItems(body) {
  const source = Array.isArray(body.items)
    ? body.items : [body];

  check(
    source.length > 0 && source.length <= 25,
    400, "Provide 1–25 request items"
  );

  return source.map(b => {
    const type = enumeration(
      b.resource_type, ["Material", "Equipment"],
      "resource_type"
    );

    const quantity = number(
      b.requested_quantity,
      "requested_quantity", false
    );

    check(
      type !== "Equipment" || quantity === 1,
      400, "Equipment quantity must equal 1"
    );

    return {
      type,
      quantity,
      material_id: type === "Material"
        ? id(b.material_id ?? b.resource_id) : null,
      equipment_id: type === "Equipment"
        ? id(b.equipment_id ?? b.resource_id) : null
    };
  });
}

export async function submitRequest(req, res) {
  const b = req.body;
  const pid = id(b.project_id);

  const p = await project(req, pid, "supervise");
  activeProject(p);

  const selected = normalizeItems(b);

  const result = await atomic(async tx => {
    for (const item of selected) {
      const found = item.type === "Material"
        ? await one(
            `SELECT id,material_status FROM materials
             WHERE id=:id`,
            { id: item.material_id }, tx
          )
        : await one(
            `SELECT id,equipment_status FROM equipment
             WHERE id=:id`,
            { id: item.equipment_id }, tx
          );

      check(found, 400, "Requested resource does not exist");
      check(
        item.type !== "Material" ||
        found.material_status === "Active",
        409, "Material is inactive"
      );
      check(
        item.type !== "Equipment" ||
        found.equipment_status !== "Retired",
        409, "Equipment is retired"
      );
    }

    const rid = await insert(
      `INSERT INTO resource_requests
       (request_code,project_id,requested_by,request_date,
        needed_date,request_status,priority,purpose,remarks)
       VALUES
       (:code,:project,:by,:date,:needed,
        'Pending',:priority,:purpose,:remarks)`,
      {
        code: text(
          b.request_code ?? code("REQ"), "request_code", 50
        ),
        project: pid,
        by: req.projectResourceUser.id,
        date: today(),
        needed: day(b.needed_date, "needed_date", true),
        priority: enumeration(
          b.priority, ["Low", "Medium", "High", "Urgent"],
          "priority", "Medium"
        ),
        purpose: text(b.purpose, "purpose", 10000, true),
        remarks: text(b.remarks, "remarks", 10000, true)
      },
      tx
    );

    for (const item of selected) {
      await run(
        `INSERT INTO resource_request_items
         (request_id,resource_type,material_id,equipment_id,
          requested_quantity,approved_quantity,fulfilled_quantity)
         VALUES
         (:request,:type,:material,:equipment,:quantity,0,0)`,
        {
          request: rid,
          type: item.type,
          material: item.material_id,
          equipment: item.equipment_id,
          quantity: item.quantity
        },
        tx
      );
    }

    return {
      id: rid,
      project_id: pid,
      request_status: "Pending",
      item_count: selected.length
    };
  });

  success(res, result, 201);
}

export async function listRequests(req, res) {
  const ids = await scopeIds(req);
  if (!ids.length) return success(res, []);

  const requests = await rows(
    `SELECT r.*,p.project_name
     FROM resource_requests r
     JOIN projects p ON p.id=r.project_id
     WHERE r.project_id IN (:ids)
     ORDER BY r.id DESC LIMIT :limit OFFSET :offset`,
    { ids, ...pagination(req) }
  );

  if (!requests.length) return success(res, []);

  const parts = await rows(
    `SELECT i.*,m.material_name,e.equipment_name
     FROM resource_request_items i
     LEFT JOIN materials m ON m.id=i.material_id
     LEFT JOIN equipment e ON e.id=i.equipment_id
     WHERE i.request_id IN (:ids)`,
    { ids: requests.map(r => r.id) }
  );

  success(res, requests.map(r => ({
    ...r,
    items: parts.filter(
      i => Number(i.request_id) === Number(r.id)
    )
  })));
}

export async function requestDetail(req, res) {
  const r = await one(
    "SELECT * FROM resource_requests WHERE id=:id",
    { id: id(req.params.id) }
  );
  check(r, 404, "Request not found");
  await project(req, r.project_id);

  const items = await rows(
    `SELECT i.*,m.material_name,e.equipment_name
     FROM resource_request_items i
     LEFT JOIN materials m ON m.id=i.material_id
     LEFT JOIN equipment e ON e.id=i.equipment_id
     WHERE i.request_id=:id`,
    { id: r.id }
  );

  success(res, { ...r, items });
}

// ======================================
// REQUEST APPROVAL
// ======================================

export async function decideRequest(req, res) {
  const rid = id(req.params.id);
  const decision = enumeration(
    req.params.decision, ["approve", "reject"], "decision"
  );

  const result = await atomic(async tx => {
    const r = await one(
      `SELECT * FROM resource_requests
       WHERE id=:id FOR UPDATE`,
      { id: rid }, tx
    );

    check(r, 404, "Request not found");
    await project(req, r.project_id, "manage", tx);
    check(
      r.request_status === "Pending",
      409, "Request already decided"
    );

    const its = await rows(
      `SELECT id FROM resource_request_items
       WHERE request_id=:id FOR UPDATE`,
      { id: rid }, tx
    );
    check(its.length, 409, "Request contains no items");

    if (decision === "approve") {
      await run(
        `UPDATE resource_request_items
         SET approved_quantity=requested_quantity
         WHERE request_id=:id`,
        { id: rid }, tx
      );
    }

    const status = decision === "approve"
      ? "Approved" : "Rejected";

    await run(
      `UPDATE resource_requests
       SET request_status=:status,
           approved_by=:by,approved_at=NOW()
       WHERE id=:id`,
      {
        id: rid,
        status,
        by: req.projectResourceUser.id
      },
      tx
    );

    return { id: rid, request_status: status };
  });

  success(res, result);
}

// ======================================
// REQUEST FULFILLMENT
// ======================================

export async function fulfillItem(req, res) {
  const iid = id(req.params.itemId);

  const result = await atomic(async tx => {
    const loc = await one(
      `SELECT request_id FROM resource_request_items
       WHERE id=:id`,
      { id: iid }, tx
    );
    check(loc, 404, "Request item not found");

    const r = await one(
      `SELECT * FROM resource_requests
       WHERE id=:id FOR UPDATE`,
      { id: loc.request_id }, tx
    );

    check(
      r &&
      ["Approved", "Partially Fulfilled"]
        .includes(r.request_status),
      409, "Request not approved"
    );

    const item = await one(
      `SELECT * FROM resource_request_items
       WHERE id=:id FOR UPDATE`,
      { id: iid }, tx
    );
    check(
      item && Number(item.request_id) === Number(r.id),
      409, "Invalid request item"
    );

    const remaining =
      Number(item.approved_quantity) -
      Number(item.fulfilled_quantity);

    check(remaining > 0, 409, "Item already fulfilled");

    let qty;
    let allocation = null;

    if (item.resource_type === "Material") {
      qty = number(
        req.body.quantity ?? remaining,
        "quantity", false
      );
      check(qty <= remaining, 400, "Quantity exceeds remaining");

      const m = await one(
        `SELECT * FROM materials
         WHERE id=:id FOR UPDATE`,
        { id: item.material_id }, tx
      );

      check(
        m && m.material_status === "Active",
        409, "Material unavailable"
      );
      check(
        Number(m.current_stock) + 0.000001 >= qty,
        409, "Insufficient stock"
      );

      await run(
        `UPDATE materials
         SET current_stock=current_stock-:qty
         WHERE id=:id`,
        { id: m.id, qty }, tx
      );

      await run(
        `INSERT INTO material_stock_movements
         (material_id,project_id,recorded_by,
          movement_type,quantity,reference_number)
         VALUES
         (:material,:project,:by,'Stock Out',:qty,:reference)`,
        {
          material: m.id,
          project: r.project_id,
          by: req.projectResourceUser.id,
          qty,
          reference: r.request_code
        },
        tx
      );
    } else {
      check(
        remaining === 1,
        409, "Equipment request must have one remaining unit"
      );
      qty = 1;

      allocation = await createAllocation(
        req, item.equipment_id,
        r.project_id, req.body, tx
      );
    }

    await run(
      `UPDATE resource_request_items
       SET fulfilled_quantity=fulfilled_quantity+:qty
       WHERE id=:id`,
      { id: iid, qty }, tx
    );

    const parts = await rows(
      `SELECT approved_quantity,fulfilled_quantity
       FROM resource_request_items
       WHERE request_id=:id`,
      { id: r.id }, tx
    );

    const complete = parts.every(
      x => Number(x.fulfilled_quantity) >=
           Number(x.approved_quantity)
    );

    const status = complete
      ? "Fulfilled" : "Partially Fulfilled";

    await run(
      `UPDATE resource_requests
       SET request_status=:status WHERE id=:id`,
      { id: r.id, status }, tx
    );

    return {
      item_id: iid,
      quantity: qty,
      request_status: status,
      allocation
    };
  });

  success(res, result);
}

// ======================================
// SUPPLIERS & MATERIAL RECEIPTS
// ======================================

export async function listSuppliers(req, res) {
  success(res, await rows(
    `SELECT id,supplier_name,supplier_code
     FROM suppliers
     WHERE supplier_status='Active'
     ORDER BY supplier_name
     LIMIT :limit OFFSET :offset`,
    pagination(req)
  ));
}

export async function listReceipts(req, res) {
  const pg = pagination(req);
  const ids = await scopeIds(req);

  if (has(req, RM)) {
    return success(res, await rows(
      `SELECT * FROM material_receipts
       ORDER BY id DESC LIMIT :limit OFFSET :offset`,
      pg
    ));
  }

  if (!ids.length) return success(res, []);

  success(res, await rows(
    `SELECT * FROM material_receipts
     WHERE project_id IN (:ids)
     ORDER BY id DESC LIMIT :limit OFFSET :offset`,
    { ids, ...pg }
  ));
}

export async function receive(req, res) {
  const b = req.body;
  const supplier = id(b.supplier_id);
  const pid = b.project_id ? id(b.project_id) : null;

  if (pid) await project(req, pid);

  check(
    await one(
      `SELECT id FROM suppliers
       WHERE id=:id AND supplier_status='Active'`,
      { id: supplier }
    ),
    400, "Supplier not active"
  );

  check(
    Array.isArray(b.items) &&
    b.items.length > 0 &&
    b.items.length <= 25,
    400, "Provide 1–25 receipt items"
  );

  const parts = b.items.map(item => ({
    material: id(item.material_id),
    quantity: number(
      item.received_quantity, "received_quantity", false
    ),
    cost: number(item.unit_cost ?? 0, "unit_cost"),
    condition: enumeration(
      item.item_condition,
      ["Good", "Damaged", "Rejected"],
      "item_condition", "Good"
    )
  }));

  check(
    new Set(parts.map(x => x.material)).size === parts.length,
    400, "Duplicate material in receipt"
  );

  const status = parts.every(x => x.condition === "Good")
    ? "Received"
    : parts.some(x => x.condition === "Good")
      ? "Partially Received"
      : "Rejected";

  const saved = await atomic(async tx => {
    const rid = await insert(
      `INSERT INTO material_receipts
       (receipt_code,supplier_id,project_id,received_by,
        delivery_reference,receipt_date,receipt_status,remarks)
       VALUES
       (:code,:supplier,:project,:user,
        :reference,:date,:status,:remarks)`,
      {
        code: text(
          b.receipt_code ?? code("RCPT"), "receipt_code", 50
        ),
        supplier,
        project: pid,
        user: req.projectResourceUser.id,
        reference: text(
          b.delivery_reference, "delivery_reference", 100, true
        ),
        date: day(b.receipt_date ?? today(), "receipt_date"),
        status,
        remarks: text(b.remarks, "remarks", 10000, true)
      },
      tx
    );

    for (const item of parts) {
      const m = await one(
        `SELECT * FROM materials WHERE id=:id FOR UPDATE`,
        { id: item.material }, tx
      );
      check(
        m && m.material_status === "Active",
        409, "Material inactive or missing"
      );

      await run(
        `INSERT INTO material_receipt_items
         (receipt_id,material_id,ordered_quantity,
          received_quantity,unit_cost,item_condition)
         VALUES
         (:receipt,:material,:qty,:qty,:cost,:condition)`,
        {
          receipt: rid,
          material: item.material,
          qty: item.quantity,
          cost: item.cost,
          condition: item.condition
        },
        tx
      );

      // Only accepted material increases inventory.
      if (item.condition === "Good") {
        await run(
          `UPDATE materials
           SET current_stock=current_stock+:qty
           WHERE id=:id`,
          { id: item.material, qty: item.quantity },
          tx
        );

        await run(
          `INSERT INTO material_stock_movements
           (material_id,project_id,recorded_by,
            movement_type,quantity,reference_number)
           VALUES
           (:material,:project,:user,'Stock In',:qty,:reference)`,
          {
            material: item.material,
            project: pid,
            user: req.projectResourceUser.id,
            qty: item.quantity,
            reference: `RCPT-${rid}`
          },
          tx
        );
      }
    }

    return {
      id: rid,
      receipt_status: status,
      item_count: parts.length
    };
  });

  success(res, saved, 201);
}
