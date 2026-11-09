import { Worker } from './Worker.js';
import { Skill } from './Skill.js';
import { WorkerSkill } from './WorkerSkill.js';
import { WorkSchedule } from './WorkSchedule.js';
import { Attendance } from './Attendance.js';
import { WorkerAssignment } from './WorkerAssignment.js';
import { ProjectRef } from './ProjectRef.js';
import { WorkforceAllocation } from './WorkforceAllocation.js';
import { LeaveRequest } from './LeaveRequest.js';
import { WorkforceNotification } from './WorkforceNotification.js';

Worker.belongsToMany(Skill, { through: WorkerSkill, foreignKey: 'workerId', otherKey: 'skillId', as: 'skills' });
Skill.belongsToMany(Worker, { through: WorkerSkill, foreignKey: 'skillId', otherKey: 'workerId' });

Worker.hasMany(WorkSchedule, { foreignKey: 'workerId' });
WorkSchedule.belongsTo(Worker, { foreignKey: 'workerId' });

Worker.hasMany(Attendance, { foreignKey: 'workerId' });
Attendance.belongsTo(Worker, { foreignKey: 'workerId' });
WorkSchedule.hasMany(Attendance, { foreignKey: 'scheduleId' });
Attendance.belongsTo(WorkSchedule, { foreignKey: 'scheduleId' });

Worker.hasMany(WorkforceNotification, { foreignKey: 'workerId' });
WorkforceNotification.belongsTo(Worker, { foreignKey: 'workerId' });

Worker.hasMany(LeaveRequest, { foreignKey: 'workerId' });
LeaveRequest.belongsTo(Worker, { foreignKey: 'workerId' });

WorkerAssignment.hasOne(WorkforceAllocation, { foreignKey: 'assignmentId', as: 'allocation' });
WorkforceAllocation.belongsTo(WorkerAssignment, { foreignKey: 'assignmentId', as: 'assignment' });

Worker.hasMany(WorkforceAllocation, { foreignKey: 'workerId' });
WorkforceAllocation.belongsTo(Worker, { foreignKey: 'workerId' });
ProjectRef.hasMany(WorkforceAllocation, { foreignKey: 'projectId' });
WorkforceAllocation.belongsTo(ProjectRef, { foreignKey: 'projectId', as: 'project' });

Worker.hasMany(WorkerAssignment, { foreignKey: 'workerId' });
WorkerAssignment.belongsTo(Worker, { foreignKey: 'workerId' });
ProjectRef.hasMany(WorkerAssignment, { foreignKey: 'projectId' });
WorkerAssignment.belongsTo(ProjectRef, { foreignKey: 'projectId', as: 'project' });

export { Worker, Skill, WorkerSkill, WorkSchedule, Attendance, WorkerAssignment, ProjectRef, WorkforceAllocation, LeaveRequest, WorkforceNotification };




