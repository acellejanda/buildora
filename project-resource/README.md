# BUILDORA — Project & Resource Management

Standalone Project & Resource Management application.

## Technology

- Node.js
- Express.js
- XianFire-style .xian templates
- Tailwind CSS
- JavaScript
- MySQL
- Sequelize

## Roles

### Project Manager
- Manage projects
- Assign supervisors
- Manage tasks and milestones
- Review resource requests
- Manage project budgets and expenses
- Generate reports

### Site Supervisor
- View assigned projects
- Monitor site tasks
- Assign eligible workers
- Update task progress
- Submit resource requests
- View equipment status

### Resource Manager
- Manage material inventory
- Manage equipment
- Manage suppliers and receipts
- Fulfill approved requests
- Allocate and return equipment
- Monitor stock movements

## Database

Database: buildora_system

Import the clean BUILDORA SQL schema before starting.

Do not use sequelize.sync({ force: true }).

## Installation

1. npm install
2. Copy .env.example to .env
3. Configure MySQL and SESSION_SECRET
4. npm run migrate
5. Create the initial role accounts
6. npm run xian

## Local Address

http://localhost:3001

## Integration

Other standalone modules can use the shared
BUILDORA schema and connect through centralized APIs.

Centralized authentication must be configured
before deploying all applications together.