import test from 'node:test'
import assert from 'node:assert/strict'
import { posiciones, fragmentos, iou, nms, decodificar, puntoEnPoligono, poligonoValido, consolidar, rgbBchw } from '../src/motor/geometria.js'

test('fragmentación con bordes ajustados y sin duplicados', () => {
  assert.deepEqual(posiciones(640), [0])
  assert.deepEqual(posiciones(1848), [0,512,1024,1208])
  assert.deepEqual(posiciones(4000), [0,512,1024,1536,2048,2560,3072,3360])
  assert.equal(fragmentos(1848,4000).length,32)
  assert.throws(() => posiciones(639))
})
const caja = (x1,y1,x2,y2,confianza,indice=0,tileKey='0_0') => ({x1,y1,x2,y2,confianza,indice,tileKey})
test('NMS: umbral local estricto y global inclusivo', () => {
  const a=caja(0,0,10,10,.9), b=caja(0,0,5,10,.8,1)
  assert.equal(iou(a,b),.5)
  assert.equal(nms([a,b],.5).length,2)
  assert.equal(nms([b,a],.5,{inclusivo:true}).length,1)
  assert.equal(nms([b,a],.5,{inclusivo:true})[0],a)
})
test('decodificación BCHW, confianza, NMS y traslación', () => {
  const datos=new Float32Array(5*8400)
  for(let i=0;i<2;i++) {
    datos[i]=20; datos[8400+i]=30; datos[16800+i]=10; datos[25200+i]=12; datos[33600+i]=i===0?.8:.7
  }
  datos[2]=100; datos[8402]=100; datos[16802]=10; datos[25202]=10; datos[33602]=.49
  const resultado=decodificar(datos,{x:512,y:1024,tileKey:'512_1024'})
  assert.equal(resultado.length,1)
  assert.equal(resultado[0].x1,527)
  assert.equal(resultado[0].y1,1048)
  assert.equal(resultado[0].x2,537)
  assert.equal(resultado[0].y2,1060)
})
test('ROI incluye los bordes y descarta el exterior; NMS global', () => {
  const p=[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}]
  assert.equal(poligonoValido(p),true)
  assert.equal(puntoEnPoligono(100,50,p),true)
  assert.equal(puntoEnPoligono(101,50,p),false)
  assert.equal(poligonoValido([p[0],p[2],p[1],p[3]]),false)
  const a=caja(0,0,10,10,.8), b=caja(1,1,11,11,.9,1,'512_0'), c=caja(110,110,120,120,.99)
  const r=consolidar([a,b,c],p)
  assert.equal(r.interiores,2)
  assert.equal(r.detecciones.length,1)
  assert.equal(r.detecciones[0].confianza,.9)
})
test('RGB normalizado por canales', () => {
  assert.deepEqual(Array.from(rgbBchw(new Uint8ClampedArray([255,0,128,255]),1)),[1,0,Math.fround(128/255)])
})
