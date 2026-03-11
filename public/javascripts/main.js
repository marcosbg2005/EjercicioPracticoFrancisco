// public/javascripts/main.js

document.addEventListener('DOMContentLoaded', function () {

    // ============================================================
    // 1. MAPA LEAFLET  (posición restaurada desde localStorage)
    // ============================================================
    const LS_KEY = 'mapa_malaga_pos';
    const posGuardada = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    const centroInicial = posGuardada ? [posGuardada.lat, posGuardada.lng] : [36.7213, -4.4216];
    const zoomInicial   = posGuardada ? posGuardada.zoom : 14;

    const map = L.map('map').setView(centroInicial, zoomInicial);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    // Guardar posición en localStorage cada vez que el usuario mueve/hace zoom en el mapa
    map.on('moveend zoomend', () => {
        const centro = map.getCenter();
        localStorage.setItem(LS_KEY, JSON.stringify({
            lat:  centro.lat,
            lng:  centro.lng,
            zoom: map.getZoom()
        }));
    });

    // ============================================================
    // 2. FAVORITOS (estado local sincronizado con el servidor)
    // ============================================================
    let favoritosSet = new Set(); // IDs numéricos

    async function cargarFavoritos() {
        if (!loggedIn) return;
        try {
            const res = await fetch('/api/favoritos');
            if (res.ok) {
                const data = await res.json();
                favoritosSet = new Set(data.map(Number));
                actualizarEstrellas();
            }
        } catch (e) { console.error('Error cargando favoritos:', e); }
    }

    async function toggleFavorito(id) {
        const idNum = Number(id);
        if (favoritosSet.has(idNum)) {
            // Quitar favorito
            const res = await fetch(`/api/favoritos/${idNum}`, { method: 'DELETE' });
            if (res.ok) {
                favoritosSet.delete(idNum);
                actualizarEstrellas();
            }
        } else {
            // Añadir favorito
            const res = await fetch('/api/favoritos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: idNum })
            });
            if (res.ok) {
                favoritosSet.add(idNum);
                actualizarEstrellas();
            }
        }
    }

    function actualizarEstrellas() {
        document.querySelectorAll('.btn-fav').forEach(btn => {
            const id = Number(btn.dataset.id);
            if (favoritosSet.has(id)) {
                btn.textContent = '★';
                btn.classList.add('fav-active');
                btn.title = 'Quitar de favoritos';
            } else {
                btn.textContent = '☆';
                btn.classList.remove('fav-active');
                btn.title = 'Añadir a favoritos';
            }
        });
    }

    // ============================================================
    // 3. MARCADORES EN EL MAPA
    // ============================================================
    const markersMap = {};

    function agregarMarcador(lugar) {
        const marker = L.marker([lugar.lat, lugar.lng]).addTo(map);
        marker.on('click', () => mostrarInfoMonumento(lugar));
        markersMap[lugar.id] = marker;
    }

    function mostrarInfoMonumento(lugar) {
        Swal.fire({
            title: lugar.nombre,
            html: `<p><strong>Dirección:</strong> ${lugar.direccion}</p>
                   <p style="margin-top:10px; text-align:justify;">${lugar.descripcion}</p>`,
            icon: 'info',
            confirmButtonText: 'OK',
            confirmButtonColor: '#6c63ff',
            customClass: { popup: 'swal-wide' }
        });
    }

    // ============================================================
    // 4. LISTA DE MONUMENTOS — añadir item al sidebar
    // ============================================================
    function crearItemMonumento(lugar) {
        const div = document.createElement('div');
        div.className = 'monument-item d-flex align-items-center justify-content-between px-3 py-2 border-bottom';
        div.dataset.id = lugar.id;
        div.dataset.lat = lugar.lat;
        div.dataset.lng = lugar.lng;
        div.dataset.nombre = lugar.nombre;
        div.dataset.descripcion = lugar.descripcion;
        div.dataset.direccion = lugar.direccion;

        const info = document.createElement('div');
        info.className = 'monument-info overflow-hidden';
        info.innerHTML = `<div class="fw-semibold text-truncate">${lugar.nombre}</div>
                          <div class="text-muted small text-uppercase text-truncate">${lugar.direccion}</div>`;
        div.appendChild(info);

        if (loggedIn) {
            const btnFav = document.createElement('button');
            btnFav.className = 'btn-fav ms-2';
            btnFav.dataset.id = lugar.id;
            btnFav.textContent = favoritosSet.has(Number(lugar.id)) ? '★' : '☆';
            btnFav.classList.toggle('fav-active', favoritosSet.has(Number(lugar.id)));
            btnFav.title = favoritosSet.has(Number(lugar.id)) ? 'Quitar de favoritos' : 'Añadir a favoritos';
            btnFav.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleFavorito(lugar.id);
            });
            div.appendChild(btnFav);
        }

        div.addEventListener('click', () => {
            map.setView([lugar.lat, lugar.lng], 16);
            if (markersMap[lugar.id]) markersMap[lugar.id].openPopup();
            mostrarInfoMonumento(lugar);
        });

        return div;
    }

    // ============================================================
    // 5. PROCESAR DATOS SSR INICIALES
    // ============================================================
    const lista = document.getElementById('lista-monumentos');

    // Vaciar el HTML del servidor y reconstruir con JS para poder añadir eventos
    lista.innerHTML = '';
    lugaresSSR.forEach(lugar => {
        lista.appendChild(crearItemMonumento(lugar));
        agregarMarcador(lugar);
    });

    // Centrar mapa en el primer elemento
    if (lugaresSSR.length > 0) {
        map.setView([lugaresSSR[0].lat, lugaresSSR[0].lng], 14);
    }

    // Cargar favoritos del servidor si está logueado
    cargarFavoritos();

    // ============================================================
    // 7. MODAL LOGIN (Bootstrap Modal API)
    // ============================================================
    const modalLoginEl = document.getElementById('modal-login');
    const bsModalLogin = modalLoginEl ? new bootstrap.Modal(modalLoginEl) : null;
    const btnOpenLogin = document.getElementById('btn-open-login');
    const btnEntrar = document.getElementById('btn-entrar');
    const loginError = document.getElementById('login-error');

    btnOpenLogin?.addEventListener('click', () => {
        loginError?.classList.add('d-none');
        bsModalLogin?.show();
    });

    // Submit login con Enter
    document.getElementById('input-password')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') btnEntrar?.click();
    });

    btnEntrar?.addEventListener('click', async () => {
        const usuario = document.getElementById('input-usuario')?.value.trim();
        const password = document.getElementById('input-password')?.value;

        if (!usuario || !password) {
            if (loginError) { loginError.textContent = 'Rellena todos los campos'; loginError.classList.remove('d-none'); }
            return;
        }

        try {
            const res = await fetch('/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ usuario, password })
            });

            if (res.ok) {
                bsModalLogin?.hide();
                window.location.reload();
            } else {
                if (loginError) { loginError.textContent = 'Usuario o contraseña incorrectos'; loginError.classList.remove('d-none'); }
            }
        } catch (err) {
            console.error('Error en login:', err);
        }
    });

    // ============================================================
    // 8. BOTÓN CERRAR SESIÓN
    // ============================================================
    const btnLogout = document.getElementById('btn-logout');
    btnLogout?.addEventListener('click', async () => {
        try {
            await fetch('/logout', { method: 'POST' });
            window.location.reload();
        } catch (err) {
            console.error('Error en logout:', err);
        }
    });

});
