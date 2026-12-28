/** @typedef {'reader' | 'member' | 'admin'} UserRoleValue */

const UserRole = Object.freeze({
  /** Can only view books. */
  READER: 'reader',
  /** Can also add books, and change or delete their own. */
  MEMBER: 'member',
  /** Can change and delete every book, and assign roles. */
  ADMIN: 'admin',
});

/** @type {readonly UserRoleValue[]} */
const USER_ROLES = Object.freeze(Object.values(UserRole));

/**
 * @param {unknown} value
 * @returns {value is UserRoleValue}
 */
function isUserRole(value) {
  return USER_ROLES.includes(/** @type {UserRoleValue} */ (value));
}

export { UserRole, USER_ROLES, isUserRole };
