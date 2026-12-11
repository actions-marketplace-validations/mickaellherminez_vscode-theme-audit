// The paths of a report, for someone who does not have the computer that ran the audit: the maintainer review keeps the
// names inside what was audited, and only the last name of any other path. The functions read the paths of every system,
// whatever the one that runs them. They know paths, not secrets: a theme, a warning or a reason can have any text.

/** The path of a file with `/`, and without the ones that end it. */
function slashes(path: string): string {
  const result = path.replaceAll('\\', '/');
  let end = result.length;
  while (end > 1 && result[end - 1] === '/') end--;
  return result.slice(0, end);
}

/** The last name of a path. */
export const baseName = (path: string) => slashes(path).split('/').at(-1) ?? path;

/** Whether a path leaves the folder that it starts from, or starts from the root of a disk or of a server. */
const isOutside = (path: string) => /^(?:\.\.(?:\/|$)|\/|[A-Za-z]:(?:\/|$))/.test(slashes(path));

/** A path inside a folder, or the last name of a path that is outside it. */
export function insideOrName(path: string, folder?: string): string {
  const file = slashes(path);
  if (folder !== undefined && file.startsWith(`${slashes(folder)}/`)) return file.slice(slashes(folder).length + 1);
  return isOutside(file) ? baseName(file) : file;
}

/** What can be in a path inside a message: up to a quote, a line, `: `, ` -> ` or a parenthesis that closes. */
const UNTIL_END = String.raw`(?:(?!: |' ?|["\n\r]| -> |\)).)`;
const PATHS = [
  // C:\folder\file, \\server\folder\file, /folder/file, at the start, or after a space, a quote or a parenthesis: not `4.5 / 1`, `https://` or `</b>`
  new RegExp(String.raw`(?<![\w.:/\\<])(?:[A-Za-z]:[\\/]|\\\\(?=[\w?.])|/(?=[^\s/]))${UNTIL_END}+`, 'g'),
  // ../folder/file
  new RegExp(String.raw`(?<![\w./\\])\.\.[\\/]${UNTIL_END}+`, 'g'),
];

/**
 * A message without the folders of the computer. `files` are paths that it may have, as the system writes them: a file
 * inside `folder` keeps its path there. Any other path that looks like an absolute one, or that leaves the folder where
 * the command runs, keeps its last name.
 */
export function withoutFolders(message: string, folder: string, files: readonly string[] = []): string {
  let result = message;
  // The known paths first, exactly: their folders can have quotes, parentheses or spaces
  for (const file of [...files].sort((a, b) => b.length - a.length)) if (file.length > 1) result = result.replaceAll(file, insideOrName(file, folder));
  for (const start of new Set([folder, slashes(folder)])) {
    for (const separator of ['/', '\\']) if (start.length > 1) result = result.replaceAll(`${start}${separator}`, '');
  }
  for (const path of PATHS) result = result.replace(path, (found) => baseName(found));
  return result;
}
