import express from "express";
import { allowPermissions } from "../../middleware/authMiddleware.js";

import {
  listPayRates, newPayRate, createPayRate,
  editPayRate, updatePayRate, deletePayRate
} from "../../controllers/payroll-finance/payRatesController.js";

import {
  listPayrollPeriods, newPayrollPeriod, createPayrollPeriod,
  editPayrollPeriod, updatePayrollPeriod, deletePayrollPeriod,
  changePayrollPeriodStatus
} from "../../controllers/payroll-finance/payrollPeriodsController.js";

import {
  generatePayroll, listPayrollRecords, getPayrollRecord,
  updatePayrollRecord, createPayrollItem, updatePayrollItem,
  deletePayrollItem
} from "../../controllers/payroll-finance/payrollController.js";

const router = express.Router();
const manage = allowPermissions("payroll.manage");

// Pay rates
router.get("/pay-rates", manage, listPayRates);
router.get("/pay-rates/new", manage, newPayRate);
router.post("/pay-rates", manage, createPayRate);
router.get("/pay-rates/:id/edit", manage, editPayRate);
router.post("/pay-rates/:id/edit", manage, updatePayRate);
router.post("/pay-rates/:id/delete", manage, deletePayRate);

// Payroll periods
router.get("/periods", manage, listPayrollPeriods);
router.get("/periods/new", manage, newPayrollPeriod);
router.post("/periods", manage, createPayrollPeriod);
router.get("/periods/:id/edit", manage, editPayrollPeriod);
router.post("/periods/:id/edit", manage, updatePayrollPeriod);
router.post("/periods/:id/delete", manage, deletePayrollPeriod);
router.post("/periods/:id/status", manage, changePayrollPeriodStatus);
router.post("/periods/:id/generate", manage, generatePayroll);

// Payroll records and items
router.get("/payroll", manage, listPayrollRecords);
router.get("/payroll/:id", manage, getPayrollRecord);
router.post("/payroll/:id", manage, updatePayrollRecord);
router.post("/payroll/:id/items", manage, createPayrollItem);
router.post("/payroll/:id/items/:itemId/edit", manage, updatePayrollItem);
router.post("/payroll/:id/items/:itemId/delete", manage, deletePayrollItem);

export default router;
