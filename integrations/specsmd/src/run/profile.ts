// EN: Permission profile of a bolt worker: `memory-bank/bolts/<bolt-id>/run/permissions.json` in the Claude Code settings form.
// RU: Профиль разрешений рабочего болта: `memory-bank/bolts/<bolt-id>/run/permissions.json` в форме настроек Claude Code.
import { NotImplementedError } from "./types.js";

export interface PermissionProfile {
  readonly permissions: {
    readonly defaultMode: "dontAsk";
    readonly allow: readonly string[];
    readonly deny: readonly string[];
  };
}

export interface ProfileInput {
  readonly root: string;
  readonly bolt: string;
  readonly intent: string;
  readonly unit: string;
  readonly type: string;
  readonly worktree: string;
  readonly ownedPaths: readonly string[];
}

/**
 * EN: Profile of a bolt (stub).
 * RU: Профиль болта (заглушка).
 */
export function buildPermissionProfile(
  _input: ProfileInput,
): Promise<PermissionProfile> {
  return Promise.reject(new NotImplementedError("buildPermissionProfile"));
}
