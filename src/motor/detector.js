import { CONFIG, fragmentos, rgbBchw, decodificar, consolidar } from './geometria.js'

export const MODELO_SHA256 = 'f59ef83d6ec29a30868d33b193b907825f2bd9967e5e8723d1648c956015d60f'
export const MODELO_NOMBRE = 'IA_VARROA_YOLO11s_V1.onnx'

export async function sha256(buffer) {
  if (!globalThis.crypto?.subtle) throw new Error('Se requiere HTTPS o localhost para comprobar SHA256.')
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

export class Detector {
  constructor() {
    this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
    this.pendientes = new Map()
    this.id = 0
    this.worker.onmessage = ({ data }) => {
      const p = this.pendientes.get(data.id)
      if (!p) return
      this.pendientes.delete(data.id)
      data.ok ? p.resolve(data) : p.reject(new Error(data.error))
    }
    this.worker.onerror = e => {
      const error = new Error(e.message || 'Error del motor de inferencia.')
      for (const p of this.pendientes.values()) p.reject(error)
      this.pendientes.clear()
    }
  }

  pedir(accion, contenido, transferir = []) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      this.pendientes.set(id, { resolve, reject })
      try { this.worker.postMessage({ id, accion, ...contenido }, transferir) }
      catch (e) { this.pendientes.delete(id); reject(e) }
    })
  }

  async cargar(archivo) {
    const buffer = await archivo.arrayBuffer()
    if (await sha256(buffer) !== MODELO_SHA256) {
      throw new Error('SHA256 incorrecto: selecciona el modelo ONNX V1 verificado.')
    }
    const wasmPaths = new URL(import.meta.env.BASE_URL + 'ort/', window.location.origin).href
    return this.pedir('cargar', { modelo: buffer, wasmPaths }, [buffer])
  }

  async analizar(imagen, roi, { progreso, cancelado }) {
    const ancho = imagen.naturalWidth, alto = imagen.naturalHeight
    const plan = fragmentos(ancho, alto)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = CONFIG.tile
    const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false })
    if (!ctx) throw new Error('No se pudo crear el contexto Canvas 2D.')
    const cajas = [], diagnostico = []
    const inicio = performance.now()
    progreso(0, plan.length)
    for (let i = 0; i < plan.length; i++) {
      if (cancelado()) throw new DOMException('Análisis cancelado.', 'AbortError')
      const tile = plan[i]
      ctx.fillStyle = '#727272'
      ctx.fillRect(0, 0, CONFIG.tile, CONFIG.tile)
      ctx.drawImage(imagen, tile.x, tile.y, CONFIG.tile, CONFIG.tile, 0, 0, CONFIG.tile, CONFIG.tile)
      const rgba = ctx.getImageData(0, 0, CONFIG.tile, CONFIG.tile).data
      const tensor = rgbBchw(rgba)
      const respuesta = await this.pedir('inferir', { tensor }, [tensor.buffer])
      if (cancelado()) throw new DOMException('Análisis cancelado.', 'AbortError')
      const locales = decodificar(respuesta.datos, tile)
      cajas.push(...locales)
      diagnostico.push({ ...tile, tiempoMs: respuesta.tiempoMs, detecciones: locales.length })
      progreso(i + 1, plan.length)
      await new Promise(resolve => setTimeout(resolve, 0))
    }
    const resultado = consolidar(cajas, roi)
    return {
      ancho, alto,
      fragmentos: plan.length,
      tiempoMs: performance.now() - inicio,
      deteccionesAntesROI: cajas.length,
      deteccionesDentroROI: resultado.interiores,
      detecciones: resultado.detecciones,
      cajasPorFragmento: cajas,
      diagnostico
    }
  }

  cerrar() {
    this.worker.terminate()
    for (const p of this.pendientes.values()) p.reject(new DOMException('Motor cerrado.', 'AbortError'))
    this.pendientes.clear()
  }
}
