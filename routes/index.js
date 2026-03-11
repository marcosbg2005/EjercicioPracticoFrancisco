import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Credenciales válidas
const USUARIO_VALIDO = 'admin';
const PASSWORD_VALIDO = '1234';

// --- CARGA DE DATOS GEOJSON ---
const geojsonPath = path.join(__dirname, '../monumentos.geojson');
let todosLosLugares = [];
try {
    const rawData = fs.readFileSync(geojsonPath, 'utf-8');
    const monumentosData = JSON.parse(rawData);
    todosLosLugares = monumentosData.features.map(feature => ({
        id: feature.properties.ID,
        nombre: feature.properties.NOMBRE,
        direccion: feature.properties.DIRECCION || 'Sin dirección',
        descripcion: feature.properties.DESCRIPCION || 'No hay descripción disponible.',
        lng: feature.geometry.coordinates[0],
        lat: feature.geometry.coordinates[1]
    }));
} catch (error) {
    console.error("Error cargando el GeoJSON:", error);
}

// --- RUTAS ---

// 1. PÁGINA PRINCIPAL (mapa + lista)
router.get('/', (req, res) => {
    res.render('index', {
        title: 'Monumentos de Málaga',
        lugares: todosLosLugares
    });
});

// 2. LOGIN (POST)
router.post('/login', (req, res) => {
    const { usuario, password } = req.body;
    if (usuario === USUARIO_VALIDO && password === PASSWORD_VALIDO) {
        req.session.loggedIn = true;
        req.session.usuario = usuario;
        req.session.favoritos = req.session.favoritos || [];
        res.json({ success: true, usuario });
    } else {
        res.status(401).json({ success: false, message: 'Usuario o contraseña incorrectos' });
    }
});

// 3. LOGOUT (POST)
router.post('/logout', (req, res) => {
    req.session.destroy(() => {
        res.json({ success: true });
    });
});

// 4. API - Cargar más monumentos (CSR)
router.get('/api/monumentos', (req, res) => {
    const restoLugares = todosLosLugares.slice(5);
    res.json(restoLugares);
});

// 5. API - Obtener favoritos (requiere login)
router.get('/api/favoritos', (req, res) => {
    if (!req.session.loggedIn) {
        return res.status(401).json({ error: 'No autenticado' });
    }
    res.json(req.session.favoritos || []);
});

// 6. API - Añadir favorito (requiere login)
router.post('/api/favoritos', (req, res) => {
    if (!req.session.loggedIn) {
        return res.status(401).json({ error: 'No autenticado' });
    }
    const { id } = req.body;
    if (!req.session.favoritos) req.session.favoritos = [];
    if (!req.session.favoritos.includes(id)) {
        req.session.favoritos.push(id);
    }
    res.json({ success: true, favoritos: req.session.favoritos });
});

// 7. API - Eliminar favorito (requiere login)
router.delete('/api/favoritos/:id', (req, res) => {
    if (!req.session.loggedIn) {
        return res.status(401).json({ error: 'No autenticado' });
    }
    const idParam = parseInt(req.params.id);
    req.session.favoritos = (req.session.favoritos || []).filter(f => f !== idParam);
    res.json({ success: true, favoritos: req.session.favoritos });
});

// 8. DETALLE DEL MONUMENTO
router.get('/monumento/:id', (req, res) => {
    const idBuscado = parseInt(req.params.id);
    const lugarEncontrado = todosLosLugares.find(l => l.id === idBuscado);
    if (lugarEncontrado) {
        res.render('detalle', {
            title: 'Monumentos de Málaga',
            lugar: lugarEncontrado
        });
    } else {
        res.status(404).send('Monumento no encontrado');
    }
});

export default router;
