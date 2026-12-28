/** @typedef {import('../../constants/userRole.js').UserRoleValue} UserRoleValue */

/**
 * @typedef {object} UserData
 * @property {string} username - lower case, unique
 * @property {string} passwordHash
 * @property {UserRoleValue} role
 */

/** @typedef {UserData & { id: string }} User */

/**
 * The user on whose behalf a request runs.
 * @typedef {{ id: string, role: UserRoleValue }} Actor
 */

/** @typedef {{ username: string, password: string }} Credentials */

export {};
