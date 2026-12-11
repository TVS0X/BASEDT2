# Documentación del Proyecto Nidus

## 1. Nombre del proyecto
**Nidus**

## 2. Descripción
Nidus es una red social tipo X/Twitter desarrollada como proyecto de prueba. Permite a los usuarios registrarse, crear publicaciones, interactuar con otros perfiles y personalizar su cuenta en una interfaz web moderna.

## 3. Objetivo
Desarrollar una aplicación web social funcional que integre frontend, backend, base de datos, autenticación, almacenamiento de archivos y despliegue en la nube.

## 4. Tecnologías utilizadas
- **TypeScript / TSX**: lenguaje principal del proyecto.
- **Next.js 16**: framework de React para la aplicación web.
- **React**: construcción de componentes e interfaz.
- **Tailwind CSS**: estilos y diseño responsivo.
- **Supabase**: backend (PostgreSQL, Auth, Storage, API REST).
- **PostgreSQL**: base de datos relacional.
- **Vercel**: despliegue y hosting de la aplicación.
- **Git / GitHub**: control de versiones y repositorio.

## 5. Arquitectura general
- **Frontend**: interfaz web hecha con Next.js/React. Muestra pantallas, formularios, feed, perfiles y botones de interacción.
- **Backend**: Supabase gestiona la base de datos, autenticación, almacenamiento y API.
- **Base de datos**: PostgreSQL en Supabase almacena la información del sistema.
- **Storage**: Supabase Storage guarda imágenes y videos.
- **Despliegue**: Vercel publica la aplicación en internet.

Flujo general:
1. El usuario interactúa con la interfaz (frontend).
2. El frontend realiza peticiones al cliente de Supabase.
3. Supabase valida permisos (RLS) y ejecuta la operación en la base de datos.
4. La respuesta regresa al frontend y se actualiza la interfaz.

## 6. Módulos y funcionalidades

### 6.1 Autenticación
- Registro de usuario.
- Inicio de sesión con correo y contraseña.
- Recuperación de contraseña por correo.
- Cierre de sesión.
- Sesión manejada por Supabase Auth.

### 6.2 Perfil de usuario
- Visualización de perfil propio y perfiles públicos.
- Edición de nombre, biografía, ubicación, sitio web y fecha de nacimiento.
- Subida de foto de perfil y foto de portada.
- Visualización de seguidores y seguidos.

### 6.3 Publicaciones
- Crear publicaciones de texto.
- Subir imagen o video en publicaciones.
- Límite de video: 1 minuto y 20 MB.
- Mostrar publicaciones en el feed.
- Eliminar publicaciones propias.

### 6.4 Interacciones sociales
- Dar y quitar like.
- Hacer y quitar retweet/repost.
- Guardar publicaciones (bookmarks).
- Responder publicaciones.
- Ver contador de vistas.
- Seguir y dejar de seguir usuarios.
- Bloquear usuarios.

### 6.5 Búsqueda y exploración
- Búsqueda de publicaciones y usuarios.
- Hashtags.
- Menciones con `@usuario`.

### 6.6 Notificaciones
- Registro de notificaciones por interacciones (likes, reposts, follows, etc.).

### 6.7 Configuración
- Ajustes de cuenta.
- Ajustes de privacidad.
- Preferencias de notificaciones.
- Tema claro/oscuro.

## 7. Base de datos
La base de datos se implementó en PostgreSQL mediante Supabase. El proyecto cuenta con un esquema relacional de aproximadamente 40 tablas, organizadas por módulos.

### 7.1 Usuarios y cuenta
- `profiles`: información del perfil.
- `user_settings`: configuración del usuario.
- `user_privacy`: privacidad.
- `user_notification_preferences`: preferencias de notificación.
- `user_sessions`: sesiones.
- `user_devices`: dispositivos.
- `user_verifications`: verificación de usuarios.

### 7.2 Publicaciones y contenido
- `tweets`: publicaciones.
- `replies`: respuestas/comentarios.
- `quotes`: citas.
- `tweet_media`: archivos multimedia de tweets.
- `tweet_threads`: hilos.
- `tweet_hashtags`: relación tweet-hashtag.
- `hashtags`: hashtags.
- `trends`: tendencias.
- `tweet_mentions`: menciones.
- `tweet_views`: vistas.

### 7.3 Interacciones
- `likes`: me gusta.
- `retweets`: reposts.
- `bookmarks`: guardados.

### 7.4 Relaciones sociales
- `follows`: seguidores.
- `blocks`: bloqueos.
- `mutes`: silenciados.

### 7.5 Mensajes
- `conversations`: conversaciones.
- `conversation_participants`: participantes.
- `direct_messages`: mensajes.
- `dm_media`: media de mensajes.
- `dm_reactions`: reacciones a mensajes.

### 7.6 Notificaciones
- `notifications`: notificaciones.
- `notification_types`: tipos de notificación.

### 7.7 Módulos adicionales
- `lists`, `list_members`: listas.
- `spaces`, `space_participants`: espacios.
- `tweet_polls`, `poll_options`, `poll_votes`: encuestas.
- `subscriptions`: suscripciones.
- `reports`: reportes.
- `search_history`: historial de búsqueda.

Nota: no todas las tablas están completamente implementadas en la interfaz; algunas forman parte de la estructura preparada para ampliar el sistema.

## 8. Tablas principales usadas por la aplicación
- **`profiles`**: guarda datos del perfil del usuario.
- **`tweets`**: guarda publicaciones.
- **`tweet_media`**: guarda URL y tipo de imagen/video de una publicación.
- **`likes`**: registra likes por usuario y tweet.
- **`retweets`**: registra reposts.
- **`bookmarks`**: registra publicaciones guardadas.
- **`follows`**: registra seguidores y seguidos.
- **`replies`**: registra respuestas a publicaciones.
- **`tweet_views`**: registra vistas.
- **`blocks`**: registra usuarios bloqueados.
- **`notifications`**: registra notificaciones.

## 9. Seguridad
- Las contraseñas son manejadas por Supabase Auth (no se guardan en texto plano).
- Se utilizan políticas RLS (Row Level Security) para controlar acceso a datos.
- Solo la clave pública (`anon/publishable`) se usa en frontend.
- La clave secreta (`service/secret`) no debe exponerse en el cliente.
- El archivo `.env.local` no debe subirse al repositorio.

## 10. Despliegue
- Repositorio: GitHub.
- Hosting: Vercel.
- Backend/Base de datos: Supabase.

Variables de entorno usadas en Vercel:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## 11. Ejecución local
1. Clonar el repositorio.
2. Instalar dependencias:
   ```bash
   npm install
   ```
3. Crear `.env.local` con:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   ```
4. Ejecutar:
   ```bash
   npm run dev
   ```
5. Abrir `http://localhost:3000`.

## 12. Script SQL
El archivo `supabase/policies.sql` contiene políticas RLS, permisos y funciones SQL necesarias para el funcionamiento y seguridad del sistema.

## 13. Diagrama relacional
El diagrama relacional de la base de datos se incluye en PDF dentro de la carpeta del proyecto/documentación de entrega.

## 14. Conclusión
Nidus integra los componentes principales de una red social moderna: autenticación, perfiles, publicaciones, interacciones, almacenamiento multimedia, seguridad por políticas y despliegue en la nube. El proyecto sirve como base funcional y escalable para seguir agregando módulos.
