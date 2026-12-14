# IA-VARROA Web

Aplicación de revisión experta de detecciones de varroas, sin servidor de inferencia.

## Desarrollo
Node.js 24 LTS. Ejecutar `npm ci`, `npm run dev` y `npm run build`.

## Alcance actual
Visor inicial de fotografías locales. La inferencia YOLO se realizará en Colab; la importación de detecciones y la edición se incorporarán en fases posteriores. No se envían las fotografías a un servidor.

## Publicación
En Settings > Pages, elegir GitHub Actions. El workflow compila y publica dist en cada push a main; también puede ejecutarse manualmente.

No subir fotografías, datos de apicultura, modelos, anotaciones ni credenciales al repositorio público.
