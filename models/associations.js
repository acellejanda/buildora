
import { User } from "./userModel.js";
import { Role } from "./Role.js";
import { UserRole } from "./Userrole.js";

// One user can have multiple roles
User.belongsToMany(Role, {
  through: UserRole,
  foreignKey: "user_id",
  otherKey: "role_id",
  as: "roles"
});

// One role can belong to multiple users
Role.belongsToMany(User, {
  through: UserRole,
  foreignKey: "role_id",
  otherKey: "user_id",
  as: "users"
});

export { User, Role, UserRole };
