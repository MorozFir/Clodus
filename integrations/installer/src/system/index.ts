// EN: Public entry of the system scope.
// RU: Публичная точка входа системного уровня.
export { systemInstall, systemUninstall, systemUpgrade } from "./commands.js";
export { EXIT } from "./types.js";
export type { SystemOptions } from "./types.js";
