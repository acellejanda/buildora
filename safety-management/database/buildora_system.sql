-- BUILDORA: FINAL CLEAN DATABASE FOR FIVE STANDALONE MODULES
-- Filename: buildora_system.sql
-- Designed for a fresh import; it does NOT contain training records.
-- Non-destructive by design: will not DROP old buildora_system.
-- IMPORTANT: Backup and delete old buildora_system in phpMyAdmin first if you want a fresh replacement.
--
-- NOTE: This full snapshot contains the original 46 tables and original schema/FKs.
-- Adds three team roles and compatible module permissions.
-- Existing seven role names and their grants are retained for compatibility.
-- phpMyAdmin SQL Dump
-- version 5.2.3
-- https://www.phpmyadmin.net/
--
-- Host: localhost:3306
-- Generation Time: Oct 27, 2026 at 03:43 PM
-- Server version: 8.4.3
-- PHP Version: 8.3.30

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `buildora_system`
--

-- BUILDORA CLEAN, READY-TO-IMPORT 5-MODULE DATABASE (MySQL 8.0+).
-- Target database: buildora_system (exact name for XianFire .env).
-- NO training users, sample projects, workers, attendance, safety, payroll or transactions.
-- Seeds ONLY system reference data: 10 roles, 34 permissions, role grants, 10 generic skills.
-- SAFETY: THIS FILE WILL NOT DROP OR OVERWRITE EXISTING TABLES OR DATABASES.
-- If buildora_system ALREADY contains tables, BACK UP the old database and
-- deliberately remove it in phpMyAdmin before importing this clean snapshot.
-- Import via phpMyAdmin server-level Import (or SQL tab) on MySQL 8.x.

CREATE DATABASE IF NOT EXISTS `buildora_system`
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE `buildora_system`;

-- --------------------------------------------------------

--
-- Table structure for table `attendance`
--

CREATE TABLE `attendance` (
  `id` int NOT NULL,
  `worker_id` int NOT NULL,
  `schedule_id` int DEFAULT NULL,
  `attendance_date` date NOT NULL,
  `time_in` datetime DEFAULT NULL,
  `time_out` datetime DEFAULT NULL,
  `total_work_hours` decimal(5,2) NOT NULL DEFAULT '0.00',
  `attendance_status` enum('Present','Absent','Late','Half Day','On Leave') NOT NULL DEFAULT 'Absent',
  `verification_status` enum('Pending','Verified','Rejected') NOT NULL DEFAULT 'Pending',
  `verified_by` int DEFAULT NULL,
  `verified_at` datetime DEFAULT NULL,
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `audit_logs`
--

CREATE TABLE `audit_logs` (
  `id` int NOT NULL,
  `user_id` int DEFAULT NULL,
  `action` varchar(100) NOT NULL,
  `module_name` varchar(100) NOT NULL,
  `record_id` int DEFAULT NULL,
  `description` text,
  `ip_address` varchar(45) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `corrective_actions`
--

CREATE TABLE `corrective_actions` (
  `id` int NOT NULL,
  `hazard_id` int DEFAULT NULL,
  `incident_id` int DEFAULT NULL,
  `inspection_id` int DEFAULT NULL,
  `assigned_to` int NOT NULL,
  `created_by` int NOT NULL,
  `action_title` varchar(150) NOT NULL,
  `action_description` text NOT NULL,
  `priority_level` enum('Low','Medium','High','Critical') NOT NULL DEFAULT 'Medium',
  `due_date` date DEFAULT NULL,
  `action_status` enum('Pending','In Progress','Completed','Cancelled') NOT NULL DEFAULT 'Pending',
  `completion_date` date DEFAULT NULL,
  `resolution_notes` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `equipment`
--

CREATE TABLE `equipment` (
  `id` int NOT NULL,
  `equipment_code` varchar(50) NOT NULL,
  `equipment_name` varchar(150) NOT NULL,
  `equipment_type` varchar(100) DEFAULT NULL,
  `description` text,
  `brand` varchar(100) DEFAULT NULL,
  `model` varchar(100) DEFAULT NULL,
  `serial_number` varchar(100) DEFAULT NULL,
  `purchase_date` date DEFAULT NULL,
  `purchase_cost` decimal(12,2) DEFAULT NULL,
  `equipment_status` enum('Available','In Use','Under Maintenance','Damaged','Retired') NOT NULL DEFAULT 'Available',
  `condition_status` enum('Excellent','Good','Fair','Poor') NOT NULL DEFAULT 'Good',
  `last_maintenance_date` date DEFAULT NULL,
  `next_maintenance_date` date DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `equipment_allocations`
--

CREATE TABLE `equipment_allocations` (
  `id` int NOT NULL,
  `equipment_id` int NOT NULL,
  `project_id` int NOT NULL,
  `allocated_by` int NOT NULL,
  `assigned_to` int DEFAULT NULL,
  `allocation_date` date NOT NULL,
  `expected_return_date` date DEFAULT NULL,
  `actual_return_date` date DEFAULT NULL,
  `allocation_status` enum('Allocated','In Use','Returned','Cancelled') NOT NULL DEFAULT 'Allocated',
  `condition_on_release` varchar(100) DEFAULT NULL,
  `condition_on_return` varchar(100) DEFAULT NULL,
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `hazard_reports`
--

CREATE TABLE `hazard_reports` (
  `id` int NOT NULL,
  `project_id` int NOT NULL,
  `reported_by` int NOT NULL,
  `assigned_to` int DEFAULT NULL,
  `hazard_title` varchar(150) NOT NULL,
  `hazard_description` text NOT NULL,
  `location` varchar(255) DEFAULT NULL,
  `severity_level` enum('Low','Medium','High','Critical') NOT NULL DEFAULT 'Medium',
  `hazard_status` enum('Reported','Under Review','In Progress','Resolved','Closed') NOT NULL DEFAULT 'Reported',
  `reported_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `resolved_at` datetime DEFAULT NULL,
  `corrective_action` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `incident_workers`
--

CREATE TABLE `incident_workers` (
  `id` int NOT NULL,
  `incident_id` int NOT NULL,
  `worker_id` int NOT NULL,
  `involvement_type` enum('Injured','Witness','Involved','Other') NOT NULL DEFAULT 'Involved',
  `injury_description` text,
  `injury_severity` enum('None','Minor','Moderate','Severe','Fatal') NOT NULL DEFAULT 'None',
  `medical_attention_required` tinyint(1) NOT NULL DEFAULT '0',
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `materials`
--

CREATE TABLE `materials` (
  `id` int NOT NULL,
  `material_code` varchar(50) NOT NULL,
  `material_name` varchar(150) NOT NULL,
  `description` text,
  `category` varchar(100) DEFAULT NULL,
  `unit_of_measure` varchar(50) NOT NULL,
  `current_stock` decimal(12,2) NOT NULL DEFAULT '0.00',
  `minimum_stock` decimal(12,2) NOT NULL DEFAULT '0.00',
  `unit_cost` decimal(12,2) NOT NULL DEFAULT '0.00',
  `material_status` enum('Active','Inactive') NOT NULL DEFAULT 'Active',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `material_receipts`
--

CREATE TABLE `material_receipts` (
  `id` int NOT NULL,
  `receipt_code` varchar(50) NOT NULL,
  `supplier_id` int NOT NULL,
  `project_id` int DEFAULT NULL,
  `received_by` int NOT NULL,
  `delivery_reference` varchar(100) DEFAULT NULL,
  `receipt_date` date NOT NULL,
  `receipt_status` enum('Pending','Partially Received','Received','Rejected') NOT NULL DEFAULT 'Pending',
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `material_receipt_items`
--

CREATE TABLE `material_receipt_items` (
  `id` int NOT NULL,
  `receipt_id` int NOT NULL,
  `material_id` int NOT NULL,
  `ordered_quantity` decimal(12,2) NOT NULL DEFAULT '0.00',
  `received_quantity` decimal(12,2) NOT NULL DEFAULT '0.00',
  `unit_cost` decimal(12,2) NOT NULL DEFAULT '0.00',
  `total_cost` decimal(14,2) GENERATED ALWAYS AS ((`received_quantity` * `unit_cost`)) STORED,
  `item_condition` enum('Good','Damaged','Rejected') NOT NULL DEFAULT 'Good',
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `material_stock_movements`
--

CREATE TABLE `material_stock_movements` (
  `id` int NOT NULL,
  `material_id` int NOT NULL,
  `project_id` int DEFAULT NULL,
  `recorded_by` int NOT NULL,
  `movement_type` enum('Stock In','Stock Out','Adjustment','Return') NOT NULL,
  `quantity` decimal(12,2) NOT NULL,
  `movement_date` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `reference_number` varchar(100) DEFAULT NULL,
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `payroll_items`
--

CREATE TABLE `payroll_items` (
  `id` int NOT NULL,
  `payroll_record_id` int NOT NULL,
  `item_type` enum('Earning','Deduction') NOT NULL,
  `item_name` varchar(150) NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `description` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `payroll_payments`
--

CREATE TABLE `payroll_payments` (
  `id` int NOT NULL,
  `payroll_record_id` int NOT NULL,
  `payment_reference` varchar(100) DEFAULT NULL,
  `payment_amount` decimal(12,2) NOT NULL,
  `payment_method` enum('Cash','Bank Transfer','E-Wallet','Check') NOT NULL,
  `payment_date` datetime DEFAULT NULL,
  `payment_status` enum('Pending','Completed','Failed','Cancelled') NOT NULL DEFAULT 'Pending',
  `processed_by` int NOT NULL,
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `payroll_periods`
--

CREATE TABLE `payroll_periods` (
  `id` int NOT NULL,
  `period_name` varchar(100) NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `payment_date` date DEFAULT NULL,
  `period_status` enum('Open','Processing','Approved','Closed') NOT NULL DEFAULT 'Open',
  `created_by` int NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `payroll_records`
--

CREATE TABLE `payroll_records` (
  `id` int NOT NULL,
  `payroll_period_id` int NOT NULL,
  `worker_id` int NOT NULL,
  `pay_rate_id` int NOT NULL,
  `total_work_hours` decimal(8,2) NOT NULL DEFAULT '0.00',
  `total_work_days` decimal(8,2) NOT NULL DEFAULT '0.00',
  `basic_pay` decimal(12,2) NOT NULL DEFAULT '0.00',
  `overtime_pay` decimal(12,2) NOT NULL DEFAULT '0.00',
  `allowances` decimal(12,2) NOT NULL DEFAULT '0.00',
  `total_deductions` decimal(12,2) NOT NULL DEFAULT '0.00',
  `gross_pay` decimal(12,2) NOT NULL DEFAULT '0.00',
  `net_pay` decimal(12,2) NOT NULL DEFAULT '0.00',
  `payroll_status` enum('Draft','For Approval','Approved','Paid','Cancelled') NOT NULL DEFAULT 'Draft',
  `approved_by` int DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `permissions`
--

CREATE TABLE `permissions` (
  `id` int NOT NULL,
  `permission_name` varchar(100) NOT NULL,
  `module_name` varchar(100) NOT NULL,
  `description` text
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- --------------------------------------------------------

--
-- Table structure for table `ppe_issuances`
--

CREATE TABLE `ppe_issuances` (
  `id` int NOT NULL,
  `worker_id` int NOT NULL,
  `issued_by` int NOT NULL,
  `ppe_name` varchar(150) NOT NULL,
  `quantity` int NOT NULL DEFAULT '1',
  `issue_date` date NOT NULL,
  `return_date` date DEFAULT NULL,
  `ppe_condition` enum('New','Good','Damaged','Lost') NOT NULL DEFAULT 'New',
  `issuance_status` enum('Issued','Returned','Replaced','Lost') NOT NULL DEFAULT 'Issued',
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `productivity_reviews`
--

CREATE TABLE `productivity_reviews` (
  `id` int NOT NULL,
  `worker_id` int NOT NULL,
  `reviewed_by` int NOT NULL,
  `review_start_date` date NOT NULL,
  `review_end_date` date NOT NULL,
  `productivity_score` decimal(5,2) DEFAULT NULL,
  `performance_rating` enum('Excellent','Good','Average','Needs Improvement') DEFAULT NULL,
  `comments` text,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `productivity_targets`
--

CREATE TABLE `productivity_targets` (
  `id` int NOT NULL,
  `project_id` int NOT NULL,
  `task_id` int DEFAULT NULL,
  `created_by` int NOT NULL,
  `target_name` varchar(150) NOT NULL,
  `description` text,
  `target_quantity` decimal(10,2) NOT NULL,
  `unit_of_measure` varchar(50) NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `target_status` enum('Pending','In Progress','Completed','Cancelled') NOT NULL DEFAULT 'Pending',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `projects`
--

CREATE TABLE `projects` (
  `id` int NOT NULL,
  `project_code` varchar(30) NOT NULL,
  `project_name` varchar(150) NOT NULL,
  `description` text,
  `location` varchar(255) DEFAULT NULL,
  `client_name` varchar(150) DEFAULT NULL,
  `start_date` date NOT NULL,
  `expected_end_date` date NOT NULL,
  `actual_end_date` date DEFAULT NULL,
  `project_status` enum('Planning','Ongoing','On Hold','Completed','Cancelled') NOT NULL DEFAULT 'Planning',
  `project_manager_id` int NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `project_budgets`
--

CREATE TABLE `project_budgets` (
  `id` int NOT NULL,
  `project_id` int NOT NULL,
  `created_by` int NOT NULL,
  `budget_name` varchar(150) NOT NULL,
  `budget_category` enum('Materials','Labor','Equipment','Transportation','Utilities','Other') NOT NULL DEFAULT 'Other',
  `allocated_amount` decimal(14,2) NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date DEFAULT NULL,
  `budget_status` enum('Draft','Approved','Closed') NOT NULL DEFAULT 'Draft',
  `approved_by` int DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `project_expenses`
--

CREATE TABLE `project_expenses` (
  `id` int NOT NULL,
  `project_id` int NOT NULL,
  `recorded_by` int NOT NULL,
  `expense_code` varchar(50) NOT NULL,
  `expense_category` enum('Materials','Labor','Equipment','Transportation','Utilities','Other') NOT NULL DEFAULT 'Other',
  `expense_description` text NOT NULL,
  `expense_amount` decimal(14,2) NOT NULL,
  `expense_date` date NOT NULL,
  `payment_status` enum('Unpaid','Partially Paid','Paid') NOT NULL DEFAULT 'Unpaid',
  `receipt_reference` varchar(100) DEFAULT NULL,
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `project_milestones`
--

CREATE TABLE `project_milestones` (
  `id` int NOT NULL,
  `project_id` int NOT NULL,
  `milestone_name` varchar(150) NOT NULL,
  `description` text,
  `target_date` date NOT NULL,
  `completed_date` date DEFAULT NULL,
  `milestone_status` enum('Pending','In Progress','Completed','Delayed','Cancelled') NOT NULL DEFAULT 'Pending',
  `progress_percentage` decimal(5,2) NOT NULL DEFAULT '0.00',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `project_supervisors`
--

CREATE TABLE `project_supervisors` (
  `id` int NOT NULL,
  `project_id` int NOT NULL,
  `supervisor_id` int NOT NULL,
  `assigned_date` date NOT NULL,
  `end_date` date DEFAULT NULL,
  `assignment_status` enum('Active','Completed','Removed') NOT NULL DEFAULT 'Active',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `project_tasks`
--

CREATE TABLE `project_tasks` (
  `id` int NOT NULL,
  `project_id` int NOT NULL,
  `milestone_id` int DEFAULT NULL,
  `created_by` int NOT NULL,
  `task_name` varchar(150) NOT NULL,
  `task_description` text,
  `start_date` date NOT NULL,
  `due_date` date NOT NULL,
  `priority` enum('Low','Medium','High','Critical') NOT NULL DEFAULT 'Medium',
  `task_status` enum('Pending','In Progress','Completed','On Hold','Cancelled') NOT NULL DEFAULT 'Pending',
  `progress_percentage` decimal(5,2) NOT NULL DEFAULT '0.00',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `resource_requests`
--

CREATE TABLE `resource_requests` (
  `id` int NOT NULL,
  `request_code` varchar(50) NOT NULL,
  `project_id` int NOT NULL,
  `requested_by` int NOT NULL,
  `request_date` date NOT NULL,
  `needed_date` date DEFAULT NULL,
  `request_status` enum('Pending','Approved','Rejected','Partially Fulfilled','Fulfilled','Cancelled') NOT NULL DEFAULT 'Pending',
  `priority` enum('Low','Medium','High','Urgent') NOT NULL DEFAULT 'Medium',
  `approved_by` int DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `purpose` text,
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `resource_request_items`
--

CREATE TABLE `resource_request_items` (
  `id` int NOT NULL,
  `request_id` int NOT NULL,
  `resource_type` enum('Material','Equipment') NOT NULL,
  `material_id` int DEFAULT NULL,
  `equipment_id` int DEFAULT NULL,
  `requested_quantity` decimal(12,2) NOT NULL,
  `approved_quantity` decimal(12,2) NOT NULL DEFAULT '0.00',
  `fulfilled_quantity` decimal(12,2) NOT NULL DEFAULT '0.00',
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `roles`
--

CREATE TABLE `roles` (
  `id` int NOT NULL,
  `role_name` varchar(100) NOT NULL,
  `description` text
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- --------------------------------------------------------

--
-- Table structure for table `role_permissions`
--

CREATE TABLE `role_permissions` (
  `role_id` int NOT NULL,
  `permission_id` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- --------------------------------------------------------

--
-- Table structure for table `safety_incidents`
--

CREATE TABLE `safety_incidents` (
  `id` int NOT NULL,
  `project_id` int NOT NULL,
  `reported_by` int NOT NULL,
  `investigated_by` int DEFAULT NULL,
  `incident_title` varchar(150) NOT NULL,
  `incident_description` text NOT NULL,
  `incident_type` enum('Injury','Near Miss','Equipment Accident','Property Damage','Other') NOT NULL DEFAULT 'Other',
  `severity_level` enum('Low','Medium','High','Critical') NOT NULL DEFAULT 'Medium',
  `incident_date` datetime NOT NULL,
  `incident_location` varchar(255) DEFAULT NULL,
  `incident_status` enum('Reported','Under Investigation','Resolved','Closed') NOT NULL DEFAULT 'Reported',
  `immediate_action` text,
  `investigation_findings` text,
  `preventive_measures` text,
  `resolved_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `safety_inspections`
--

CREATE TABLE `safety_inspections` (
  `id` int NOT NULL,
  `project_id` int NOT NULL,
  `inspected_by` int NOT NULL,
  `inspection_date` date NOT NULL,
  `inspection_type` varchar(100) NOT NULL,
  `findings` text,
  `recommendations` text,
  `inspection_status` enum('Pending','Passed','Failed','Needs Improvement') NOT NULL DEFAULT 'Pending',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `safety_trainings`
--

CREATE TABLE `safety_trainings` (
  `id` int NOT NULL,
  `project_id` int DEFAULT NULL,
  `conducted_by` int NOT NULL,
  `training_title` varchar(150) NOT NULL,
  `training_description` text,
  `training_type` enum('Safety Orientation','Toolbox Meeting','Fire Safety','First Aid','Equipment Safety','Other') NOT NULL DEFAULT 'Other',
  `training_date` date NOT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `training_location` varchar(255) DEFAULT NULL,
  `training_status` enum('Scheduled','Ongoing','Completed','Cancelled') NOT NULL DEFAULT 'Scheduled',
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `skills`
--

CREATE TABLE `skills` (
  `id` int NOT NULL,
  `skill_name` varchar(100) NOT NULL,
  `description` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- --------------------------------------------------------

--
-- Table structure for table `suppliers`
--

CREATE TABLE `suppliers` (
  `id` int NOT NULL,
  `supplier_code` varchar(50) NOT NULL,
  `supplier_name` varchar(150) NOT NULL,
  `contact_person` varchar(150) DEFAULT NULL,
  `contact_number` varchar(30) DEFAULT NULL,
  `email` varchar(150) DEFAULT NULL,
  `address` text,
  `supplier_status` enum('Active','Inactive') NOT NULL DEFAULT 'Active',
  `notes` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `task_assignments`
--

CREATE TABLE `task_assignments` (
  `id` int NOT NULL,
  `task_id` int NOT NULL,
  `worker_id` int NOT NULL,
  `assigned_by` int NOT NULL,
  `assigned_date` date NOT NULL,
  `assignment_status` enum('Assigned','In Progress','Completed','Removed') NOT NULL DEFAULT 'Assigned',
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `task_updates`
--

CREATE TABLE `task_updates` (
  `id` int NOT NULL,
  `task_id` int NOT NULL,
  `updated_by` int NOT NULL,
  `progress_percentage` decimal(5,2) NOT NULL DEFAULT '0.00',
  `update_description` text NOT NULL,
  `update_date` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `training_attendance`
--

CREATE TABLE `training_attendance` (
  `id` int NOT NULL,
  `training_id` int NOT NULL,
  `worker_id` int NOT NULL,
  `attendance_status` enum('Present','Absent','Late','Excused') NOT NULL DEFAULT 'Absent',
  `completion_status` enum('Pending','Completed','Incomplete') NOT NULL DEFAULT 'Pending',
  `time_in` datetime DEFAULT NULL,
  `time_out` datetime DEFAULT NULL,
  `assessment_score` decimal(5,2) DEFAULT NULL,
  `remarks` text,
  `recorded_by` int DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `id` int NOT NULL,
  `name` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `password` varchar(255) NOT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_roles`
--

CREATE TABLE `user_roles` (
  `user_id` int NOT NULL,
  `role_id` int NOT NULL,
  `assigned_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `workers`
--

CREATE TABLE `workers` (
  `id` int NOT NULL,
  `user_id` int DEFAULT NULL,
  `worker_code` varchar(30) NOT NULL,
  `first_name` varchar(100) NOT NULL,
  `middle_name` varchar(100) DEFAULT NULL,
  `last_name` varchar(100) NOT NULL,
  `contact_number` varchar(20) DEFAULT NULL,
  `address` text,
  `date_of_birth` date DEFAULT NULL,
  `employment_type` enum('Regular','Contractual','Daily') NOT NULL DEFAULT 'Daily',
  `hire_date` date NOT NULL,
  `employment_status` enum('Active','Inactive','Terminated') NOT NULL DEFAULT 'Active',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `worker_assignments`
--

CREATE TABLE `worker_assignments` (
  `id` int NOT NULL,
  `worker_id` int NOT NULL,
  `project_id` int NOT NULL,
  `assigned_by` int DEFAULT NULL,
  `assignment_date` date NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date DEFAULT NULL,
  `assignment_status` enum('Assigned','In Progress','Completed','Cancelled') NOT NULL DEFAULT 'Assigned',
  `notes` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `worker_certifications`
--

CREATE TABLE `worker_certifications` (
  `id` int NOT NULL,
  `worker_id` int NOT NULL,
  `certification_name` varchar(150) NOT NULL,
  `certificate_number` varchar(100) DEFAULT NULL,
  `issuing_organization` varchar(150) DEFAULT NULL,
  `issue_date` date NOT NULL,
  `expiration_date` date DEFAULT NULL,
  `certification_status` enum('Active','Expired','Revoked') NOT NULL DEFAULT 'Active',
  `certificate_file` varchar(255) DEFAULT NULL,
  `remarks` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `worker_pay_rates`
--

CREATE TABLE `worker_pay_rates` (
  `id` int NOT NULL,
  `worker_id` int NOT NULL,
  `pay_type` enum('Hourly','Daily','Monthly') NOT NULL DEFAULT 'Daily',
  `pay_rate` decimal(12,2) NOT NULL,
  `effective_date` date NOT NULL,
  `end_date` date DEFAULT NULL,
  `created_by` int NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ;

-- --------------------------------------------------------

--
-- Table structure for table `worker_skills`
--

CREATE TABLE `worker_skills` (
  `id` int NOT NULL,
  `worker_id` int NOT NULL,
  `skill_id` int NOT NULL,
  `proficiency_level` enum('Beginner','Intermediate','Advanced') NOT NULL DEFAULT 'Beginner',
  `years_experience` int NOT NULL DEFAULT '0',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `work_accomplishments`
--

CREATE TABLE `work_accomplishments` (
  `id` int NOT NULL,
  `target_id` int NOT NULL,
  `worker_id` int NOT NULL,
  `accomplishment_date` date NOT NULL,
  `completed_quantity` decimal(10,2) NOT NULL,
  `work_hours` decimal(5,2) NOT NULL,
  `accomplishment_status` enum('Submitted','Verified','Rejected') NOT NULL DEFAULT 'Submitted',
  `verified_by` int DEFAULT NULL,
  `verified_at` datetime DEFAULT NULL,
  `remarks` text,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `work_schedules`
--

CREATE TABLE `work_schedules` (
  `id` int NOT NULL,
  `worker_id` int NOT NULL,
  `work_date` date NOT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `shift_type` enum('Morning','Afternoon','Night') NOT NULL DEFAULT 'Morning',
  `schedule_status` enum('Scheduled','Completed','Cancelled') NOT NULL DEFAULT 'Scheduled',
  `notes` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Indexes for dumped tables
--

--
-- Indexes for table `attendance`
--
ALTER TABLE `attendance`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_worker_attendance` (`worker_id`,`attendance_date`),
  ADD KEY `fk_attendance_schedule` (`schedule_id`),
  ADD KEY `fk_attendance_verifier` (`verified_by`);

--
-- Indexes for table `audit_logs`
--
ALTER TABLE `audit_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_audit_user` (`user_id`),
  ADD KEY `idx_audit_created` (`created_at`);

--
-- Indexes for table `corrective_actions`
--
ALTER TABLE `corrective_actions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_corrective_status` (`action_status`),
  ADD KEY `idx_corrective_due_date` (`due_date`),
  ADD KEY `fk_corrective_hazard` (`hazard_id`),
  ADD KEY `fk_corrective_incident` (`incident_id`),
  ADD KEY `fk_corrective_inspection` (`inspection_id`),
  ADD KEY `fk_corrective_assignee` (`assigned_to`),
  ADD KEY `fk_corrective_creator` (`created_by`);

--
-- Indexes for table `equipment`
--
ALTER TABLE `equipment`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `equipment_code` (`equipment_code`),
  ADD UNIQUE KEY `serial_number` (`serial_number`);

--
-- Indexes for table `equipment_allocations`
--
ALTER TABLE `equipment_allocations`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_equipment_allocation_project` (`project_id`),
  ADD KEY `idx_equipment_allocation_equipment` (`equipment_id`),
  ADD KEY `fk_allocation_user` (`allocated_by`),
  ADD KEY `fk_allocation_worker` (`assigned_to`);

--
-- Indexes for table `hazard_reports`
--
ALTER TABLE `hazard_reports`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_hazard_project` (`project_id`),
  ADD KEY `idx_hazard_status` (`hazard_status`),
  ADD KEY `fk_hazard_reporter` (`reported_by`),
  ADD KEY `fk_hazard_assignee` (`assigned_to`);

--
-- Indexes for table `incident_workers`
--
ALTER TABLE `incident_workers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_incident_worker` (`incident_id`,`worker_id`),
  ADD KEY `fk_incident_workers_worker` (`worker_id`);

--
-- Indexes for table `materials`
--
ALTER TABLE `materials`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `material_code` (`material_code`);

--
-- Indexes for table `material_receipts`
--
ALTER TABLE `material_receipts`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `receipt_code` (`receipt_code`),
  ADD KEY `fk_receipt_supplier` (`supplier_id`),
  ADD KEY `fk_receipt_project` (`project_id`),
  ADD KEY `fk_receipt_receiver` (`received_by`);

--
-- Indexes for table `material_receipt_items`
--
ALTER TABLE `material_receipt_items`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_receipt_material` (`receipt_id`,`material_id`),
  ADD KEY `fk_receipt_item_material` (`material_id`);

--
-- Indexes for table `material_stock_movements`
--
ALTER TABLE `material_stock_movements`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_movement_material` (`material_id`),
  ADD KEY `idx_movement_project` (`project_id`),
  ADD KEY `fk_stock_movement_user` (`recorded_by`);

--
-- Indexes for table `payroll_items`
--
ALTER TABLE `payroll_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_payroll_item_record` (`payroll_record_id`);

--
-- Indexes for table `payroll_payments`
--
ALTER TABLE `payroll_payments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `payment_reference` (`payment_reference`),
  ADD KEY `idx_payment_record` (`payroll_record_id`),
  ADD KEY `fk_payroll_payment_user` (`processed_by`);

--
-- Indexes for table `payroll_periods`
--
ALTER TABLE `payroll_periods`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_payroll_period_creator` (`created_by`);

--
-- Indexes for table `payroll_records`
--
ALTER TABLE `payroll_records`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_period_worker` (`payroll_period_id`,`worker_id`),
  ADD KEY `fk_payroll_record_worker` (`worker_id`),
  ADD KEY `fk_payroll_record_rate` (`pay_rate_id`),
  ADD KEY `fk_payroll_record_approver` (`approved_by`);

--
-- Indexes for table `permissions`
--
ALTER TABLE `permissions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `permission_name` (`permission_name`);

--
-- Indexes for table `ppe_issuances`
--
ALTER TABLE `ppe_issuances`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_ppe_worker` (`worker_id`),
  ADD KEY `fk_ppe_issuer` (`issued_by`);

--
-- Indexes for table `productivity_reviews`
--
ALTER TABLE `productivity_reviews`
  ADD PRIMARY KEY (`id`),
  ADD KEY `worker_id` (`worker_id`),
  ADD KEY `reviewed_by` (`reviewed_by`);

--
-- Indexes for table `productivity_targets`
--
ALTER TABLE `productivity_targets`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_target_project` (`project_id`),
  ADD KEY `created_by` (`created_by`),
  ADD KEY `fk_productivity_target_task` (`task_id`);

--
-- Indexes for table `projects`
--
ALTER TABLE `projects`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `project_code` (`project_code`),
  ADD KEY `idx_project_status` (`project_status`),
  ADD KEY `fk_project_manager` (`project_manager_id`);

--
-- Indexes for table `project_budgets`
--
ALTER TABLE `project_budgets`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_budget_project` (`project_id`),
  ADD KEY `fk_budget_creator` (`created_by`),
  ADD KEY `fk_budget_approver` (`approved_by`);

--
-- Indexes for table `project_expenses`
--
ALTER TABLE `project_expenses`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `expense_code` (`expense_code`),
  ADD KEY `idx_expense_project` (`project_id`),
  ADD KEY `fk_expense_recorder` (`recorded_by`);

--
-- Indexes for table `project_milestones`
--
ALTER TABLE `project_milestones`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_milestone_project` (`project_id`);

--
-- Indexes for table `project_supervisors`
--
ALTER TABLE `project_supervisors`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_project_supervisor` (`project_id`,`supervisor_id`),
  ADD KEY `fk_project_supervisors_user` (`supervisor_id`);

--
-- Indexes for table `project_tasks`
--
ALTER TABLE `project_tasks`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_task_project` (`project_id`),
  ADD KEY `fk_task_milestone` (`milestone_id`),
  ADD KEY `fk_task_creator` (`created_by`);

--
-- Indexes for table `resource_requests`
--
ALTER TABLE `resource_requests`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `request_code` (`request_code`),
  ADD KEY `idx_resource_request_project` (`project_id`),
  ADD KEY `idx_resource_request_status` (`request_status`),
  ADD KEY `fk_resource_request_user` (`requested_by`),
  ADD KEY `fk_resource_request_approver` (`approved_by`);

--
-- Indexes for table `resource_request_items`
--
ALTER TABLE `resource_request_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_request_item_request` (`request_id`),
  ADD KEY `fk_request_item_material` (`material_id`),
  ADD KEY `fk_request_item_equipment` (`equipment_id`);

--
-- Indexes for table `roles`
--
ALTER TABLE `roles`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `role_name` (`role_name`);

--
-- Indexes for table `role_permissions`
--
ALTER TABLE `role_permissions`
  ADD PRIMARY KEY (`role_id`,`permission_id`),
  ADD KEY `fk_role_permissions_permission` (`permission_id`);

--
-- Indexes for table `safety_incidents`
--
ALTER TABLE `safety_incidents`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_incident_project` (`project_id`),
  ADD KEY `idx_incident_date` (`incident_date`),
  ADD KEY `idx_incident_status` (`incident_status`),
  ADD KEY `fk_incident_reporter` (`reported_by`),
  ADD KEY `fk_incident_investigator` (`investigated_by`);

--
-- Indexes for table `safety_inspections`
--
ALTER TABLE `safety_inspections`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_inspection_project` (`project_id`),
  ADD KEY `fk_safety_inspections_user` (`inspected_by`);

--
-- Indexes for table `safety_trainings`
--
ALTER TABLE `safety_trainings`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_training_project` (`project_id`),
  ADD KEY `idx_training_date` (`training_date`),
  ADD KEY `fk_safety_trainings_conductor` (`conducted_by`);

--
-- Indexes for table `skills`
--
ALTER TABLE `skills`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `skill_name` (`skill_name`);

--
-- Indexes for table `suppliers`
--
ALTER TABLE `suppliers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `supplier_code` (`supplier_code`);

--
-- Indexes for table `task_assignments`
--
ALTER TABLE `task_assignments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_task_worker` (`task_id`,`worker_id`),
  ADD KEY `fk_task_assignment_worker` (`worker_id`),
  ADD KEY `fk_task_assignment_user` (`assigned_by`);

--
-- Indexes for table `task_updates`
--
ALTER TABLE `task_updates`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_task_update_task` (`task_id`),
  ADD KEY `fk_task_update_user` (`updated_by`);

--
-- Indexes for table `training_attendance`
--
ALTER TABLE `training_attendance`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_training_worker` (`training_id`,`worker_id`),
  ADD KEY `fk_training_attendance_worker` (`worker_id`),
  ADD KEY `fk_training_attendance_recorder` (`recorded_by`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `email` (`email`);

--
-- Indexes for table `user_roles`
--
ALTER TABLE `user_roles`
  ADD PRIMARY KEY (`user_id`,`role_id`),
  ADD KEY `fk_user_roles_role` (`role_id`);

--
-- Indexes for table `workers`
--
ALTER TABLE `workers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `worker_code` (`worker_code`),
  ADD UNIQUE KEY `user_id` (`user_id`);

--
-- Indexes for table `worker_assignments`
--
ALTER TABLE `worker_assignments`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_assignment_project` (`project_id`),
  ADD KEY `fk_worker_assignments_worker` (`worker_id`),
  ADD KEY `fk_worker_assignments_assigned_by` (`assigned_by`);

--
-- Indexes for table `worker_certifications`
--
ALTER TABLE `worker_certifications`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_certification_expiration` (`expiration_date`),
  ADD KEY `fk_certification_worker` (`worker_id`);

--
-- Indexes for table `worker_pay_rates`
--
ALTER TABLE `worker_pay_rates`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_pay_rate_worker` (`worker_id`),
  ADD KEY `fk_pay_rate_creator` (`created_by`);

--
-- Indexes for table `worker_skills`
--
ALTER TABLE `worker_skills`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_worker_skill` (`worker_id`,`skill_id`),
  ADD KEY `fk_worker_skills_skill` (`skill_id`);

--
-- Indexes for table `work_accomplishments`
--
ALTER TABLE `work_accomplishments`
  ADD PRIMARY KEY (`id`),
  ADD KEY `target_id` (`target_id`),
  ADD KEY `worker_id` (`worker_id`),
  ADD KEY `verified_by` (`verified_by`);

--
-- Indexes for table `work_schedules`
--
ALTER TABLE `work_schedules`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_schedule_worker_date` (`worker_id`,`work_date`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `attendance`
--
ALTER TABLE `attendance`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `audit_logs`
--
ALTER TABLE `audit_logs`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `corrective_actions`
--
ALTER TABLE `corrective_actions`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `equipment`
--
ALTER TABLE `equipment`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `equipment_allocations`
--
ALTER TABLE `equipment_allocations`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `hazard_reports`
--
ALTER TABLE `hazard_reports`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `incident_workers`
--
ALTER TABLE `incident_workers`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `materials`
--
ALTER TABLE `materials`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `material_receipts`
--
ALTER TABLE `material_receipts`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `material_receipt_items`
--
ALTER TABLE `material_receipt_items`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `material_stock_movements`
--
ALTER TABLE `material_stock_movements`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `payroll_items`
--
ALTER TABLE `payroll_items`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `payroll_payments`
--
ALTER TABLE `payroll_payments`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `payroll_periods`
--
ALTER TABLE `payroll_periods`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `payroll_records`
--
ALTER TABLE `payroll_records`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `permissions`
--
ALTER TABLE `permissions`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `ppe_issuances`
--
ALTER TABLE `ppe_issuances`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `productivity_reviews`
--
ALTER TABLE `productivity_reviews`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `productivity_targets`
--
ALTER TABLE `productivity_targets`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `projects`
--
ALTER TABLE `projects`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `project_budgets`
--
ALTER TABLE `project_budgets`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `project_expenses`
--
ALTER TABLE `project_expenses`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `project_milestones`
--
ALTER TABLE `project_milestones`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `project_supervisors`
--
ALTER TABLE `project_supervisors`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `project_tasks`
--
ALTER TABLE `project_tasks`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `resource_requests`
--
ALTER TABLE `resource_requests`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `resource_request_items`
--
ALTER TABLE `resource_request_items`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `roles`
--
ALTER TABLE `roles`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `safety_incidents`
--
ALTER TABLE `safety_incidents`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `safety_inspections`
--
ALTER TABLE `safety_inspections`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `safety_trainings`
--
ALTER TABLE `safety_trainings`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `skills`
--
ALTER TABLE `skills`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `suppliers`
--
ALTER TABLE `suppliers`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `task_assignments`
--
ALTER TABLE `task_assignments`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `task_updates`
--
ALTER TABLE `task_updates`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `training_attendance`
--
ALTER TABLE `training_attendance`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `workers`
--
ALTER TABLE `workers`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `worker_assignments`
--
ALTER TABLE `worker_assignments`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `worker_certifications`
--
ALTER TABLE `worker_certifications`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `worker_pay_rates`
--
ALTER TABLE `worker_pay_rates`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `worker_skills`
--
ALTER TABLE `worker_skills`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `work_accomplishments`
--
ALTER TABLE `work_accomplishments`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `work_schedules`
--
ALTER TABLE `work_schedules`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `attendance`
--
ALTER TABLE `attendance`
  ADD CONSTRAINT `fk_attendance_schedule` FOREIGN KEY (`schedule_id`) REFERENCES `work_schedules` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_attendance_verifier` FOREIGN KEY (`verified_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_attendance_worker` FOREIGN KEY (`worker_id`) REFERENCES `workers` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `audit_logs`
--
ALTER TABLE `audit_logs`
  ADD CONSTRAINT `fk_audit_logs_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `corrective_actions`
--
ALTER TABLE `corrective_actions`
  ADD CONSTRAINT `fk_corrective_assignee` FOREIGN KEY (`assigned_to`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_corrective_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_corrective_hazard` FOREIGN KEY (`hazard_id`) REFERENCES `hazard_reports` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_corrective_incident` FOREIGN KEY (`incident_id`) REFERENCES `safety_incidents` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_corrective_inspection` FOREIGN KEY (`inspection_id`) REFERENCES `safety_inspections` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `equipment_allocations`
--
ALTER TABLE `equipment_allocations`
  ADD CONSTRAINT `fk_allocation_equipment` FOREIGN KEY (`equipment_id`) REFERENCES `equipment` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_allocation_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_allocation_user` FOREIGN KEY (`allocated_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_allocation_worker` FOREIGN KEY (`assigned_to`) REFERENCES `workers` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `hazard_reports`
--
ALTER TABLE `hazard_reports`
  ADD CONSTRAINT `fk_hazard_assignee` FOREIGN KEY (`assigned_to`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_hazard_reporter` FOREIGN KEY (`reported_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_hazard_reports_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `incident_workers`
--
ALTER TABLE `incident_workers`
  ADD CONSTRAINT `fk_incident_workers_incident` FOREIGN KEY (`incident_id`) REFERENCES `safety_incidents` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_incident_workers_worker` FOREIGN KEY (`worker_id`) REFERENCES `workers` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `material_receipts`
--
ALTER TABLE `material_receipts`
  ADD CONSTRAINT `fk_receipt_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_receipt_receiver` FOREIGN KEY (`received_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_receipt_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `material_receipt_items`
--
ALTER TABLE `material_receipt_items`
  ADD CONSTRAINT `fk_receipt_item_material` FOREIGN KEY (`material_id`) REFERENCES `materials` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_receipt_item_receipt` FOREIGN KEY (`receipt_id`) REFERENCES `material_receipts` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `material_stock_movements`
--
ALTER TABLE `material_stock_movements`
  ADD CONSTRAINT `fk_stock_movement_material` FOREIGN KEY (`material_id`) REFERENCES `materials` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_stock_movement_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_stock_movement_user` FOREIGN KEY (`recorded_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `payroll_items`
--
ALTER TABLE `payroll_items`
  ADD CONSTRAINT `fk_payroll_item_record` FOREIGN KEY (`payroll_record_id`) REFERENCES `payroll_records` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `payroll_payments`
--
ALTER TABLE `payroll_payments`
  ADD CONSTRAINT `fk_payroll_payment_record` FOREIGN KEY (`payroll_record_id`) REFERENCES `payroll_records` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_payroll_payment_user` FOREIGN KEY (`processed_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `payroll_periods`
--
ALTER TABLE `payroll_periods`
  ADD CONSTRAINT `fk_payroll_period_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `payroll_records`
--
ALTER TABLE `payroll_records`
  ADD CONSTRAINT `fk_payroll_record_approver` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_payroll_record_period` FOREIGN KEY (`payroll_period_id`) REFERENCES `payroll_periods` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_payroll_record_rate` FOREIGN KEY (`pay_rate_id`) REFERENCES `worker_pay_rates` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_payroll_record_worker` FOREIGN KEY (`worker_id`) REFERENCES `workers` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `ppe_issuances`
--
ALTER TABLE `ppe_issuances`
  ADD CONSTRAINT `fk_ppe_issuer` FOREIGN KEY (`issued_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_ppe_worker` FOREIGN KEY (`worker_id`) REFERENCES `workers` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `productivity_reviews`
--
ALTER TABLE `productivity_reviews`
  ADD CONSTRAINT `productivity_reviews_ibfk_1` FOREIGN KEY (`worker_id`) REFERENCES `workers` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `productivity_reviews_ibfk_2` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `productivity_targets`
--
ALTER TABLE `productivity_targets`
  ADD CONSTRAINT `fk_productivity_target_task` FOREIGN KEY (`task_id`) REFERENCES `project_tasks` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_productivity_targets_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `productivity_targets_ibfk_1` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `projects`
--
ALTER TABLE `projects`
  ADD CONSTRAINT `fk_project_manager` FOREIGN KEY (`project_manager_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `project_budgets`
--
ALTER TABLE `project_budgets`
  ADD CONSTRAINT `fk_budget_approver` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_budget_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_budget_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `project_expenses`
--
ALTER TABLE `project_expenses`
  ADD CONSTRAINT `fk_expense_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_expense_recorder` FOREIGN KEY (`recorded_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `project_milestones`
--
ALTER TABLE `project_milestones`
  ADD CONSTRAINT `fk_milestone_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `project_supervisors`
--
ALTER TABLE `project_supervisors`
  ADD CONSTRAINT `fk_project_supervisors_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_project_supervisors_user` FOREIGN KEY (`supervisor_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `project_tasks`
--
ALTER TABLE `project_tasks`
  ADD CONSTRAINT `fk_task_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_task_milestone` FOREIGN KEY (`milestone_id`) REFERENCES `project_milestones` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_task_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `resource_requests`
--
ALTER TABLE `resource_requests`
  ADD CONSTRAINT `fk_resource_request_approver` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_resource_request_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_resource_request_user` FOREIGN KEY (`requested_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `resource_request_items`
--
ALTER TABLE `resource_request_items`
  ADD CONSTRAINT `fk_request_item_equipment` FOREIGN KEY (`equipment_id`) REFERENCES `equipment` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_request_item_material` FOREIGN KEY (`material_id`) REFERENCES `materials` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_request_item_request` FOREIGN KEY (`request_id`) REFERENCES `resource_requests` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `role_permissions`
--
ALTER TABLE `role_permissions`
  ADD CONSTRAINT `fk_role_permissions_permission` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_role_permissions_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `safety_incidents`
--
ALTER TABLE `safety_incidents`
  ADD CONSTRAINT `fk_incident_investigator` FOREIGN KEY (`investigated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_incident_reporter` FOREIGN KEY (`reported_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_safety_incidents_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `safety_inspections`
--
ALTER TABLE `safety_inspections`
  ADD CONSTRAINT `fk_safety_inspections_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_safety_inspections_user` FOREIGN KEY (`inspected_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `safety_trainings`
--
ALTER TABLE `safety_trainings`
  ADD CONSTRAINT `fk_safety_trainings_conductor` FOREIGN KEY (`conducted_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_safety_trainings_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `task_assignments`
--
ALTER TABLE `task_assignments`
  ADD CONSTRAINT `fk_task_assignment_task` FOREIGN KEY (`task_id`) REFERENCES `project_tasks` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_task_assignment_user` FOREIGN KEY (`assigned_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_task_assignment_worker` FOREIGN KEY (`worker_id`) REFERENCES `workers` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `task_updates`
--
ALTER TABLE `task_updates`
  ADD CONSTRAINT `fk_task_update_task` FOREIGN KEY (`task_id`) REFERENCES `project_tasks` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_task_update_user` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `training_attendance`
--
ALTER TABLE `training_attendance`
  ADD CONSTRAINT `fk_training_attendance_recorder` FOREIGN KEY (`recorded_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_training_attendance_training` FOREIGN KEY (`training_id`) REFERENCES `safety_trainings` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_training_attendance_worker` FOREIGN KEY (`worker_id`) REFERENCES `workers` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `user_roles`
--
ALTER TABLE `user_roles`
  ADD CONSTRAINT `fk_user_roles_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_user_roles_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `workers`
--
ALTER TABLE `workers`
  ADD CONSTRAINT `fk_workers_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `worker_assignments`
--
ALTER TABLE `worker_assignments`
  ADD CONSTRAINT `fk_worker_assignments_assigned_by` FOREIGN KEY (`assigned_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_worker_assignments_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_worker_assignments_worker` FOREIGN KEY (`worker_id`) REFERENCES `workers` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `worker_certifications`
--
ALTER TABLE `worker_certifications`
  ADD CONSTRAINT `fk_certification_worker` FOREIGN KEY (`worker_id`) REFERENCES `workers` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `worker_pay_rates`
--
ALTER TABLE `worker_pay_rates`
  ADD CONSTRAINT `fk_pay_rate_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_pay_rate_worker` FOREIGN KEY (`worker_id`) REFERENCES `workers` (`id`) ON DELETE RESTRICT;

--
-- Constraints for table `worker_skills`
--
ALTER TABLE `worker_skills`
  ADD CONSTRAINT `fk_worker_skills_skill` FOREIGN KEY (`skill_id`) REFERENCES `skills` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_worker_skills_worker` FOREIGN KEY (`worker_id`) REFERENCES `workers` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `work_accomplishments`
--
ALTER TABLE `work_accomplishments`
  ADD CONSTRAINT `work_accomplishments_ibfk_1` FOREIGN KEY (`target_id`) REFERENCES `productivity_targets` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `work_accomplishments_ibfk_2` FOREIGN KEY (`worker_id`) REFERENCES `workers` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `work_accomplishments_ibfk_3` FOREIGN KEY (`verified_by`) REFERENCES `users` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `work_schedules`
--
ALTER TABLE `work_schedules`
  ADD CONSTRAINT `fk_work_schedules_worker` FOREIGN KEY (`worker_id`) REFERENCES `workers` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;


-- ===== ESSENTIAL SYSTEM REFERENCE DATA (NOT TRAINING DATA) =====
-- Roles, permissions, role_permissions, skills are application setup data.
-- Zero accounts, workers, projects, tasks, attendance, finance or transactions.
-- Do not repeat this import over an existing populated buildora_system.

USE `buildora_system`;

START TRANSACTION;

-- Reference table: permissions
INSERT INTO `permissions` (`id`, `permission_name`, `module_name`, `description`) VALUES
(1, 'users.manage', 'Shared Core', 'Manage user accounts'),
(2, 'roles.manage', 'Shared Core', 'Manage roles and permissions'),
(3, 'workers.manage', 'Workforce', 'Manage worker profiles'),
(4, 'attendance.record', 'Workforce', 'Record worker attendance'),
(5, 'attendance.verify', 'Workforce', 'Verify worker attendance'),
(6, 'attendance.view_own', 'Workforce', 'View personal attendance'),
(7, 'safety.manage', 'Safety', 'Manage safety records'),
(8, 'safety.report', 'Safety', 'Report hazards and incidents'),
(9, 'safety.view', 'Safety', 'View safety information'),
(10, 'productivity.manage', 'Productivity', 'Manage productivity targets'),
(11, 'productivity.verify', 'Productivity', 'Verify work accomplishments'),
(12, 'productivity.submit', 'Productivity', 'Submit work accomplishments'),
(13, 'projects.manage', 'Project and Resource', 'Manage projects'),
(14, 'tasks.assign', 'Project and Resource', 'Assign project tasks'),
(15, 'tasks.update', 'Project and Resource', 'Update task progress'),
(16, 'resources.request', 'Project and Resource', 'Request resources'),
(17, 'resources.approve', 'Project and Resource', 'Approve resource requests'),
(18, 'inventory.manage', 'Project and Resource', 'Manage materials and equipment'),
(19, 'payroll.manage', 'Payroll and Finance', 'Process payroll'),
(20, 'payroll.view_own', 'Payroll and Finance', 'View personal payslips'),
(21, 'finance.manage', 'Payroll and Finance', 'Manage project finances'),
(22,'attendance.view','Workforce','View attendance records within authorized project or team scope'),
(23,'workers.view','Workforce','View worker directory and worker details within authorized scope'),
(24,'productivity.view','Productivity','View productivity targets, reviews, and accomplishments'),
(25,'productivity.view_own','Productivity','Worker views own productivity submissions and results'),
(26,'projects.view','Project and Resource','View projects and their permitted details'),
(27,'tasks.view_own','Project and Resource','Worker views own assigned project tasks'),
(28,'resources.view','Project and Resource','View material and equipment availability'),
(29,'budgets.manage','Project and Resource','Manage project budgets within authorized scope'),
(30,'finance.view','Payroll and Finance','View authorized project finance and payroll summaries'),
(31,'finance.approve','Payroll and Finance','Approve authorized finance transactions and budgets'),
(32,'payroll.review','Payroll and Finance','Review payroll runs and approvals without processing payroll'),
(33,'audit.view','Shared Core','Review administrative audit trail'),
(34,'workers.view_own','Workforce','Worker views own worker profile and employment details');

-- Reference table: roles
INSERT INTO `roles` (`id`, `role_name`, `description`) VALUES
(1, 'System Administrator', 'Manages users, roles, and permissions'),
(2, 'Project Manager', 'Manages projects, tasks, and approvals'),
(3, 'Resource Manager', 'Manages materials, equipment, and inventory'),
(4, 'Site Supervisor', 'Manages site operations and worker attendance'),
(5, 'Safety Officer', 'Manages safety inspections and compliance'),
(6, 'Payroll / Finance Officer', 'Manages payroll, salaries, and expenses'),
(7, 'Worker', 'Views assigned tasks, attendance, and payslips'),
(8,'HR Manager','Manages worker records, assignments, schedules, and attendance oversight'),
(9,'Productivity Manager','Manages productivity targets, verified work accomplishments, and reports'),
(10,'Finance Manager','Reviews project finances, payroll summaries, and financial approvals');

-- Reference table: role_permissions
INSERT INTO `role_permissions` (`role_id`, `permission_id`) VALUES
(1, 1),
(1, 2),
(1, 3),
(4, 4),
(4, 5),
(7, 6),
(5, 7),
(4, 8),
(5, 8),
(7, 8),
(2, 9),
(4, 9),
(5, 9),
(7, 9),
(2, 10),
(4, 11),
(7, 12),
(2, 13),
(2, 14),
(4, 14),
(4, 15),
(4, 16),
(2, 17),
(3, 18),
(6, 19),
(7, 20),
(6, 21),
(1,33),
(2,24),
(2,26),
(2,28),
(2,29),
(2,30),
(3,26),
(3,28),
(4,22),
(4,23),
(4,24),
(4,26),
(4,28),
(5,23),
(5,26),
(6,22),
(6,23),
(6,26),
(6,30),
(7,25),
(7,27),
(7,34),
(8,3),
(8,22),
(8,23),
(8,26),
(9,10),
(9,11),
(9,22),
(9,23),
(9,24),
(9,26),
(10,22),
(10,26),
(10,30),
(10,31),
(10,32);

-- Reference table: skills
INSERT INTO `skills` (`id`, `skill_name`, `description`, `created_at`, `updated_at`) VALUES
(1, 'Masonry', 'Concrete, blocks, and brickwork', '2026-10-27 23:12:11', '2026-10-27 23:12:11'),
(2, 'Carpentry', 'Woodwork and structural framing', '2026-10-27 23:12:11', '2026-10-27 23:12:11'),
(3, 'Electrical Work', 'Electrical installation and repairs', '2026-10-27 23:12:11', '2026-10-27 23:12:11'),
(4, 'Plumbing', 'Water pipes and plumbing installation', '2026-10-27 23:12:11', '2026-10-27 23:12:11'),
(5, 'Welding', 'Metal joining and fabrication', '2026-10-27 23:12:11', '2026-10-27 23:12:11'),
(6, 'Painting', 'Surface preparation and painting', '2026-10-27 23:12:11', '2026-10-27 23:12:11'),
(7, 'Tile Setting', 'Floor and wall tile installation', '2026-10-27 23:12:11', '2026-10-27 23:12:11'),
(8, 'Heavy Equipment Operation', 'Operation of construction machinery', '2026-10-27 23:12:11', '2026-10-27 23:12:11'),
(9, 'Steel Fixing', 'Installation of reinforcing steel', '2026-10-27 23:12:11', '2026-10-27 23:12:11'),
(10, 'General Labor', 'General construction assistance', '2026-10-27 23:12:11', '2026-10-27 23:12:11');

COMMIT;
