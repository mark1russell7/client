/** The form of an id of a person, a workspace or a role: small letters, digits and `-`, 1 to 40 characters. */
export const ID_PATTERN: RegExp = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
