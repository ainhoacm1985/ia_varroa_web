import * as ort from 'onnxruntime-web/wasm'

let sesion
ort.env.wasm.numThreads = 1
ort.env.wasm.proxy = false

self.onmessage = async ({ data: msg }) => {
  const { id, accion } = msg
  try {
    if (accion === 'cargar') {
      ort.env.wasm.wasmPaths = msg.wasmPaths
      if (sesion) { await sesion.release(); sesion = undefined }
      sesion = await ort.InferenceSession.create(msg.modelo, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all'
      })
      if (sesion.inputNames.length !== 1 || sesion.inputNames[0] !== 'images' ||
          sesion.outputNames.length !== 1 || sesion.outputNames[0] !== 'output0') {
        throw new Error('Los nombres de los tensores no coinciden con V1.')
      }
      const inicio = performance.now()
      const tensor = new ort.Tensor('float32', new Float32Array(3*640*640), [1,3,640,640])
      const salida = (await sesion.run({ images: tensor })).output0
      if (salida.dims.join(',') !== '1,5,8400' || salida.type !== 'float32' ||
          !salida.data.every(Number.isFinite) || salida.data.subarray(4*8400).some(v => v >= 0.50 || v < 0)) {
        throw new Error('Falló la prueba de inferencia del modelo V1 sobre imagen negra.')
      }
      self.postMessage({ id, ok: true, tiempoMs: performance.now() - inicio })
    } else if (accion === 'inferir') {
      if (!sesion) throw new Error('No hay modelo cargado.')
      const tensor = new ort.Tensor('float32', msg.tensor, [1,3,640,640])
      const inicio = performance.now()
      const salida = (await sesion.run({ images: tensor })).output0
      if (salida.dims.join(',') !== '1,5,8400' || salida.type !== 'float32') throw new Error('Salida ONNX no válida.')
      const datos = new Float32Array(salida.data)
      self.postMessage({ id, ok: true, datos, tiempoMs: performance.now() - inicio }, [datos.buffer])
    } else {
      throw new Error('Acción no reconocida.')
    }
  } catch (e) {
    self.postMessage({ id, ok: false, error: e?.message || String(e) })
  }
}
