// Minimal command line parsing shared by the tools: --key=value plus positional arguments.
export const opt = {}
export const positional = []
for (const a of process.argv.slice(2)) {
  const m = /^--([\w-]+)(?:=(.*))?$/.exec(a)
  if (m) opt[m[1]] = m[2] ?? '1'
  else positional.push(a)
}
