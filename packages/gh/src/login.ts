/** A login of GitHub: 1 to 39 letters, digits and single hyphens. A hyphen is not first or last. */
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

/**
 * This function gives a login back, so a path of a request stays on its endpoint. The package does not export it.
 *
 * @param login - The login of a user or of an organization
 * @throws RangeError when the text is not a login of GitHub
 */
export function checkLogin(login: string): string {
  if (!LOGIN.test(login)) throw new RangeError(`"${login}" is not a login of GitHub.`);
  return login;
}
