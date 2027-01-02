/**
 * A login of GitHub: 1 to 39 letters, digits and single hyphens. A hyphen is not first or last.
 * The login of a managed user ends with an underscore and the short name of its enterprise, for example `mona-cat_octo`.
 */
export const LOGIN: RegExp = /^(?=.{1,39}$)[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*(?:_[A-Za-z0-9]+)?$/;

/**
 * This function gives a login back, so a path of a request stays on its endpoint. Each part of the package uses this one rule. The package does not export it.
 *
 * @param login - The login of a user or of an organization
 * @throws RangeError when the text is not a login of GitHub
 */
export function checkLogin(login: string): string {
  if (!LOGIN.test(login)) throw new RangeError(`"${login}" is not a login of GitHub.`);
  return login;
}
