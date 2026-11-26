/**
 * Host half of the constant-region annotator bundle.
 *
 * Sequence parsing, alignment and annotation run in the browser, so the Host
 * registers no service, route or tool. The module exists because a bundle row
 * points at an installable package entry.
 */
export function apply() {}
