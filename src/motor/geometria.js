export const CONFIG = Object.freeze({
  tile: 640,
  stride: 512,
  confianzaInicial: 0.001,
  confianzaFinal: 0.50,
  nmsLocal: 0.70,
  nmsGlobal: 0.50,
  maxDet: 300
})

export function posiciones(longitud, tile = CONFIG.tile, stride = CONFIG.stride) {
  if (!Number.isInteger(longitud) || longitud < tile) {
    throw new Error('La dimensión debe ser al menos de 640 píxeles.')
  }
  const inicioFinal = longitud - tile
  const posiciones = [0]
  for (let p = stride; p < inicioFinal; p += stride) posiciones.push(p)
  if (inicioFinal > 0) posiciones.push(inicioFinal)
  return posiciones
}

export function fragmentos(ancho, alto) {
  const salida = []
  for (const y of posiciones(alto)) {
    for (const x of posiciones(ancho)) salida.push({ x, y, tileKey: x + '_' + y })
  }
  return salida
}

export function iou(a, b) {
  const w = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1))
  const h = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1))
  const inter = w * h
  const area = q => Math.max(0, q.x2 - q.x1) * Math.max(0, q.y2 - q.y1)
  const union = area(a) + area(b) - inter
  return union > 0 ? inter / union : 0
}

export function nms(cajas, umbral, { inclusivo = false, max = Infinity } = {}) {
  const ordenadas = [...cajas].sort((a, b) =>
    b.confianza - a.confianza ||
    (a.tileKey < b.tileKey ? -1 : a.tileKey > b.tileKey ? 1 : 0) ||
    a.indice - b.indice
  )
  const seleccionadas = []
  for (const caja of ordenadas) {
    if (seleccionadas.some(q => inclusivo ? iou(caja, q) >= umbral : iou(caja, q) > umbral)) continue
    seleccionadas.push(caja)
    if (seleccionadas.length >= max) break
  }
  return seleccionadas
}

function limitar(x, max) { return Math.min(max, Math.max(0, x)) }

export function decodificar(data, tile) {
  const n = 8400
  if (data.length !== 5 * n) throw new Error('Salida ONNX inesperada.')
  const candidatos = []
  for (let i = 0; i < n; i++) {
    const confianza = data[4 * n + i]
    const cx = data[i], cy = data[n + i], w = data[2 * n + i], h = data[3 * n + i]
    if (![confianza, cx, cy, w, h].every(Number.isFinite)) {
      throw new Error('El modelo produjo valores no finitos.')
    }
    if (confianza <= CONFIG.confianzaInicial || w <= 0 || h <= 0) continue
    // Coordenadas locales xyxy antes de recortar, como en Ultralytics.
    candidatos.push({
      x1: Math.fround(cx - w / 2), y1: Math.fround(cy - h / 2),
      x2: Math.fround(cx + w / 2), y2: Math.fround(cy + h / 2),
      confianza, indice: i, tileKey: tile.tileKey
    })
  }
  return nms(candidatos, CONFIG.nmsLocal, { max: CONFIG.maxDet })
    .filter(q => q.confianza >= CONFIG.confianzaFinal)
    .map(q => ({
      ...q,
      x1: limitar(q.x1, CONFIG.tile) + tile.x,
      y1: limitar(q.y1, CONFIG.tile) + tile.y,
      x2: limitar(q.x2, CONFIG.tile) + tile.x,
      y2: limitar(q.y2, CONFIG.tile) + tile.y
    }))
    .filter(q => q.x2 > q.x1 && q.y2 > q.y1)
}

export function puntoEnPoligono(x, y, poligono) {
  let dentro = false
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const a = poligono[j], b = poligono[i]
    const cruz = (x - a.x) * (b.y - a.y) - (y - a.y) * (b.x - a.x)
    if (Math.abs(cruz) <= 1e-7 &&
      x >= Math.min(a.x, b.x) - 1e-7 && x <= Math.max(a.x, b.x) + 1e-7 &&
      y >= Math.min(a.y, b.y) - 1e-7 && y <= Math.max(a.y, b.y) + 1e-7) return true
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) dentro = !dentro
  }
  return dentro
}

export function poligonoValido(puntos) {
  if (puntos.length < 3) return false
  const area = puntos.reduce((s, p, i) => {
    const q = puntos[(i + 1) % puntos.length]
    return s + p.x * q.y - q.x * p.y
  }, 0)
  if (Math.abs(area) <= 2) return false
  const orient = (a,b,c) => Math.sign((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))
  const segmento = (a,b,c) => c.x >= Math.min(a.x,b.x) && c.x <= Math.max(a.x,b.x) && c.y >= Math.min(a.y,b.y) && c.y <= Math.max(a.y,b.y)
  const cruza = (a,b,c,d) => {
    const o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b)
    return (o1*o2<0 && o3*o4<0) || (!o1 && segmento(a,b,c)) || (!o2 && segmento(a,b,d)) || (!o3 && segmento(c,d,a)) || (!o4 && segmento(c,d,b))
  }
  const n = puntos.length
  for (let i=0;i<n;i++) {
    const a=puntos[i], b=puntos[(i+1)%n]
    if (a.x===b.x && a.y===b.y) return false
    for (let j=i+1;j<n;j++) {
      if (j===i+1 || (i===0 && j===n-1)) continue
      if (cruza(a,b,puntos[j],puntos[(j+1)%n])) return false
    }
  }
  return true
}

export function consolidar(cajas, poligono) {
  if (!poligonoValido(poligono)) throw new Error('ROI no válida.')
  const interiores = cajas.filter(q => puntoEnPoligono(
    (q.x1 + q.x2) / 2, (q.y1 + q.y2) / 2, poligono
  ))
  return {
    interiores: interiores.length,
    detecciones: nms(interiores, CONFIG.nmsGlobal, { inclusivo: true })
      .map((q,i) => ({ ...q, id: i+1, clase: 0 }))
  }
}

export function rgbBchw(rgba, tile = CONFIG.tile) {
  const n = tile * tile
  if (rgba.length !== n * 4) throw new Error('Fragmento RGBA inválido.')
  const salida = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) {
    salida[i] = rgba[4*i] / 255
    salida[n+i] = rgba[4*i+1] / 255
    salida[2*n+i] = rgba[4*i+2] / 255
  }
  return salida
}
