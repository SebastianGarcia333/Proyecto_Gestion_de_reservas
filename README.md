# Gestión de reservas — Agencia de viajes Pasión Viajera

## Integrantes
- Jonathan David Lozano Calderón
- Alexis Rodriguez Betancur
- Juan Sebastian Garcia Gonzalez
- Luis Stevan Quijano Perilla
- Jimmy Andrés Peralta Gordillo

## Deploy
- **Sitio web (GitHub Pages):** https://sebastiangarcia333.github.io/Proyecto_Gestion_de_reservas/
- **Panel Administrador (CRUD):** https://sebastiangarcia333.github.io/Proyecto_Gestion_de_reservas/HTML/CRUD.html *(requiere iniciar sesión con rol `Administrador`)*
- **Backend API (Render):** https://pasion-viajera-backend.onrender.com
- **Documentación Swagger:** https://pasion-viajera-backend.onrender.com/swagger-ui.html
- **Repositorio Backend:** https://github.com/Jonathan-DLC/pasion-viajera-backend

## Conexión Frontend + Backend (`fetch`)
La configuración de la API vive en `JS/config.js` (usa `http://localhost:8080` en local y `https://pasion-viajera-backend.onrender.com` en producción) y el cliente HTTP con manejo de JWT en `JS/api.js`:

- **Registro de usuario (`JS/registro.js`):** `POST /api/registro`
- **Inicio de sesión y perfil (`JS/login.js`, `JS/sesion.js`):** `POST /api/login` y `GET /api/cuenta` (Bearer JWT)
- **Catálogo de paquetes y destinos (`JS/catalogo.js`, `JS/inicio.js`):** `GET /api/paquetes` y `GET /api/destinos`
- **Panel Administrador CRUD (`JS/crud.js`, `HTML/CRUD.html`):** `GET`, `POST`, `PUT` y `DELETE` sobre `/api/destinos` y `/api/paquetes`; gestión de reservas con `GET /api/reservas/todas`, `PATCH /api/reservas/{id}/confirmar` y `PATCH /api/reservas/{id}/cancelar` (requiere rol `Administrador`)
- **Reservas de clientes (`JS/carrito.js`, `HTML/reservas.html`):** `POST /api/reservas`, `GET /api/reservas` y `PATCH /api/reservas/{id}/cancelar` (con devolución automática de cupos)
- **Contacto (`HTML/contactenos.html`):** `POST /api/contacto`
