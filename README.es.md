# TokenProof en español

Un alias puede seguir apuntando a un color válido y aun así dejar un enlace difícil de leer. TokenProof revisa los tokens y las combinaciones de texto y fondo que el equipo decide usar. Cuando falla el contraste, busca otra opción en la paleta.

Proyecto nuevo v0.1.0 desarrollado con asistencia de IA. Jean es el propietario y mantenedor previsto. El nombre es provisional. Licencia MIT.

## Probar sin instalar

Descomprime el proyecto y abre [demo/index.html](demo/index.html). La demo funciona en el navegador sin enviar tus archivos. Pulsa **Try brand.blue** para cambiar el par de prueba y **Undo change** para deshacerlo. Para corregir el token de origen, cambia la referencia de `text.link` a `{brand.blue}` y pulsa **Run audit**.

## Usar desde la terminal

Con Node.js 22 o 24, desde la raíz del proyecto, ejecuta

```sh
npm test
node bin/tokenproof.js examples/tokens.json --pairs examples/pairs.json --out out
```

Elige una carpeta de salida nueva en cada ejecución. Recibirás informes en JSON y HTML. Si todo pasa, también se genera CSS. Sin `--out` se imprime JSON. El código de salida es 0 si pasa, 1 si hay hallazgos y 2 si falla la lectura, el formato JSON o la invocación.

Edita [pairs.json](examples/pairs.json) con las rutas de texto y fondo, sin llaves. El nivel predeterminado es AA para texto normal. Sin pares se omite el contraste. Para ver errores reales del ejemplo, sustituye `examples/tokens.json` por `examples/broken.json`.

La primera versión cubre alias completos, colores sRGB, números, dimensiones y duraciones. No valida toda la especificación DTCG ni acredita la accesibilidad de una interfaz. Revisa el tamaño del texto, los estados y los fondos reales. Consulta los [límites y la API](README.md) y la [guía de contribución](CONTRIBUTING.md).
