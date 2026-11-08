import {
  one,
  rows,
  run,
  atomic
} from "../../models/project-resource/database.js";

import {
  check,
  id,
  text,
  number,
  enumeration,
  day,
  today,
  success
} from "./helpers.js";

import {
  project,
  activeProject,
  has,
  PM,
  SS,
  RM
} from "./auth.js";

import {
  insertWithAutoCode
} from "./autoCodes.js";

const categories = [
  "Materials", "Labor", "Equipment",
  "Transportation", "Utilities", "Other"
];

const conditions = [
  "Excellent", "Good", "Fair", "Poor"
];

const priorities = [
  "Low", "Medium", "High", "Urgent"
];

const optional = (value, field, max = 255) =>
  text(value, field, max, true);

function requireRole(req, role) {
  check(
    has(req, role),
    403,
    "Insufficient role permissions"
  );
}

// ======================================
// PROJECT MANAGER - CREATE PROJECT
// ======================================

export async function createProject(req, res) {
  requireRole(req, PM);

  const b = req.body;

  const start = day(b.start_date, "start_date");
  const end = day(
    b.expected_end_date,
    "expected_end_date"
  );

  check(
    start <= end,
    400,
    "End date cannot be before start date"
  );

  const name = text(
    b.project_name,
    "project_name",
    150
  );

  check(
    name.length >= 3,
    400,
    "Project name must have at least 3 characters"
  );

  const newId = await insertWithAutoCode(
    "project",
    `INSERT INTO projects (
       project_code,
       project_name,
       description,
       location,
       client_name,
       start_date,
       expected_end_date,
       project_status,
       project_manager_id
     ) VALUES (
       :code,
       :name,
       :description,
       :location,
       :client,
       :start,
       :end,
       'Planning',
       :manager
     )`,
    {
      name,
      description: optional(
        b.description,
        "description",
        10000
      ),
      location: optional(b.location, "location"),
      client: optional(
        b.client_name,
        "client_name",
        150
      ),
      start,
      end,
      manager: req.projectResourceUser.id
    }
  );

  return success(
    res,
    await one(
      "SELECT * FROM projects WHERE id = :id",
      { id: newId }
    ),
    201
  );
}

// ======================================
// PROJECT MANAGER - CREATE EXPENSE
// ======================================

export async function createExpense(req, res) {
  requireRole(req, PM);

  const b = req.body;
  const p = await project(
    req,
    b.project_id,
    "manage"
  );

  activeProject(p);

  const newId = await insertWithAutoCode(
    "expense",
    `INSERT INTO project_expenses (
       project_id,
       recorded_by,
       expense_code,
       expense_category,
       expense_description,
       expense_amount,
       expense_date,
       payment_status,
       receipt_reference
     ) VALUES (
       :pid,
       :uid,
       :code,
       :category,
       :description,
       :amount,
       :date,
       :status,
       :reference
     )`,
    {
      pid: p.id,
      uid: req.projectResourceUser.id,
      category: enumeration(
        b.expense_category,
        categories,
        "expense_category",
        "Other"
      ),
      description: text(
        b.expense_description,
        "expense_description",
        10000
      ),
      amount: number(
        b.expense_amount,
        "expense_amount",
        false
      ),
      date: day(
        b.expense_date,
        "expense_date"
      ),
      status: enumeration(
        b.payment_status,
        ["Unpaid", "Partially Paid", "Paid"],
        "payment_status",
        "Unpaid"
      ),
      reference: optional(
        b.receipt_reference,
        "receipt_reference",
        100
      )
    }
  );

  return success(
    res,
    await one(
      "SELECT * FROM project_expenses WHERE id = :id",
      { id: newId }
    ),
    201
  );
}

// ======================================
// RESOURCE MANAGER - CREATE MATERIAL
// ======================================

export async function createMaterial(req, res) {
  requireRole(req, RM);

  const b = req.body;

  const name = text(
    b.material_name,
    "material_name",
    150
  );

  check(
    name.length >= 3,
    400,
    "Material name must have at least 3 characters"
  );

  const newId = await insertWithAutoCode(
    "material",
    `INSERT INTO materials (
       material_code,
       material_name,
       description,
       category,
       unit_of_measure,
       current_stock,
       minimum_stock,
       unit_cost,
       material_status
     ) VALUES (
       :code,
       :name,
       :description,
       :category,
       :unit,
       0,
       :minimum,
       :cost,
       'Active'
     )`,
    {
      name,
      description: optional(
        b.description,
        "description",
        10000
      ),
      category: optional(
        b.category,
        "category",
        100
      ),
      unit: text(
        b.unit_of_measure,
        "unit_of_measure",
        50
      ),
      minimum: number(
        b.minimum_stock,
        "minimum_stock"
      ),
      cost: number(
        b.unit_cost,
        "unit_cost"
      )
    }
  );

  return success(
    res,
    await one(
      "SELECT * FROM materials WHERE id = :id",
      { id: newId }
    ),
    201
  );
}

// ======================================
// RESOURCE MANAGER - CREATE EQUIPMENT
// ======================================

export async function createEquipment(req, res) {
  requireRole(req, RM);

  const b = req.body;

  const name = text(
    b.equipment_name,
    "equipment_name",
    150
  );

  check(
    name.length >= 3,
    400,
    "Equipment name must have at least 3 characters"
  );

  const newId = await insertWithAutoCode(
    "equipment",
    `INSERT INTO equipment (
       equipment_code,
       equipment_name,
       equipment_type,
       description,
       brand,
       model,
       serial_number,
       condition_status,
       equipment_status
     ) VALUES (
       :code,
       :name,
       :type,
       :description,
       :brand,
       :model,
       :serial,
       :condition,
       'Available'
     )`,
    {
      name,
      type: optional(
        b.equipment_type,
        "equipment_type",
        100
      ),
      description: optional(
        b.description,
        "description",
        10000
      ),
      brand: optional(
        b.brand,
        "brand",
        100
      ),
      model: optional(
        b.model,
        "model",
        100
      ),
      serial: optional(
        b.serial_number,
        "serial_number",
        100
      ),
      condition: enumeration(
        b.condition_status,
        conditions,
        "condition_status",
        "Good"
      )
    }
  );

  return success(
    res,
    await one(
      "SELECT * FROM equipment WHERE id = :id",
      { id: newId }
    ),
    201
  );
}

// ======================================
// SITE SUPERVISOR - RESOURCE REQUEST
// ======================================

export async function submitRequest(req, res) {
  requireRole(req, SS);

  const b = req.body;

  const p = await project(
    req,
    b.project_id,
    "supervise"
  );

  activeProject(p);

  check(
    Array.isArray(b.items) &&
    b.items.length > 0 &&
    b.items.length <= 30,
    400,
    "Please provide 1 to 30 resource items"
  );

  const items = [];

  for (const raw of b.items) {
    check(
      raw &&
      typeof raw === "object" &&
      !Array.isArray(raw),
      400,
      "Invalid request item"
    );

    const type = enumeration(
      raw.resource_type,
      ["Material", "Equipment"],
      "resource_type"
    );

    const quantity = number(
      raw.requested_quantity,
      "requested_quantity",
      false
    );

    check(
      quantity > 0,
      400,
      "Quantity must be greater than zero"
    );

    const item = {
      type,
      quantity,
      material: null,
      equipment: null
    };

    if (type === "Material") {
      item.material = id(raw.material_id);

      const material = await one(
        `SELECT id
         FROM materials
         WHERE id = :id
           AND material_status = 'Active'`,
        { id: item.material }
      );

      check(
        material,
        400,
        "Material not found or inactive"
      );
    } else {
      check(
        quantity === 1,
        400,
        "Equipment quantity must be exactly 1"
      );

      item.equipment = id(raw.equipment_id);

      const equipment = await one(
        `SELECT id
         FROM equipment
         WHERE id = :id
           AND equipment_status != 'Retired'`,
        { id: item.equipment }
      );

      check(
        equipment,
        400,
        "Equipment not found or retired"
      );
    }

    items.push(item);
  }

  const requestId = await atomic(async tx => {
    const newId = await insertWithAutoCode(
      "request",
      `INSERT INTO resource_requests (
         request_code,
         project_id,
         requested_by,
         request_date,
         needed_date,
         request_status,
         priority,
         purpose,
         remarks
       ) VALUES (
         :code,
         :project,
         :user,
         :date,
         :needed,
         'Pending',
         :priority,
         :purpose,
         :remarks
       )`,
      {
        project: p.id,
        user: req.projectResourceUser.id,
        date: today(),
        needed: day(
          b.needed_date,
          "needed_date",
          true
        ),
        priority: enumeration(
          b.priority,
          priorities,
          "priority",
          "Medium"
        ),
        purpose: optional(
          b.purpose,
          "purpose",
          10000
        ),
        remarks: optional(
          b.remarks,
          "remarks",
          10000
        )
      },
      tx
    );

    for (const item of items) {
      await run(
        `INSERT INTO resource_request_items (
           request_id,
           resource_type,
           material_id,
           equipment_id,
           requested_quantity
         ) VALUES (
           :request,
           :type,
           :material,
           :equipment,
           :quantity
         )`,
        {
          request: newId,
          type: item.type,
          material: item.material,
          equipment: item.equipment,
          quantity: item.quantity
        },
        tx
      );
    }

    return newId;
  });

  const request = await one(
    "SELECT * FROM resource_requests WHERE id = :id",
    { id: requestId }
  );

  const requestItems = await rows(
    `SELECT
       i.*,
       m.material_name,
       e.equipment_name
     FROM resource_request_items i
     LEFT JOIN materials m
       ON m.id = i.material_id
     LEFT JOIN equipment e
       ON e.id = i.equipment_id
     WHERE i.request_id = :id
     ORDER BY i.id`,
    { id: requestId }
  );

  return success(
    res,
    {
      ...request,
      items: requestItems
    },
    201
  );
}

// ======================================
// RESOURCE MANAGER - RECEIVE MATERIALS
// ======================================

export async function receive(req, res) {
  requireRole(req, RM);

  const b = req.body;
  const supplierId = id(b.supplier_id);

  const supplier = await one(
    `SELECT id
     FROM suppliers
     WHERE id = :id
       AND supplier_status = 'Active'`,
    { id: supplierId }
  );

  check(
    supplier,
    400,
    "Choose an active supplier"
  );

  const p = b.project_id
    ? await project(req, b.project_id)
    : null;

  check(
    Array.isArray(b.items) &&
    b.items.length > 0 &&
    b.items.length <= 30,
    400,
    "Receipt must have 1 to 30 material items"
  );

  const items = [];

  for (const raw of b.items) {
    check(
      raw &&
      typeof raw === "object" &&
      !Array.isArray(raw),
      400,
      "Invalid receipt item"
    );

    const materialId = id(raw.material_id);

    const material = await one(
      `SELECT id
       FROM materials
       WHERE id = :id
         AND material_status = 'Active'`,
      { id: materialId }
    );

    check(
      material,
      400,
      "Unknown or inactive material"
    );

    const quantity = number(
      raw.received_quantity,
      "received_quantity",
      false
    );

    check(
      quantity > 0,
      400,
      "Received quantity must be greater than zero"
    );

    items.push({
      materialId,
      quantity,
      cost: number(
        raw.unit_cost,
        "unit_cost"
      ),
      condition: enumeration(
        raw.item_condition,
        ["Good", "Damaged", "Rejected"],
        "item_condition",
        "Good"
      )
    });
  }

  const receiptId = await atomic(async tx => {
    const newId = await insertWithAutoCode(
      "receipt",
      `INSERT INTO material_receipts (
         receipt_code,
         supplier_id,
         project_id,
         received_by,
         delivery_reference,
         receipt_date,
         receipt_status,
         remarks
       ) VALUES (
         :code,
         :supplier,
         :project,
         :user,
         :reference,
         :date,
         'Pending',
         :remarks
       )`,
      {
        supplier: supplierId,
        project: p?.id ?? null,
        user: req.projectResourceUser.id,
        reference: optional(
          b.delivery_reference,
          "delivery_reference",
          100
        ),
        date: today(),
        remarks: optional(
          b.remarks,
          "remarks",
          10000
        )
      },
      tx
    );

    let goodCount = 0;

    for (const item of items) {
      await run(
        `INSERT INTO material_receipt_items (
           receipt_id,
           material_id,
           ordered_quantity,
           received_quantity,
           unit_cost,
           item_condition
         ) VALUES (
           :receipt,
           :material,
           :quantity,
           :quantity,
           :cost,
           :condition
         )`,
        {
          receipt: newId,
          material: item.materialId,
          quantity: item.quantity,
          cost: item.cost,
          condition: item.condition
        },
        tx
      );

      if (item.condition === "Good") {
        goodCount++;

        await run(
          `UPDATE materials
           SET current_stock = current_stock + :qty
           WHERE id = :id`,
          {
            id: item.materialId,
            qty: item.quantity
          },
          tx
        );

        await run(
          `INSERT INTO material_stock_movements (
             material_id,
             project_id,
             recorded_by,
             movement_type,
             quantity,
             reference_number,
             remarks
           ) VALUES (
             :material,
             :project,
             :user,
             'Stock In',
             :qty,
             :reference,
             :remarks
           )`,
          {
            material: item.materialId,
            project: p?.id ?? null,
            user: req.projectResourceUser.id,
            qty: item.quantity,
            reference: `RCPT-${newId}`,
            remarks: "Received from supplier"
          },
          tx
        );
      }
    }

    const status =
      goodCount === items.length
        ? "Received"
        : goodCount > 0
        ? "Partially Received"
        : "Rejected";

    await run(
      `UPDATE material_receipts
       SET receipt_status = :status
       WHERE id = :id`,
      {
        id: newId,
        status
      },
      tx
    );

    return newId;
  });

  return success(
    res,
    await one(
      "SELECT * FROM material_receipts WHERE id = :id",
      { id: receiptId }
    ),
    201
  );
}