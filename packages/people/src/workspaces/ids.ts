/** The forms of an id and of a time that the changes of workspaces use. */

/** The form of an ISO time in UTC. The seconds are optional. */
export const ISO: RegExp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/;

/** The form of the id of a change: the date, the time and a random part, for example `20261205-234000-ab12`. */
export const CHANGE_ID: RegExp = /^\d{8}-\d{6}-[a-z0-9]{1,12}$/;
