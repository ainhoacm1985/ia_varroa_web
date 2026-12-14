# IA-VARROA Web

Aplicación de detección de varroas sin servidor de inferencia. Versión experimental V1.1.

## Desarrollo
Node.js 24 LTS. Ejecutar `npm install` para incorporar la dependencia ONNX Runtime Web 1.23.2 y actualizar package-lock.json. Después, `npm test`, `npm run dev` y `npm run build`. En instalaciones futuras usar `npm ci` cuando el lockfile esté sincronizado.

Los scripts predev y prebuild copian los archivos WebAssembly del paquete local a public/ort (excluido de Git). No se utiliza CDN en tiempo de ejecución.

## Uso
1. Cargar IA_VARROA_YOLO11s_V1.onnx desde el ordenador. Se comprueba SHA256 y se ejecuta una prueba negra.
2. Cargar una foto original JPG/PNG/WEBP de al menos 640 × 640 px.
3. Dibujar un contorno ROI o confirmar expresamente que toda la imagen es válida.
4. Analizar. El motor WebAssembly se ejecuta en un Web Worker, con un hilo, sin requerir aislamiento entre orígenes.
5. Examinar círculos numerados mediante el zoom y exportar el diagnóstico JSON.

## Configuración
Fragmentos de 640 px, desplazamiento 512 px, ajuste en bordes, RGB FP32 [1,3,640,640] dividido por 255. NMS local 0,70 (estricto), máximo 300, confianza inicial >0,001, confianza final ≥0,50. ROI por centro de caja (bordes incluidos), NMS global 0,50 (inclusivo). Coordenadas en píxeles de la imagen orientada por el navegador. La inferencia no valida el modelo ni el conteo: quedan pendientes la equivalencia del navegador con Python en imágenes reales, la orientación EXIF, el rendimiento, y la corrección y validación experta.

## Publicación
En Settings > Pages, elegir GitHub Actions. El workflow instala, ejecuta las pruebas, compila y publica dist en pushes a main. De momento utiliza npm install hasta que se incorpore el lockfile actualizado.

No subir fotografías, datos de apicultura, modelos, anotaciones ni credenciales al repositorio público.
