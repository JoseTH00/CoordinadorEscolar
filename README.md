# CoordinadorEscolar

Coordinador de horarios para escuelas: armá el horario por grado/división y detectá al instante si un profesor, un aula o una división quedan en dos lugares al mismo tiempo.

## Manual de usuario

Abrí `index.html` en el navegador; funciona sin servidor ni instalación. Todo el horario se guarda automáticamente en `localStorage` de ese navegador. Las preferencias visuales se guardan por separado y tampoco se incluyen en los archivos JSON del horario.

### 1. Configuración

#### Grados y divisiones

- En **Configuración → Grados y divisiones**, usá **Agregar grado**.
- Dentro de cada grado podés usar **+ División**.
- Escribí el nombre del grado, el nombre de la división y el aula por defecto.
- Los botones con `−` eliminan el elemento. Si tiene clases asociadas, el sistema pide confirmación.
- Al cambiar el aula por defecto, se actualizan las clases existentes que todavía tenían esa aula anterior.

#### Jornada y días

- Configurá jornada desde/hasta y el tamaño de bloque en minutos.
- Marcá los días activos; debe quedar al menos uno.
- **Duración máxima del recreo** controla las etiquetas automáticas de huecos sin clase:
  - hasta ese tiempo se muestra «Recreo»;
  - más tiempo se muestra «Libre»;
  - `0` desactiva esas etiquetas.

#### Recreos fijos

- Usá **Agregar recreo** para reservar nombre, día, horario y grados.
- Si no marcás grados, aplica a todas las divisiones.
- Si marcás grados, solo reserva esos grados.
- Una clase que pisa un recreo fijo se marca como choque.

#### Profesores

- Agregá profesores y su nombre.
- En **+ Indisponibilidad**, indicá día, desde y hasta.
- Una clase dentro de una indisponibilidad se marca como choque.

### 2. Crear y editar clases

1. Entrá a **Horario** y elegí el día.
2. Hacé clic en un espacio vacío de una división.
3. Completá asignatura, desde, hasta, profesor y aula.
4. Usá **Guardar**.
5. Hacé clic sobre una clase existente para editarla.
6. Desde el editor podés eliminarla después de confirmar.

La asignatura no puede quedar vacía, la hora de fin debe ser posterior al inicio y el rango debe quedar dentro de la jornada.

### 3. Choques

El resumen superior avisa por:

- dos asignaturas de una división al mismo tiempo;
- un profesor asignado a dos divisiones al mismo tiempo;
- una misma aula usada simultáneamente;
- clase dentro de una indisponibilidad;
- clase que pisa un recreo fijo.

Los intervalos son semiabiertos: una clase que termina a las 9:00 no choca con otra que empieza a las 9:00.

### 4. Profesores libres

**Profesores libres** muestra, para cada día y franja, quién no tiene clase ni indisponibilidad que se superponga.

### 5. Imprimir

En **Imprimir**, elegí vista por división o por profesor y luego el destino. Usá **Imprimir** para A4 horizontal. Se ocultan controles innecesarios y se mantiene el formato de horarios independiente de los temas visuales.

### 6. Datos y respaldos

- **Exportar JSON:** descarga el horario completo para respaldarlo o trasladarlo.
- **Importar JSON:** reemplaza el horario actual después de confirmar. No reemplaza logo ni preferencias visuales.
- **Exportar CSV:** genera día, división, asignatura, desde, hasta, profesor y aula.
- **Descargar planilla modelo:** descarga un .xlsx listo para completar.
- **Importar Excel / CSV:** admite .xlsx, `.xls`, `.csv` y `.tsv`.

El importador reconoce tablas y grillas, detecta hojas y campos, permite corregir nombres y ajustes, muestra vista previa y choques y descarga un respaldo del horario actual antes de reemplazarlo. Revisá siempre el resultado antes de aplicar.

### 7. Apariencia y accesibilidad

- Cambiá el nombre institucional.
- Subí PNG, JPG, WebP o GIF de hasta 15 MB. La imagen se optimiza a máximo 512×512 px sin deformarla y se muestra como vista previa antes de aplicar.
- Elegí entre Original, Azul tranquilo, Violeta suave, Arena cálido, Modo oscuro y Personalizado.
- Personalizá fondo, texto, acento y encabezado.
- Personalizado conserva sus últimos colores al cambiar a otro tema y volver.
- Ajustá texto, controles, espaciado y contraste.
- **Restablecer toda la apariencia** vuelve al estado original sin modificar el horario.

Las preferencias simples usan `localStorage` y el logo usa IndexedDB. No se mezclan con el estado escolar.

### 8. Uso en celular y teclado

- En celular se usa el menú hamburguesa.
- Las tablas y el timeline tienen desplazamiento horizontal.
- En computadora, la navegación de pestañas se puede recorrer con flechas izquierda/derecha, Inicio y Fin.

### 9. Recomendaciones

- Hacé respaldos JSON antes de reemplazar datos.
- Borrar los datos del sitio puede eliminar horarios y apariencia.
- Para usar el mismo horario en otra computadora, exportalo JSON e importalo allí.
- Revisá siempre la vista previa del importador antes de aplicar cambios.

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
