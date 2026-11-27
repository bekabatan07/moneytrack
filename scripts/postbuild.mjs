// Adds files required by static hosts such as GitHub Pages:
// - 404.html is a copy of index.html so SPA routes work on deep links.
// - .nojekyll disables Jekyll processing of the build output.
import { copyFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const dist = new URL('../dist/', import.meta.url)
const index = new URL('index.html', dist)

if (!existsSync(index)) {
  console.error(`postbuild: ${fileURLToPath(index)} not found`)
  process.exit(1)
}

await copyFile(index, new URL('404.html', dist))
await writeFile(new URL('.nojekyll', dist), '')
console.log('postbuild: created dist/404.html and dist/.nojekyll')
