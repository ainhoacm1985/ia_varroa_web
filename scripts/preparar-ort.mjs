import { mkdir, copyFile, access } from 'node:fs/promises'
import { resolve } from 'node:path'

const origen = resolve('node_modules/onnxruntime-web/dist')
const destino = resolve('public/ort')
await mkdir(destino, { recursive: true })
for (const nombre of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  await copyFile(resolve(origen, nombre), resolve(destino, nombre))
}
for (const nombre of ['LICENSE', 'ThirdPartyNotices.txt']) {
  const archivo = resolve('node_modules/onnxruntime-web', nombre)
  try { await access(archivo) } catch { continue }
  await copyFile(archivo, resolve(destino, nombre))
}
console.log('Motor WebAssembly preparado en public/ort (sin CDN).')
