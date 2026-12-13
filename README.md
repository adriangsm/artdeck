# ArtDeck

App personal para coleccionistas de TCG (Pokémon ahora, One Piece después).
Funciona en iPhone, Android y navegador con el mismo código (Expo + React Native).
Hoy se usa como web instalada en el iPhone; el mismo código servirá para publicarla en la App Store cuando quieras.

## Qué hace la versión 0.3

- **Catálogo Pokémon** de todas las expansiones en 12 idiomas (español, inglés, francés, alemán, italiano, portugués, japonés, coreano, chino tradicional y simplificado, indonesio y tailandés), con búsqueda por nombre.
- **Precios de Cardmarket** (tendencia, mínimo, medias de 7 y 30 días, variación) y de TCGplayer, actualizados a diario.
- **Precio estimado por estado** (MT, NM, EX, GD, LP, PL, PO).
- **Colección** con valor total, dinero invertido y beneficio o pérdida.
- **Lista de deseos** con precio objetivo: avisa en la app cuando una carta baja de ese precio.
- **Compras y ventas** con comisiones, balance y alta automática en la colección al comprar.
- Progreso por expansión: cuántas cartas tienes y cuáles te faltan.

- **Web instalable** con icono y pantalla de carga propios, y **copia de seguridad** de tus datos.

Los datos se guardan en el propio móvil. No hace falta cuenta ni servidor, y no cuesta nada.

## Instalarla en el iPhone como app (con GitHub Pages)

ArtDeck se publica gratis en GitHub Pages, igual que «Lo apunto». Queda con su icono en la pantalla de inicio,
a pantalla completa y sin barra de Safari, y no necesitas el ordenador encendido para usarla.

La carpeta `artdeck` contiene **el código y la web ya preparada** (la carpeta `docs/`). Subes todo a un único
repositorio y GitHub Pages publica `docs/`.

### Paso 1: crear el repositorio (una sola vez)

1. Entra en https://github.com/new.
2. En **Repository name** escribe exactamente `artdeck`, todo en minúsculas. La dirección de la web depende de este nombre.
3. Elige **Public**. GitHub Pages es gratis con repositorios públicos. Se verá el código, pero **tus datos no**, porque se guardan en tu iPhone.
4. No marques ninguna casilla (README, .gitignore, licencia) y pulsa **Create repository**.

### Paso 2: subir los archivos

1. Descomprime `artdeck-codigo.zip`. Se crea la carpeta `artdeck`.
2. En la página del repositorio recién creado, pulsa el enlace **uploading an existing file**.
3. Abre la carpeta `artdeck`, selecciona **todo su contenido** (no la carpeta en sí) y arrástralo a la página.
   Tienen que verse, entre otras, la carpeta `docs`, la carpeta `src` y el archivo `package.json`.
4. Abajo, en **Commit changes**, escribe `Versión 0.3` y pulsa **Commit changes**. Espera a que termine de subir.

### Paso 3: activar GitHub Pages (una sola vez)

1. En el repositorio, ve a **Settings → Pages**.
2. En **Build and deployment → Source**, elige **Deploy from a branch**.
3. En **Branch**, elige `main` y, en la carpeta de al lado, **`/docs`**. Pulsa **Save**.
4. Espera uno o dos minutos y recarga la página. Arriba aparecerá *«Your site is live at»* con tu dirección:
   `https://TU-USUARIO.github.io/artdeck/`

### Paso 4: añadirla a la pantalla de inicio del iPhone

1. Abre esa dirección en **Safari** (tiene que ser Safari).
2. Pulsa el botón **Compartir** (el cuadrado con la flecha hacia arriba).
3. Elige **Añadir a pantalla de inicio**. Verás el icono dorado de ArtDeck. Pulsa **Añadir**.
4. Ábrela siempre desde ese icono: así funciona a pantalla completa, como una app.

### Actualizarla cuando te pase una versión nueva

1. Descomprime el nuevo `artdeck-codigo.zip`.
2. En tu repositorio pulsa **Add file → Upload files**, arrastra todo el contenido de la carpeta `artdeck` y pulsa **Commit changes**.
3. En uno o dos minutos la web se actualiza sola, con la misma dirección. En el iPhone, cierra la app y vuelve a abrirla.

**Tus datos no se pierden** al actualizar. Si prefieres no arrastrar archivos cada vez, **GitHub Desktop**
(https://desktop.github.com) lo hace más cómodo: sustituyes los archivos de la carpeta, pulsas **Commit to main** y luego **Push origin**.

### Tus datos y las copias de seguridad

La colección se guarda en el propio iPhone, dentro de la app instalada. Si borras el icono de la pantalla de inicio,
se borran tus datos. Por eso, en **Ajustes → Exportar copia de seguridad** puedes guardar un archivo en Archivos o iCloud,
y recuperarlo con **Restaurar desde una copia**. Hazlo de vez en cuando.

### Si algo falla

- **La página sale en blanco o da error 404:** comprueba que el repositorio se llama exactamente `artdeck` y que en Pages elegiste la carpeta `/docs`.
- **No veo la carpeta `docs` en GitHub:** arrastra el *contenido* de la carpeta `artdeck`, no la carpeta entera.
- **Los cambios no aparecen:** espera un par de minutos. En **Actions** verás la publicación en marcha (un círculo amarillo que pasa a verde).

## Para desarrollar en el ordenador (opcional)

Necesitas Node.js LTS (https://nodejs.org). En una terminal dentro de la carpeta `artdeck`:

```
npm install            # solo la primera vez
npx expo start         # abre la app (pulsa w para el navegador; QR para Expo Go)
npm run build:pages    # regenera la carpeta docs/ para GitHub Pages
```

Si el iPhone no conecta con Expo Go, usa `npx expo start --tunnel`.

## Estructura del código

```
src/
  app/                 Pantallas (cada archivo es una ruta)
    (tabs)/            Catálogo, Colección, Deseos, Movimientos, Ajustes
    set/[lang]/[id]    Cartas de una expansión
    card/[lang]/[id]   Ficha de carta: precios, estado, añadir, comprar o vender
  components/          Componentes visuales comunes y cabecera con el logo
  lib/
    types.ts           Modelo de datos (multi-juego y multi-usuario)
    tcgdex.ts          Cliente del catálogo y los precios de Pokémon
    pricing.ts         Precios y estimación por estado
    storage.ts         Guardado de datos (hoy en el móvil; mañana en un servidor)
    store.tsx          Estado global de la app
    backup.ts          Exportar y restaurar copias de seguridad
public/                Icono, manifiesto y página base de la web instalable
docs/                  Web ya generada que publica GitHub Pages (no se edita a mano)
scripts/               Preparación de la web para GitHub Pages
assets/logo.svg        Logo original en vector
```

Para lanzarla con cuentas de usuario, basta con escribir otra implementación de
`UserDataRepository` en `storage.ts` (por ejemplo, con Supabase) sin tocar las pantallas.

## Próximas fases

1. ~~Base, catálogo Pokémon, colección, deseos, compras y ventas~~ ✅
2. Escáner con la cámara para identificar y añadir cartas
3. Historial de precios propio y notificaciones push de subidas y bajadas
4. Pre-gradeo v1: centrado medido, defectos visibles y nota estimada (PSA, Beckett, CGC, TAG, ACE)
5. Analista de mercado: recomendaciones de singles y sellado
6. One Piece
7. Pre-gradeo v2 entrenado y preparación del lanzamiento

## Créditos de datos

Catálogo, imágenes y precios: [TCGdex](https://tcgdex.dev) (datos de Cardmarket y TCGplayer).
Pokémon y sus cartas son marcas de Nintendo, Creatures y GAME FREAK. ArtDeck es un proyecto personal, sin relación con ellos.
