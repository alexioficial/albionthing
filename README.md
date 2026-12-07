# Albion Journal Calculator

Calcula cuántos diarios vacíos de artesanía comprar para una lista de crafteos de Albion Online. Abre [index.html](index.html) directamente. Los datos, la interfaz y el cálculo funcionan en local. Los iconos del equipo se cargan desde el renderizador oficial y tienen una imagen local de respaldo.

El catálogo contiene 279 objetos y 7.027 variantes fabricables, con 17 familias de armas, armaduras de placas, cuero y tela, y las tres familias de mano secundaria. También incluye bolsas, capas y ropa de recolección fabricables para el diario de hojalatero. El equipo de tutorial T1 aparece donde existe una receta pública y aporta cero a diarios de artesanía.

## Cálculo

- La capacidad se lee de `@maxfame`, y el diario de cada objeto de `famefillingmissions.craftitemfame.validitem`. Las capacidades de cada tier se contrastaron con la wiki y Albion Terminal. [Wiki de Albion Online](https://wiki.albiononline.com/wiki/Journal) · [Albion Terminal](https://albionterminal.com/journals)
- La fama de cada receta se obtiene sumando el aporte de sus materiales, con la receta exacta del tier y encantamiento. Los refinados con `@famevalue` usan ese valor. Los demás se obtienen a partir de la receta de refinación regular y la fama de los ingredientes, tal como indica el cambio de Lands Awakened. [Notas de Lands Awakened](https://forum.albiononline.com/index.php/Thread/157725-24-November-2021-Lands-Awakened-Update/) · [Tabla independiente de fama](https://all4albion.com/game-mechanics/amount-fame-from-crafting-items/)
- El factor específico de artefacto se lee de `@destinyandjournalcraftfamefactor`. Las aportaciones de artefactos, sellos e ingredientes con calidad conservada se excluyen de la suma de materiales en estas recetas. El nombre del campo cambió desde `@destinycraftfamefactor`, por lo que las mediciones de 2022 reflejan la mecánica de esa versión. [Extracción de datos del juego](https://github.com/ao-data/ao-bin-dumps) · [Medición histórica del Bloodletter](https://forum.albiononline.com/index.php/Thread/167786-Crafting-fame-and-journal-fame-calculation/) · [Contraste de fama por materiales y factor](https://albionfreemarket.com/articles/view/how-studying-works-in-albion-online)
- La armadura real registra `@famevalue="0"` y está ausente de la lista de recetas que llenan diarios. El juego marca como válida la fabricación previa de la pieza base cuando esa receta está en su lista. Por ejemplo, una armadura de soldado T5.0 aporta 1.440 al fabricarla desde materiales. Convertir la pieza en una armadura real aporta 0. Albion Free Market da otro valor para esa conversión. El volcado actual y las notas de Sandbox Interactive respaldan el valor usado aquí. [Notas de Rise of Avalon](https://forum.albiononline.com/index.php/Thread/134636-12-August-2020-Rise-of-Avalon-Update/) · [Ficha de Albion Free Market](https://albionfreemarket.com/pricecheck/T5_ARMOR_PLATE_ROYAL)
- Solo se contabiliza fabricación directa. Se excluyen Premium, estudio y el encantamiento posterior en la Fundición de artefactos. [Wiki de diarios](https://wiki.albiononline.com/wiki/Journal) · [Guía oficial de artesanía](https://albiononline.com/news/guide-crafting)

Para un tipo y tier de diario, la aplicación suma la fama de todas las filas y divide por la capacidad. El cociente entero indica los diarios completos. Un resto positivo requiere un diario adicional y determina su porcentaje. Dentro de un grupo, la fama que sobra al completar un diario continúa en el siguiente disponible y las unidades de un lote se pueden sumar. La wiki documenta que el juego utiliza primero los diarios parciales y aplica el orden del inventario si hay varios. El cálculo de compra parte de diarios vacíos. [Reglas de llenado](https://wiki.albiononline.com/wiki/Journal)

Cada fila indica cuántos diarios comprarías para ese crafteo por separado. La lista de compra aplica el redondeo después de agrupar. Si una futura extracción contiene una receta cuya fama no se puede resolver, el catálogo conserva la variante y la interfaz marca la lista de compra como parcial cuando se incluye.

## Actualizar el catálogo

Node.js 22 o posterior se usa únicamente para regenerar datos y correr pruebas.

```sh
node scripts/generate-catalog.js
node --test --test-isolation=none
```

El generador descarga `items.json`, `formatted/items.json` y `buildings.json` del commit [d277a5c](https://github.com/ao-data/ao-bin-dumps/commit/d277a5cf8a76535f1dccadbf35b36350ae2665aa). Para actualizarlo, pasa `--revision SHA_COMPLETO`. También puedes pasar `--local DIRECTORIO` con `items.json`, `formatted-items.json` y `buildings.json` ya descargados. Los archivos entregados se contrastaron con las recetas, variantes, estaciones y diarios del cliente Windows `1.32.050.348616` (Dragonfire Patch 5). [Notas de Dragonfire Patch 5](https://albiononline.com/changelog/dragonfire-patch-5)

El proceso exige una receta en una estación pública, descarta entradas internas y prototipos sin estación pública, y verifica los IDs con el volcado localizado. Guarda nombres en español e inglés, ingredientes y estaciones junto con la variante. La aplicación carga scripts clásicos locales, de modo que funciona también con `file://`. Las preferencias y los crafteos se guardan en `localStorage` del navegador.

## Coolify

Usa el modo **Static**, con la raíz `/` del repositorio como directorio base y puerto interno 80. Los archivos del sitio están listos para servir. [Documentación de Coolify](https://coolify.io/docs/applications/builds/static)
