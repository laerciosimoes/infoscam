// Recompila só os arquivos .ts corrigidos para build/<mesmo caminho>.js, com as opções do tsconfig do Juice Shop.
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
for (const file of process.argv.slice(2)) {
  const out = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, resolveJsonModule: true }
  })
  if (out.diagnostics && out.diagnostics.length) {
    for (const d of out.diagnostics) console.error(file, ts.flattenDiagnosticMessageText(d.messageText, '\n'))
    process.exit(1)
  }
  const dest = path.join('build', file.replace(/\.ts$/, '.js'))
  fs.writeFileSync(dest, out.outputText)
  console.log('compilado', dest)
}
