<script setup>
import { ref, onBeforeUnmount } from 'vue'

const fotografia = ref(null)
const nombre = ref('')
const ancho = ref(0)
const alto = ref(0)
const tamano = ref(0)
const error = ref('')
const lista = ref(false)

function eliminarFotografia() {
  if (fotografia.value) URL.revokeObjectURL(fotografia.value)
  fotografia.value = null
  nombre.value = ''
  ancho.value = 0
  alto.value = 0
  tamano.value = 0
  lista.value = false
  error.value = ''
}

function cargarFotografia(event) {
  const archivo = event.target.files?.[0]
  event.target.value = ''
  if (!archivo) return
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type)) {
    error.value = 'Selecciona una imagen JPG, PNG o WEBP.'
    return
  }
  eliminarFotografia()
  nombre.value = archivo.name
  tamano.value = archivo.size / (1024 * 1024)
  fotografia.value = URL.createObjectURL(archivo)
}

function obtenerDimensiones(event) {
  if (event.target.src !== fotografia.value) return
  ancho.value = event.target.naturalWidth
  alto.value = event.target.naturalHeight
  lista.value = true
}

function gestionarErrorImagen(event) {
  if (event.target.src !== fotografia.value) return
  eliminarFotografia()
  error.value = 'No se ha podido abrir la fotografía.'
}

onBeforeUnmount(eliminarFotografia)
</script>

<template>
  <header class="cabecera">
    <div>
      <h1>IA-VARROA</h1>
      <p>Detección, conteo y validación experta</p>
    </div>
    <span class="version">V1.0 · Desarrollo</span>
  </header>

  <main class="contenedor">
    <section class="panel">
      <h2>Fotografía de la bandeja</h2>
      <p>Selecciona una fotografía original de una bandeja de recogida de varroas.</p>
      <div class="herramientas">
        <label class="boton">
          Cargar fotografía
          <input type="file" accept="image/jpeg,image/png,image/webp"
            class="selector-archivo" @change="cargarFotografia">
        </label>
        <button class="boton secundario" :disabled="!fotografia" @click="eliminarFotografia">
          Cerrar fotografía
        </button>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p class="privacidad">La fotografía permanece en tu navegador; no se envía a ningún servidor.</p>
    </section>

    <section class="indicadores" aria-label="Resumen">
      <article class="panel indicador">
        <h3>Detecciones IA</h3>
        <strong>—</strong>
        <small>Pendiente de implementar</small>
      </article>
      <article class="panel indicador">
        <h3>Conteo validado</h3>
        <strong>—</strong>
        <small>Pendiente de revisión</small>
      </article>
      <article class="panel indicador">
        <h3>Estado</h3>
        <strong aria-live="polite">{{ lista ? 'Cargada' : fotografia ? 'Cargando' : 'Pendiente' }}</strong>
        <small>Fotografía de trabajo</small>
      </article>
    </section>

    <section class="visor" aria-label="Visor de fotografía">
      <template v-if="fotografia">
        <div class="informacion">
          <strong>{{ nombre }}</strong>
          <span v-if="lista">{{ ancho }} × {{ alto }} px</span>
          <span>{{ tamano.toFixed(2) }} MiB</span>
        </div>
        <div class="area-imagen">
          <img :key="fotografia" :src="fotografia" alt="Fotografía original de la bandeja"
            @load="obtenerDimensiones" @error="gestionarErrorImagen">
        </div>
      </template>
      <div v-else class="visor-vacio">
        <h3>No hay ninguna fotografía cargada</h3>
        <p>Utiliza el botón Cargar fotografía para comenzar.</p>
      </div>
    </section>
  </main>
  <footer>IA-VARROA · Proyecto de innovación · 2026</footer>
</template>
