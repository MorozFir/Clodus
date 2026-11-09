export interface PatchTarget {
  readonly path: string;
  readonly removal: boolean;
}

// EN: Parse the complete native patch envelope and enumerate every source and destination before checking any write.
// RU: Разбираем весь конверт native patch и перечисляем все источники и назначения до проверки записи.
export function patchTargets(command: unknown): readonly PatchTarget[] {
  if (typeof command !== "string")
    throw new Error("native patch command is missing");
  const lines = command.trim().split(/\r?\n/);
  if (lines.shift() !== "*** Begin Patch" || lines.pop() !== "*** End Patch") {
    throw new Error("invalid native patch envelope");
  }
  const targets: PatchTarget[] = [];
  let position = 0;
  while (position < lines.length) {
    const header = /^\*\*\* (Add|Delete|Update) File: (.+)$/.exec(
      lines[position] ?? "",
    );
    if (header === null) throw new Error("invalid native patch operation");
    const operation = header[1];
    const path = (header[2] ?? "").trim();
    if (path.trim() === "" || path.includes("\0"))
      throw new Error("invalid native patch path");
    targets.push({ path, removal: operation === "Delete" });
    position += 1;
    if (operation === "Delete") continue;
    if (operation === "Add") {
      while (
        position < lines.length &&
        !(lines[position] ?? "").startsWith("*** ")
      ) {
        if (!(lines[position] ?? "").startsWith("+"))
          throw new Error("invalid native patch add body");
        position += 1;
      }
      continue;
    }
    const move = lines[position];
    if (move?.startsWith("*** Move to: ")) {
      const destination = move.slice("*** Move to: ".length).trim();
      if (destination.trim() === "" || destination.includes("\0"))
        throw new Error("invalid native patch move path");
      targets.push({ path: destination, removal: false });
      targets[targets.length - 2] = { path, removal: true };
      position += 1;
    }
    let hunks = 0;
    while (
      position < lines.length &&
      !(lines[position] ?? "").startsWith("*** ")
    ) {
      const marker = lines[position] ?? "";
      if (marker === "@@" || marker.startsWith("@@ ")) {
        position += 1;
      } else if (hunks !== 0 || (marker !== "" && !/^[ +-]/.test(marker))) {
        throw new Error("invalid native patch hunk");
      }
      let body = 0;
      while (position < lines.length) {
        const line = lines[position] ?? "";
        if (line.startsWith("@@") || line.startsWith("*** ")) break;
        if (line !== "" && !/^[ +-]/.test(line))
          throw new Error("invalid native patch update body");
        body += 1;
        position += 1;
      }
      if (body === 0) throw new Error("empty native patch hunk");
      hunks += 1;
    }
    if (hunks === 0) throw new Error("native patch update has no hunks");
    if (lines[position] === "*** End of File") position += 1;
  }
  if (targets.length === 0) throw new Error("native patch has no operations");
  return targets;
}
