export const records = {
  "incidents": {
    "table": "safety_incidents",
    "title": "Incidents",
    "actor": "reported_by",
    "fields": [
      {
        "name": "project_id",
        "label": "Project id",
        "required": true,
        "type": "number"
      },
      {
        "name": "investigated_by",
        "label": "Investigated by",
        "required": false,
        "type": "number"
      },
      {
        "name": "incident_title",
        "label": "Incident title",
        "required": true,
        "type": "text",
        "max": 150
      },
      {
        "name": "incident_description",
        "label": "Incident description",
        "required": true,
        "type": "textarea"
      },
      {
        "name": "incident_type",
        "label": "Incident type",
        "required": false,
        "type": "select",
        "options": [
          "Injury",
          "Near Miss",
          "Equipment Accident",
          "Property Damage",
          "Other"
        ]
      },
      {
        "name": "severity_level",
        "label": "Severity level",
        "required": false,
        "type": "select",
        "options": [
          "Low",
          "Medium",
          "High",
          "Critical"
        ]
      },
      {
        "name": "incident_date",
        "label": "Incident date",
        "required": true,
        "type": "datetime-local"
      },
      {
        "name": "incident_location",
        "label": "Incident location",
        "required": false,
        "type": "text",
        "max": 255
      },
      {
        "name": "incident_status",
        "label": "Incident status",
        "required": false,
        "type": "select",
        "options": [
          "Reported",
          "Under Investigation",
          "Resolved",
          "Closed"
        ]
      },
      {
        "name": "immediate_action",
        "label": "Immediate action",
        "required": false,
        "type": "textarea"
      },
      {
        "name": "investigation_findings",
        "label": "Investigation findings",
        "required": false,
        "type": "textarea"
      },
      {
        "name": "preventive_measures",
        "label": "Preventive measures",
        "required": false,
        "type": "textarea"
      },
      {
        "name": "resolved_at",
        "label": "Resolved at",
        "required": false,
        "type": "datetime-local"
      }
    ]
  },
  "hazards": {
    "table": "hazard_reports",
    "title": "Hazards",
    "actor": "reported_by",
    "fields": [
      {
        "name": "project_id",
        "label": "Project id",
        "required": true,
        "type": "number"
      },
      {
        "name": "assigned_to",
        "label": "Assigned to",
        "required": false,
        "type": "number"
      },
      {
        "name": "hazard_title",
        "label": "Hazard title",
        "required": true,
        "type": "text",
        "max": 150
      },
      {
        "name": "hazard_description",
        "label": "Hazard description",
        "required": true,
        "type": "textarea"
      },
      {
        "name": "location",
        "label": "Location",
        "required": false,
        "type": "text",
        "max": 255
      },
      {
        "name": "severity_level",
        "label": "Severity level",
        "required": false,
        "type": "select",
        "options": [
          "Low",
          "Medium",
          "High",
          "Critical"
        ]
      },
      {
        "name": "hazard_status",
        "label": "Hazard status",
        "required": false,
        "type": "select",
        "options": [
          "Reported",
          "Under Review",
          "In Progress",
          "Resolved",
          "Closed"
        ]
      },
      {
        "name": "resolved_at",
        "label": "Resolved at",
        "required": false,
        "type": "datetime-local"
      },
      {
        "name": "corrective_action",
        "label": "Corrective action",
        "required": false,
        "type": "textarea"
      }
    ]
  },
  "inspections": {
    "table": "safety_inspections",
    "title": "Inspections",
    "actor": "inspected_by",
    "fields": [
      {
        "name": "project_id",
        "label": "Project id",
        "required": true,
        "type": "number"
      },
      {
        "name": "inspection_date",
        "label": "Inspection date",
        "required": true,
        "type": "date"
      },
      {
        "name": "inspection_type",
        "label": "Inspection type",
        "required": true,
        "type": "text",
        "max": 100
      },
      {
        "name": "findings",
        "label": "Findings",
        "required": false,
        "type": "textarea"
      },
      {
        "name": "recommendations",
        "label": "Recommendations",
        "required": false,
        "type": "textarea"
      },
      {
        "name": "inspection_status",
        "label": "Inspection status",
        "required": false,
        "type": "select",
        "options": [
          "Pending",
          "Passed",
          "Failed",
          "Needs Improvement"
        ]
      }
    ]
  },
  "training": {
    "table": "safety_trainings",
    "title": "Safety training",
    "actor": "conducted_by",
    "fields": [
      {
        "name": "project_id",
        "label": "Project id",
        "required": false,
        "type": "number"
      },
      {
        "name": "training_title",
        "label": "Training title",
        "required": true,
        "type": "text",
        "max": 150
      },
      {
        "name": "training_description",
        "label": "Training description",
        "required": false,
        "type": "textarea"
      },
      {
        "name": "training_type",
        "label": "Training type",
        "required": false,
        "type": "select",
        "options": [
          "Safety Orientation",
          "Toolbox Meeting",
          "Fire Safety",
          "First Aid",
          "Equipment Safety",
          "Other"
        ]
      },
      {
        "name": "training_date",
        "label": "Training date",
        "required": true,
        "type": "date"
      },
      {
        "name": "start_time",
        "label": "Start time",
        "required": true,
        "type": "time"
      },
      {
        "name": "end_time",
        "label": "End time",
        "required": true,
        "type": "time"
      },
      {
        "name": "training_location",
        "label": "Training location",
        "required": false,
        "type": "text",
        "max": 255
      },
      {
        "name": "training_status",
        "label": "Training status",
        "required": false,
        "type": "select",
        "options": [
          "Scheduled",
          "Ongoing",
          "Completed",
          "Cancelled"
        ]
      },
      {
        "name": "remarks",
        "label": "Remarks",
        "required": false,
        "type": "textarea"
      }
    ]
  },
  "ppe": {
    "table": "ppe_issuances",
    "title": "PPE issuances",
    "actor": "issued_by",
    "fields": [
      {
        "name": "worker_id",
        "label": "Worker id",
        "required": true,
        "type": "number"
      },
      {
        "name": "ppe_name",
        "label": "Ppe name",
        "required": true,
        "type": "text",
        "max": 150
      },
      {
        "name": "quantity",
        "label": "Quantity",
        "required": false,
        "type": "number"
      },
      {
        "name": "issue_date",
        "label": "Issue date",
        "required": true,
        "type": "date"
      },
      {
        "name": "return_date",
        "label": "Return date",
        "required": false,
        "type": "date"
      },
      {
        "name": "ppe_condition",
        "label": "Ppe condition",
        "required": false,
        "type": "select",
        "options": [
          "New",
          "Good",
          "Damaged",
          "Lost"
        ]
      },
      {
        "name": "issuance_status",
        "label": "Issuance status",
        "required": false,
        "type": "select",
        "options": [
          "Issued",
          "Returned",
          "Replaced",
          "Lost"
        ]
      },
      {
        "name": "remarks",
        "label": "Remarks",
        "required": false,
        "type": "textarea"
      }
    ]
  },
  "actions": {
    "table": "corrective_actions",
    "title": "Corrective actions",
    "actor": "created_by",
    "fields": [
      {
        "name": "hazard_id",
        "label": "Hazard id",
        "required": false,
        "type": "number"
      },
      {
        "name": "incident_id",
        "label": "Incident id",
        "required": false,
        "type": "number"
      },
      {
        "name": "inspection_id",
        "label": "Inspection id",
        "required": false,
        "type": "number"
      },
      {
        "name": "assigned_to",
        "label": "Assigned to",
        "required": true,
        "type": "number"
      },
      {
        "name": "action_title",
        "label": "Action title",
        "required": true,
        "type": "text",
        "max": 150
      },
      {
        "name": "action_description",
        "label": "Action description",
        "required": true,
        "type": "textarea"
      },
      {
        "name": "priority_level",
        "label": "Priority level",
        "required": false,
        "type": "select",
        "options": [
          "Low",
          "Medium",
          "High",
          "Critical"
        ]
      },
      {
        "name": "due_date",
        "label": "Due date",
        "required": false,
        "type": "date"
      },
      {
        "name": "action_status",
        "label": "Action status",
        "required": false,
        "type": "select",
        "options": [
          "Pending",
          "In Progress",
          "Completed",
          "Cancelled"
        ]
      },
      {
        "name": "completion_date",
        "label": "Completion date",
        "required": false,
        "type": "date"
      },
      {
        "name": "resolution_notes",
        "label": "Resolution notes",
        "required": false,
        "type": "textarea"
      }
    ]
  }
};
