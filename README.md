# SEOpardy — Posiciona tu respuesta antes que los demás.

Juego de Jeopardy por equipos para clase (**Inbound Marketing y SEO · Maestría en Marketing Digital**), con formato de torneo para 8 equipos en 3 rondas, panel de moderador, pantalla de exhibición (Zoom), buzzer por equipo con rotación de turnos, desempates y Apuesta Final.

## Las 3 pantallas

| Ruta | Quién la usa | Qué hace |
|---|---|---|
| `/exhibicion` | Se comparte por Zoom | Portada SEOpardy, tablero 6×5, pregunta con opciones, explicación tras revelar, marcador de la ronda, Apuesta Final, sonidos. **Nunca muestra la respuesta antes de tiempo.** |
| `/control` | El profesor (privada, con contraseña) | Revelar casillas, habilitar buzzer, marcar ✅/❌ (y rebote a mitad de valor), Doble o nada, lanzar desempates, gestionar grupos y finalistas, Apuesta Final y reiniciar. |
| `/equipo` | Cada estudiante en su celular | Unirse a un equipo (hasta 8 equipos en 2 grupos), botón de buzzer (rota entre integrantes), envío secreto de apuesta/respuesta en la Apuesta Final. |

## Configuración (proyecto independiente)

### 1. Supabase (proyecto separado)
1. Crea un proyecto nuevo en [supabase.com](https://supabase.com).
2. En **SQL Editor**, pega todo el contenido de `supabase/schema.sql` y ejecuta (**Run**).
3. En **Settings → API** copia: `Project URL`, `anon public key` y `service_role key`.

### 2. Variables de entorno
Copia `.env.local.example` como `.env.local` y llena los valores. Para probar local:

```bash
npm install
npm run dev
```

Abre http://localhost:3000

### 3. GitHub y Vercel (misma cuenta, proyecto separado)
1. Sube esta carpeta a un **nuevo** repositorio de GitHub (privado recomendado).
2. En [vercel.com](https://vercel.com) → **Add New Project** → importa el nuevo repositorio.
3. En **Environment Variables** agrega las 4 variables de `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ADMIN_PASSWORD`
4. Deploy.

## Dinámica del torneo (8 equipos en 3 rondas)

1. **Registro (`/equipo`)**: entran hasta 8 equipos. Los primeros 4 quedan en **Grupo 1 (Ronda 1)** y los siguientes 4 en **Grupo 2 (Ronda 2)** (el moderador puede reasignar grupos en `/control`).
2. **Ronda 1 (Grupo 1)**: tablero de 6 categorías × 5 valores (`100–500`), 2 casillas *Doble o nada*. Al terminar, avanzan los **2 mejores** equipos.
3. **Ronda 2 (Grupo 2)**: tablero nuevo (`100–500`), 2 *Doble o nada*. Al terminar, avanzan los **2 mejores** equipos.
4. **Ronda 3 (Gran Final)**: juegan los **4 finalistas**, empezando todos en **0 puntos**, con tablero de valores dobles (`200–1000`), 2 *Doble o nada* y cierre con la **Apuesta Final**.
5. **Desempates**: cada ronda cuenta con 2 preguntas de desempate en `/control` que no alteran el marcador de puntos.
