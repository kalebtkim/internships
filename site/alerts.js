// What an alert is, shared by the page (app.js) and the emails (accounts.js).
// { role, co }: a key of ROLES or "" for any role, and a company's name or "" for any company. Never both empty.

import { ROLES, rolesOf } from "./roles.js";

const plain = (name) => `${name.toLowerCase().replace(/[^\p{L}\p{N}+#&]+/gu, " ").trim().replace(/^the /, "")} `;

/** "Nvidia" is also "NVIDIA Corporation", but "Meta" is not "Metabase". */
export const sameCompany = (want, co) => plain(co).startsWith(plain(want));
export const fits = (alert, job) => (!alert.role || rolesOf(job.t).includes(alert.role)) && (!alert.co || sameCompany(alert.co, job.co));
export const alertText = ({ role, co }) => !role ? `Any role at ${co}` : co ? `${ROLES[role][0]} at ${co}` : ROLES[role][0];
