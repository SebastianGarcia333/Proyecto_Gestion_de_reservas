// Configuracion de la URL base del backend.
// En desarrollo local usa localhost:8080; en produccion (GitHub Pages) usa Render.
const enMiComputador = ['localhost', '127.0.0.1'].includes(location.hostname);

window.API_URL = enMiComputador
    ? 'http://localhost:8080'
    : 'https://pasion-viajera-backend.onrender.com';
