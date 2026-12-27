# Once contra Once

Aplicación local en español para organizar un draft de fútbol y debatir los mejores futbolistas de cada posición por Discord. Una persona administra la partida y comparte su pantalla. Se requiere Node.js 20.19+ o 22.12+.

## Ejecutar

```sh
npm install
npm run dev
```

Abre la URL que indica Vite. Usa la misma dirección y el mismo perfil del navegador para recuperar la partida.

## Jugar

1. Crea una partida, registra al menos dos participantes y pulsa **Sortear orden**. En cada ronda, la siguiente persona del orden sorteado gira y elige primero. Después, los turnos siguen ese mismo orden desde quien abrió la ronda.
2. Configura los clubes y las selecciones en sus propias listas. Puedes añadir varios nombres con comas o saltos de línea, editar el nombre y la categoría, marcar qué equipos entran en la ruleta o borrarlos.
3. Gira la ruleta una vez por ronda. Cada participante, en su turno, elige un futbolista del mismo equipo sorteado y una posición libre en el campo o en el selector. Confirma cada elección y pasa al siguiente turno. Cuando todos hayan elegido, pasa a la siguiente ronda y vuelve a girar. La última elección abre el resumen de onces.
4. Usa **Ver onces** para revisar elecciones, corregir nombres, mover futbolistas a posiciones libres o intercambiar dos posiciones. La consulta conserva el estado del turno.
5. Inicia el debate cuando estén completos los onces y elige manualmente un futbolista ganador por posición. Puedes cambiar el ganador desde el historial.
6. Si el primero y el segundo igualan en puntos, solo ellos vuelven a comparar sus onces. Si hay tres o más personas igualadas en la puntuación más alta, pasan las dos primeras según el orden sorteado al inicio. El desempate arranca de cero y conserva los puntos del debate inicial. Si alguien termina en primer lugar con más puntos que los demás, la partida acaba aunque haya empates por otros puestos.

El 4-3-3 tiene un cinco (MCD), un mediocampista central (MC) y un mediocampista ofensivo (MCO).

Pulsa **Deshacer elección** antes de avanzar si quieres cambiar el futbolista. También puedes deshacer la última elección antes de iniciar el debate. El equipo sorteado sigue siendo el mismo.

Cada futbolista solo puede elegirse una vez por partida. Una vez confirmado, sale de las sugerencias. Si vuelves a escribirlo a mano, la app indica quién lo eligió.

Cada equipo puede salir una sola vez por partida. **Editar ruleta** aplica los cambios a los próximos giros de la partida en curso. Si se agota la ruleta, activa equipos que aún no hayan salido o agrega otros. La configuración del menú principal define los valores iniciales de las próximas partidas.

## Catálogo de futbolistas

**Plantillas** permite buscar y consultar 625 futbolistas. Incluye los 20 primeros clubes del ranking mundial masculino publicado por la IFFHS el 18 de diciembre de 2026, más Como 1907, AC Milan y Manchester United. Las plantillas se consultaron el 20 de diciembre. El catálogo es una copia local y cada club enlaza a su fuente. [Ranking de la IFFHS](https://isfhs.com/rankings/club-world-ranking-2026-top-500/) [Plantilla oficial del Como 1907](https://comofootball.com/en/players/)

La ruleta de plantillas actuales incluye de forma predeterminada los 23 clubes y las 20 selecciones del catálogo. Puedes activar, desactivar, editar, quitar o añadir equipos en **Configuración**. Cuando eliges una posición, se muestran los jugadores del equipo sorteado que pueden jugar ahí. Si eliges primero al futbolista, la cancha y el selector habilitan las posiciones compatibles que sigan libres. Puedes escribir nombres fuera del catálogo.

**Plantillas → Selecciones** incluye 581 futbolistas de las primeras 20 selecciones del [ranking mundial masculino de la FIFA](https://inside.fifa.com/fifa-rankings/world-ranking/men?gender=men) del 25 de noviembre de 2026. Los nombres, dorsales disponibles y posiciones provienen de las plantillas de FotMob consultadas el 20 de diciembre de 2026. Las bases locales están en `src/data/club-squads.json` y `src/data/national-squads.json`.

## Modo Leyendas

En **Nueva partida**, elige **Todas las leyendas** para jugar con figuras activas y retiradas, o **Solo retiradas** para sugerir únicamente a quienes terminaron su carrera. Ambos modos tienen 32 clubes. El catálogo reúne los 20 clubes del [ranking histórico mundial de la RSSSF](https://www.rsssf.org/miscellaneous/wtatr.html), con corte al 1 de enero de 2019, y otros 12 clubes europeos. En **Plantillas → Leyendas** puedes consultar los 824 registros y las fuentes de cada club. Los datos están en `src/data/club-legends.json`; el estado de los jugadores recientes se revisó el 20 de diciembre de 2026. [Retiros revisados por la FIFA](https://www.fifa.com/en/tournaments/mens/worldcup/articles/winners-players-retired-2025) [Retiro de Hugo Lloris](https://www.mlssoccer.com/news/lafc-goalkeeper-hugo-lloris-announces-retirement)

La ruleta sigue siendo editable. En **Solo retiradas**, los jugadores activos y aquellos con retiro sin confirmar quedan fuera. Si el futbolista que escribes a mano no figura en el catálogo, debes confirmar que ya se retiró.

El guardado local incluye el estado del sorteo y permite retomar la partida con **Continuar partida**. Abrir una nueva partida con otra guardada requiere confirmación.

## Subasta Futbolera

Activa **Subasta a ciegas** para empezar con la posición y el tipo de ficha. Puedes pedir hasta cuatro pistas. La identidad se revela al confirmar el fichaje o al cerrar la subasta sin comprador. Los futbolistas sin comprador se pueden reincorporar desde **Gestionar futbolistas**.

Abre **Subasta Futbolera** desde el menú. Elige **Jugadores actuales**, **Actuales + retro** de todas las temporadas o **Leyendas activas y retiradas**. Registra al menos dos participantes. El catálogo tiene 641 fichas, incluidas 209 versiones retro. El modo de leyendas reúne a 292 futbolistas con una ficha por persona. Puedes agregar nombres a mano o importarlos desde un TXT o un JSON con una lista de cadenas. En el debate, cada ficha retro conserva su temporada y club. Las fotos redimensionadas se incluyen localmente con sus créditos y enlaces a los archivos originales en Wikimedia Commons. Una foto de un jugador retro puede corresponder a otra temporada.

La ampliación incluye 44 versiones de futbolistas activos que destacaron de 2022/23 a 2025/26, tomando en cuenta las selecciones de fin de temporada y premios de sus ligas. [UEFA 2022/23](https://www.uefa.com/uefachampionsleague/news/0282-183b47300272-09e23ed6220b-1000--202223-uefa-champions-league-team-of-the-season/) · [UEFA 2023/24](https://www.uefa.com/uefachampionsleague/news/028e-1b0b073031ef-cb7193efc2dc-1000--2023-24-team-of-the-season/) · [UEFA 2024/25](https://www.uefa.com/uefachampionsleague/news/029a-1de594e11846-742ee836b971-1000--2024-25-champions-league-team-of-the-season/) · [UEFA 2025/26](https://www.uefa.com/uefachampionsleague/news/02a5-20c1d7d33d69-be4f6ab11b0a-1000--2025-26-uefa-champions-league-team-of-the-season/)

Los 29 jugadores añadidos al catálogo de actuales figuran en la Champions League 2026/27. [Barcelona](https://www.uefa.com/uefachampionsleague/clubs/50080/squad/) · [Paris Saint-Germain](https://www.uefa.com/uefachampionsleague/clubs/52747/squad/) · [Manchester City](https://www.uefa.com/uefachampionsleague/clubs/52919/squad/) · [Bayern Múnich](https://www.uefa.com/uefachampionsleague/clubs/50037--bayern/squad/)

En una ficha sin retrato, **Agregar foto** acepta un JPG, PNG o WebP del dispositivo. La imagen se guarda en el navegador y aparece también en la cancha.

Al abrir el mercado se sortea el orden de puja. En cada subasta abre la siguiente persona de esa lista y las ofertas se registran por turnos, saltando a quienes se retiraron o no pueden pujar. Cada futbolista sale por sorteo y el cronómetro es opcional.

En la primera vuelta, cada participante con saldo y una posición disponible elige su importe hasta **50 M€** o **40 M€**, según la configuración, o usa **Saltar puja** para quedar fuera de esa subasta. Al terminar la vuelta, lidera la oferta más alta y, en caso de empate, la primera en registrarse. A partir de ahí empieza el cronómetro si está activado y se puede superar el límite inicial respetando el saldo, la reserva de las posiciones pendientes y el incremento mínimo. Los botones rápidos suman su importe a la puja líder.

Cada participante comienza con cinco pases personales y el grupo comparte cinco pases para **Saltar subasta**. Ambos límites se configuran en **Reglas del mercado**. Antes de la primera oferta, cualquier participante habilitado puede usar **Saltar puja** sin esperar su turno. Después de la primera oferta, el pase personal se usa en el turno propio durante la primera vuelta. El pase grupal se usa antes de la primera oferta y devuelve los pases personales usados por ese futbolista. Si todos usan un pase personal, la subasta termina sin comprador.

El sorteo incluye futbolistas del catálogo que cubren al menos una posición vacante, contando sus posiciones secundarias. Solo pueden pujar los participantes con un hueco compatible. Los nombres agregados sin ficha pueden cubrir cualquier hueco. El administrador puede marcar quién se retira de la puja actual. Cuando se retiran los demás posibles compradores, se cierran las ofertas y el administrador confirma la adjudicación. Puede deshacer la última desde el historial antes de iniciar el debate. Si un futbolista queda sin comprador, puede volver a incluirlo y acordar un nuevo importe con los participantes.

La subasta tiene un guardado local independiente. Su debate otorga un punto por posición y conserva los empates tras las once comparaciones.

## Verificación

```sh
npm test
npm run build
```

Las pruebas recorren las 44 elecciones de cuatro participantes, las once comparaciones por debate, el desempate entre los dos primeros, las correcciones, el agotamiento de la ruleta y la recuperación del guardado.

`npm run test:browser` verifica el flujo completo con dos participantes en Microsoft Edge instalado, con una resolución de 1920 × 1080. Para usar otro navegador basado en Chromium, indica la ruta de su ejecutable en la variable `BROWSER_PATH`.

## Código

- `src/game.ts` contiene los modelos y las reglas de transición, ruleta, alineaciones y puntuación.
- `src/storage.ts` conserva el estado en LocalStorage.
- `src/screens.tsx` contiene las pantallas de la partida. `src/components.tsx` reúne la ruleta, el campo y demás componentes reutilizables.

## Imagen de portada

`public/estadio-futbol.png` se generó con la herramienta integrada de imágenes. Prompt final

> Wide 3:2 cinematic sports photograph for a Mexican Spanish association football (soccer, fútbol soccer) webpage. At right foreground, an unmistakably ROUND spherical classic soccer ball made of alternating black pentagons and ivory white hexagons, on vivid green short grass. The classic 1970-style geometric panel pattern must be clearly recognizable. In right background, a rectangular soccer goal with a white net and horizontal crossbar, curved modern arena grandstands and dramatic rows of floodlights in the upper right. Dark emerald and near-black negative space on the entire left third for page text. Field-level wide angle lens, realistic sports photography, premium atmospheric lighting with soft haze, focused detailed round ball on the right, no humans, no brands, no words. No American football, no oval ball, no laces, no uprights, no rugby.

