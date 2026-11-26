/**
 * Host half of the Mol* viewer bundle.
 *
 * The capability lives entirely in the browser: the Client module registers a
 * right-Sidebar tab type that embeds the official Mol* Viewer. The Host half
 * exists so the bundle has an active Loader row, which is what makes the Client
 * module system publish the browser bundle.
 */
export function apply() {}
