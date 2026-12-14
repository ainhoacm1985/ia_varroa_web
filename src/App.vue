<script setup>
import { ref, shallowRef, computed, onBeforeUnmount } from 'vue'
import { Detector, MODELO_NOMBRE, MODELO_SHA256, sha256 } from './motor/detector.js'
import { CONFIG, fragmentos, poligonoValido } from './motor/geometria.js'

const fotografia = ref(null)
const imagenEl = ref(null)
const nombre = ref('')
const ancho = ref(0)
const alto = ref(0)
const tamano = ref(0)
const error = ref('')
const lista = ref(false)
const modeloListo = ref(false)
const cargandoModelo = ref(false)
const analizando = ref(false)
const cancelacion = ref(false)
const procesados = ref(0)
const total = ref(0)
const resultado = shallowRef(null)
const mensaje = ref('')
const roi = ref([])
const tipoROI = ref(null)
const dibujandoROI = ref(false)
const zoom = ref(1)
const mostrarMarcas = ref(true)

let detector = null
let archivoFoto = null
let hashFoto = null

const bloqueado = computed(() => analizando.value || cargandoModelo.value)
const dimensionesValidas = computed(() => ancho.value >= CONFIG.tile && alto.value >= CONFIG.tile)
const numeroFragmentos = computed(() => dimensionesValidas.value ? fragmentos(ancho.value, alto.value).length : 0)
const puedeAnalizar = computed(() => modeloListo.value && lista.value && dimensionesValidas.value &&
  !!tipoROI.value && !dibujandoROI.value && !bloqueado.value)
const puntosROI = computed(() => roi.value.map(p => p.x + ',' + p.y).join(' '))
const anchoVisor = computed(() => ancho.value && alto.value ?
  'min(' + (100*zoom.value) + '%, ' + (65*zoom.value*ancho.value/alto.value) + 'vh)' : '100%')
const estado = computed(() => cargandoModelo.value ? 'Preparando modelo' :
  analizando.value ? 'Analizando' : resultado.value ? 'Analizada' :
  lista.value ? 'Cargada' : fotografia.value ? 'Cargando' : 'Pendiente')

function limpiarResultado() {
  resultado.value = null
  mensaje.value = ''
  procesados.value = 0
  total.value = 0
}

function eliminarFotografia() {
  if (bloqueado.value) return
  if (fotografia.value) URL.revokeObjectURL(fotografia.value)
  fotografia.value = null
  archivoFoto = null
  hashFoto = null
  nombre.value = ''
  ancho.value = 0
  alto.value = 0
  tamano.value = 0
  lista.value = false
  error.value = ''
  roi.value = []
  tipoROI.value = null
  dibujandoROI.value = false
  zoom.value = 1
  limpiarResultado()
}

function cargarFotografia(event) {
  const archivo = event.target.files?.[0]
  event.target.value = ''
  if (!archivo || bloqueado.value) return
  if (!['image/jpeg','image/png','image/webp'].includes(archivo.type) &&
      !(archivo.type === '' && /\.(jpe?g|png|webp)$/i.test(archivo.name))) {
    error.value = 'Selecciona una imagen JPG, PNG o WEBP.'
    return
  }
  eliminarFotografia()
  archivoFoto = archivo
  nombre.value = archivo.name
  tamano.value = archivo.size / (1024*1024)
  fotografia.value = URL.createObjectURL(archivo)
}

function obtenerDimensiones(event) {
  if (event.target.src !== fotografia.value) return
  ancho.value = event.target.naturalWidth
  alto.value = event.target.naturalHeight
  lista.value = true
  if (!dimensionesValidas.value) {
    error.value = 'Esta versión requiere al menos 640 × 640 píxeles. No se redimensionará la fotografía.'
  }
}

function gestionarErrorImagen(event) {
  if (event.target.src !== fotografia.value) return
  eliminarFotografia()
  error.value = 'No se ha podido abrir la fotografía.'
}

async function cargarModelo(event) {
  const archivo = event.target.files?.[0]
  event.target.value = ''
  if (!archivo || bloqueado.value) return
  error.value = ''
  limpiarResultado()
  cargandoModelo.value = true
  modeloListo.value = false
  try {
    detector?.cerrar()
    detector = new Detector()
    const prueba = await detector.cargar(archivo)
    modeloListo.value = true
    mensaje.value = 'Modelo V1 verificado. Prueba sobre imagen negra: ' + prueba.tiempoMs.toFixed(0) + ' ms.'
  } catch (e) {
    detector?.cerrar()
    detector = null
    error.value = e?.message || String(e)
  } finally { cargandoModelo.value = false }
}

function usarTodaLaImagen() {
  if (!lista.value || bloqueado.value) return
  limpiarResultado()
  error.value = ''
  roi.value = [{x:0,y:0},{x:ancho.value,y:0},{x:ancho.value,y:alto.value},{x:0,y:alto.value}]
  tipoROI.value = 'imagen_completa'
  dibujandoROI.value = false
}

function iniciarROI() {
  if (!lista.value || bloqueado.value) return
  limpiarResultado()
  error.value = ''
  roi.value = []
  tipoROI.value = null
  dibujandoROI.value = true
}

function agregarVertice(event) {
  if (!dibujandoROI.value || bloqueado.value) return
  const rect = event.currentTarget.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  const x = Math.min(ancho.value, Math.max(0, (event.clientX - rect.left)*ancho.value/rect.width))
  const y = Math.min(alto.value, Math.max(0, (event.clientY - rect.top)*alto.value/rect.height))
  roi.value = [...roi.value, { x, y }]
  error.value = ''
}

function cerrarROI() {
  if (!poligonoValido(roi.value)) {
    error.value = 'Marca al menos tres vértices sin cruces y con área positiva.'
    return
  }
  dibujandoROI.value = false
  tipoROI.value = 'poligono_manual'
  error.value = ''
}

function cambiarZoom(paso) { zoom.value = Math.max(1, Math.min(12, zoom.value + paso)) }

async function analizar() {
  if (!puedeAnalizar.value || !imagenEl.value || !archivoFoto) return
  error.value = ''
  limpiarResultado()
  analizando.value = true
  cancelacion.value = false
  try {
    if (!hashFoto) hashFoto = await sha256(await archivoFoto.arrayBuffer())
    const r = await detector.analizar(imagenEl.value, roi.value.map(p => ({...p})), {
      progreso: (hechos, cantidad) => { procesados.value = hechos; total.value = cantidad },
      cancelado: () => cancelacion.value
    })
    if (cancelacion.value) throw new DOMException('Análisis cancelado.', 'AbortError')
    resultado.value = r
    mostrarMarcas.value = true
    mensaje.value = 'Análisis terminado. Las detecciones todavía no han sido validadas por un experto.'
  } catch (e) {
    if (e?.name === 'AbortError') mensaje.value = 'Análisis cancelado. No se conservan resultados parciales.'
    else error.value = e?.message || String(e)
  } finally { analizando.value = false; cancelacion.value = false }
}

function exportarJSON() {
  if (!resultado.value || bloqueado.value) return
  const r = resultado.value
  const informe = {
    esquema: 'ia-varroa-inferencia-v1',
    estado: 'sin_validar',
    fecha_utc: new Date().toISOString(),
    modelo: { archivo: MODELO_NOMBRE, sha256: MODELO_SHA256, motor: 'onnxruntime-web/wasm', version_motor: '1.23.2' },
    fotografia: { archivo: nombre.value, sha256: hashFoto, ancho: ancho.value, alto: alto.value,
      coordenadas: 'pixeles_imagen_orientada' },
    configuracion: CONFIG,
    roi: { tipo: tipoROI.value, poligono: roi.value },
    conteo_ia: r.detecciones.length,
    conteo_validado: null,
    fragmentos: r.fragmentos,
    tiempo_ms: r.tiempoMs,
    detecciones_antes_roi: r.deteccionesAntesROI,
    detecciones_dentro_roi: r.deteccionesDentroROI,
    detecciones: r.detecciones,
    cajas_por_fragmento: r.cajasPorFragmento,
    diagnostico: r.diagnostico
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify(informe,null,2)], {type:'application/json'}))
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre.value.replace(/\.[^.]+$/, '') + '_inferencia_v1.json'
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

onBeforeUnmount(() => {
  cancelacion.value = true
  detector?.cerrar()
  if (fotografia.value) URL.revokeObjectURL(fotografia.value)
})
</script>

<template>
  <header class="cabecera">
    <div><h1>IA-VARROA</h1><p>Detección, conteo y validación experta</p></div>
    <span class="version">V1.1 · Inferencia experimental</span>
  </header>

  <main class="contenedor">
    <section class="panel">
      <h2>1. Modelo de detección</h2>
      <p>Selecciona el modelo ONNX V1 verificado. Solo se carga en tu ordenador.</p>
      <div class="herramientas">
        <label class="boton" :class="{ inactivo: bloqueado }">
          {{ modeloListo ? 'Cambiar modelo ONNX' : 'Cargar modelo ONNX' }}
          <input type="file" accept=".onnx" class="selector-archivo" :disabled="bloqueado" @change="cargarModelo">
        </label>
        <span class="estado-modelo" aria-live="polite">{{ cargandoModelo ? 'Verificando e inicializando…' : modeloListo ? 'V1 listo · SHA256 verificado' : 'Modelo no cargado' }}</span>
      </div>
      <small>{{ MODELO_NOMBRE }} · CPU WebAssembly · 1 hilo</small>
    </section>

    <section class="panel separacion">
      <h2>2. Fotografía de la bandeja</h2>
      <p>Selecciona una imagen original, sin reducir su resolución.</p>
      <div class="herramientas">
        <label class="boton" :class="{ inactivo: bloqueado }">
          Cargar fotografía
          <input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" class="selector-archivo"
            :disabled="bloqueado" @change="cargarFotografia">
        </label>
        <button class="boton secundario" :disabled="!fotografia || bloqueado" @click="eliminarFotografia">Cerrar fotografía</button>
      </div>
      <p class="privacidad">La fotografía y el modelo permanecen en tu navegador. No se envían a ningún servidor.</p>
    </section>

    <section v-if="lista" class="panel separacion">
      <h2>3. Delimitar y analizar</h2>
      <p>Marca el contorno de la bandeja para excluir el fondo exterior. Usa la imagen completa solo si toda ella es región válida.</p>
      <div class="herramientas">
        <button class="boton secundario" :disabled="bloqueado" @click="iniciarROI">Dibujar ROI</button>
        <button class="boton secundario" :disabled="bloqueado" @click="usarTodaLaImagen">Usar toda la imagen</button>
        <button v-if="dibujandoROI" class="boton secundario" :disabled="!roi.length" @click="roi = roi.slice(0,-1)">Deshacer vértice</button>
        <button v-if="dibujandoROI" class="boton" :disabled="roi.length < 3" @click="cerrarROI">Cerrar contorno</button>
      </div>
      <p class="privacidad" aria-live="polite">
        {{ dibujandoROI ? 'Pulsa sobre el contorno de la imagen: ' + roi.length + ' vértices.' :
        tipoROI === 'poligono_manual' ? 'ROI manual preparada.' : tipoROI === 'imagen_completa' ? 'Imagen completa seleccionada.' : 'Región de interés pendiente.' }}
        {{ dimensionesValidas ? ' · ' + numeroFragmentos + ' fragmentos previstos.' : '' }}
      </p>
      <div class="herramientas separacion">
        <button class="boton" :disabled="!puedeAnalizar" @click="analizar">Analizar y contar varroas</button>
        <button v-if="analizando" class="boton secundario" :disabled="cancelacion" @click="cancelacion = true">{{ cancelacion ? 'Cancelando…' : 'Cancelar análisis' }}</button>
        <button class="boton secundario" :disabled="!resultado || bloqueado" @click="exportarJSON">Exportar diagnóstico JSON</button>
      </div>
      <div v-if="analizando" class="progreso" aria-live="polite">
        <progress :value="procesados" :max="total || 1"></progress>
        <span>{{ procesados }} / {{ total || numeroFragmentos }} fragmentos</span>
      </div>
    </section>

    <p v-if="error" class="error aviso" role="alert">{{ error }}</p>
    <p v-if="mensaje" class="aviso" role="status">{{ mensaje }}</p>

    <section class="indicadores" aria-label="Resumen">
      <article class="panel indicador">
        <h3>Detecciones IA</h3><strong>{{ resultado ? resultado.detecciones.length : '—' }}</strong>
        <small>{{ resultado ? 'Provisional · ' + (resultado.tiempoMs/1000).toFixed(2) + ' s' : 'Pendiente de análisis' }}</small>
      </article>
      <article class="panel indicador">
        <h3>Conteo validado</h3><strong>—</strong><small>Revisión experta pendiente de implementar</small>
      </article>
      <article class="panel indicador">
        <h3>Estado</h3><strong aria-live="polite">{{ estado }}</strong>
        <small>{{ resultado ? 'Sin validar' : 'Fotografía de trabajo' }}</small>
      </article>
    </section>

    <section class="visor" aria-label="Visor de fotografía">
      <template v-if="fotografia">
        <div class="informacion">
          <strong>{{ nombre }}</strong>
          <span v-if="lista">{{ ancho }} × {{ alto }} px</span>
          <span>{{ tamano.toFixed(2) }} MiB</span>
        </div>
        <div v-if="lista" class="barra-visor">
          <button class="boton secundario" :disabled="zoom <= 1" @click="cambiarZoom(-1)">−</button>
          <button class="boton secundario" :disabled="zoom >= 12" @click="cambiarZoom(1)">+</button>
          <button class="boton secundario" @click="zoom=1">Ajustar</button>
          <span>{{ zoom.toFixed(0) }}×</span>
          <label><input type="checkbox" v-model="mostrarMarcas"> Mostrar detecciones</label>
        </div>
        <div class="area-imagen">
          <div class="imagen-lienzo" :style="{width: anchoVisor}">
            <img ref="imagenEl" :key="fotografia" :src="fotografia" alt="Fotografía original de la bandeja"
              @load="obtenerDimensiones" @error="gestionarErrorImagen">
            <svg v-if="lista" class="superposicion" :class="{ dibujando: dibujandoROI }"
              :viewBox="'0 0 '+ancho+' '+alto" preserveAspectRatio="none" @click="agregarVertice">
              <polygon v-if="tipoROI && roi.length" :points="puntosROI" fill="none" stroke="#38bdf8" stroke-width="2" vector-effect="non-scaling-stroke" />
              <polyline v-if="dibujandoROI" :points="puntosROI" fill="none" stroke="#38bdf8" stroke-width="2" vector-effect="non-scaling-stroke"/>
              <circle v-for="(p,i) in dibujandoROI ? roi : []" :key="'p'+i" :cx="p.x" :cy="p.y" :r="Math.max(ancho,alto)/200" fill="#38bdf8" stroke="#111827" stroke-width="1" vector-effect="non-scaling-stroke"/>
              <g v-if="mostrarMarcas && resultado" class="marcas">
                <g v-for="q in resultado.detecciones" :key="q.id">
                  <circle :cx="(q.x1+q.x2)/2" :cy="(q.y1+q.y2)/2" :r="Math.max(Math.hypot(q.x2-q.x1,q.y2-q.y1)/2,4)"
                    fill="none" stroke="#f59e0b" stroke-width="2" vector-effect="non-scaling-stroke"/>
                  <text :x="q.x2+3" :y="q.y1" :font-size="Math.max(ancho,alto)/170"
                    fill="#fff" stroke="#111827" stroke-width="2" paint-order="stroke">{{ q.id }}</text>
                </g>
              </g>
            </svg>
          </div>
        </div>
      </template>
      <div v-else class="visor-vacio"><h3>No hay ninguna fotografía cargada</h3><p>Utiliza el botón Cargar fotografía para comenzar.</p></div>
    </section>
  </main>
  <footer>IA-VARROA · Proyecto de innovación · 2026</footer>
</template>
