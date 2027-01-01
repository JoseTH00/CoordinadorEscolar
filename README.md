# CoordinadorEscolar

Coordinador de horarios para escuelas: armá el horario por grado/división y detectá al instante si un profesor, un aula o una división quedan en dos lugares al mismo tiempo.

## Uso

Abrí `index.html` en el navegador (funciona sin servidor ni instalación). Todo se guarda automáticamente en el `localStorage` de ese navegador.

1. **Configuración**: agregá/quitá grados y divisiones con los nombres que use tu escuela, el aula por defecto de cada división, la jornada (`desde`–`hasta`), el tamaño de bloque, los días activos y los profesores con sus indisponibilidades.
2. **Horario**: elegí el día y tocá un espacio vacío para cargar una asignatura con su rango horario (minutos libres), profesor y aula. Los choques se pintan en rojo y se detallan arriba.
3. **Profesores libres**: matriz día × franja con quién puede cubrir una ausencia.
4. **Imprimir**: vista por división o por profesor, en A4 horizontal (los recreos fijos aparecen como fila reservada en la vista por división).
5. **Recreos y huecos**: en *Configuración → Jornada y días* se define la `Duración máxima del recreo` (default 10 min; 0 desactiva las etiquetas). Los huecos **sin clase** de hasta ese tiempo se rotulan «Recreo» y los más largos «Libre»; una clase con asignatura nunca pierde su nombre. También se pueden agregar **recreos fijos** con nombre, día, horario y grados (sin grados tildados = todas las divisiones), para escalonar recreos por grado (ej. 1°–4° de 9:00 a 9:10 y 5°–7° de 9:10 a 9:20). Si una clase pisa un recreo fijo, se marca en rojo.
6. **Responsive**: la interfaz se adapta a celular, tablet y escritorio; en pantallas angostas el timeline y las tablas tienen scroll horizontal interno.
7. **Datos**: exportá/importá JSON para respaldar o trasladar el horario; exportá CSV para Excel/Google Sheets; descargá la **planilla modelo (.xlsx)** e **importá Excel/CSV**.
8. **Apariencia y accesibilidad**: configurá el nombre y logo institucional, temas y colores, tamaño de texto y controles, espaciado y alto contraste. Las preferencias se guardan únicamente en el navegador: los ajustes simples usan `localStorage` y el logo personalizado usa `IndexedDB`, separados del horario. Las preferencias no se incluyen en las importaciones/exportaciones JSON.

## Importar Excel o CSV

En **Datos → Importar Excel / CSV** podés cargar `.xlsx`, `.xls` o `.csv`. El importador intenta acomodar el archivo a la planilla modelo sin que tengas que rellenar columnas a mano:

- Reconoce **tablas** (`Día | División | Asignatura | Desde | Hasta | Profesor | Aula`) y **grillas** de horas × grupos, con títulos decorativos y filas/columnas vacías descartadas.
- Interpreta horarios en rangos o inicio solo (`7:00–9:00`, `7 a 9`, `7hs`, `7:00`, horas seriales de Excel), nombres de días y encabezados de grado/división (`1° A`, `1B`, `Primero Básica - Aula 3`), además de celdas compuestas (`Matemática - Ruiz`, `Ruiz / Aula 3`) y tokens de leyenda (`Libre`, `Recreo`, `-`, `X`).
- Procesa **todas las hojas** del `.xlsx` y las fusiona; en la revisión podés desmarcar las que no quieras. Expande celdas combinadas (horizontales y verticales) y permite corregir la fila de encabezados, la columna de horas, los nombres de grados/divisions/profesores y los días activos.
- Antes de aplicar muestra resumen, choques detectados y vista previa; descarga un respaldo JSON y pide confirmación porque **reemplaza todo**.

La lectura de `.xlsx` usa una copia local de SheetJS CE (`vendor/xlsx.full.min.js`), así que sigue funcionando sin conexión. La asignatura por defecto, las palabras a ignorar y los días se ajustan en el mismo diálogo.

## Detección de choques

Se comparan intervalos semiabiertos `[desde, hasta)` dentro del mismo día: `9:00` y `9:00` no chocan, `7:00–9:00` y `8:30–10:00` sí. Avisa por profesor, aula, doble asignatura en una división e indisponibilidad del profesor.

## Tests

```bash
node --test schedule.test.js importer.test.js
```

## Publicación en GitHub Pages

El proyecto es 100% estático y usa solo rutas relativas y scripts clásicos, así que se puede servir directamente desde la raíz de `main`: en GitHub, *Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`*. No hay build ni dependencias externas en runtime (la única librería, SheetJS para leer `.xlsx`, está copiada localmente en `vendor/`). La publicación la realiza manualmente el dueño del repositorio; este proyecto no incluye workflows ni automatización de deploy.
