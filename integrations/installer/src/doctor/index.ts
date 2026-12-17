// EN: Public entry of the doctor module.
// RU: Публичная точка входа модуля doctor.
export { doctor, formatReport } from "./commands.js";
export type { DoctorReport, RepairOutcome } from "./commands.js";
export { repositoryRoot } from "./repo.js";
export { DOCTOR_EXIT } from "./types.js";
export type { CheckResult, DoctorOptions } from "./types.js";
