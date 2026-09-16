import path from 'node:path';
export function graphPaths(root: string) {
  const docsDir = path.join(root, '.luodleo');
  const graphDir = path.join(root, '.docgraph');
  return {
    docsDir,
    graphDir,
    dbPath: path.join(graphDir, 'graph.sqlite'),
    lockPath: path.join(graphDir, 'lock'),
  };
}
