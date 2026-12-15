const API_URL = "../api/api_prestamos.php";
const dialogPrestamo = document.getElementById("dialogPrestamo");
const form = document.getElementById("formPrestamoDialog");
const inputBuscar = document.getElementById("buscarAsociado");
const selectPrestamoDialog = document.getElementById("seleccionPrestamo");
const inputDoc = document.getElementById("docSolicitante");
const inputValor = document.getElementById("valorPrestamo");
const inputTasa = document.getElementById("tasaInteres");
const inputCuotas = document.getElementById("numeroCuotas");
const inputFecha = document.getElementById("fechaPrestamo");
const esAdmin = (localStorage.getItem("rol") || "").toLowerCase() === "admin";

if (!esAdmin) {
    document.getElementById("btnAbrirDialogPrestamo")?.classList.add("d-none");
}

let listaPrestamos = [];

async function leerJson(respuesta) {
    const texto = await respuesta.text();
    try {
        return JSON.parse(texto);
    } catch {
        throw new Error("El servidor no devolvió una respuesta válida");
    }
}

function establecerFechaHoy() {
    const hoy = new Date();
    hoy.setMinutes(hoy.getMinutes() - hoy.getTimezoneOffset());
    inputFecha.value = hoy.toISOString().split("T")[0];
}

function renderizarLista(filtro = "") {
    const q = filtro.trim().toLowerCase();
    const filtrados = listaPrestamos.filter((item) => {
        const nombreCompleto = `${item.nombres || ""} ${item.apellidos || ""}`.toLowerCase();
        const doc = String(item.documento || "").toLowerCase();
        const id = String(item.idPrestamo || "").toLowerCase();
        return !q || nombreCompleto.includes(q) || doc.includes(q) || id.includes(q);
    });

    selectPrestamoDialog.innerHTML = "";
    const optInicial = document.createElement("option");
    optInicial.value = "";
    optInicial.disabled = true;
    optInicial.selected = true;
    optInicial.textContent = filtrados.length
        ? "Seleccione el préstamo o asociado"
        : "Sin coincidencias en préstamos";
    selectPrestamoDialog.appendChild(optInicial);

    for (const p of filtrados) {
        const opt = document.createElement("option");
        opt.value = String(p.idPrestamo);
        opt.dataset.documento = p.documento;
        opt.dataset.tasa = p.tasaInteres;
        opt.dataset.cuotas = p.numeroCuotas;
        opt.dataset.valor = p.valorPrestamo;
        const montoFormateado = Number(p.valorPrestamo || 0).toLocaleString("es-CO");
        opt.textContent = `${p.documento} - ${p.nombres} ${p.apellidos} · #${p.idPrestamo} ($${montoFormateado})`;
        selectPrestamoDialog.appendChild(opt);
    }
}

async function cargarPrestamos() {
    try {
        const resp = await fetch(API_URL);
        if (resp.status === 401) {
            window.location.href = "login.html";
            return;
        }
        const data = await leerJson(resp);
        if (!resp.ok || !data.success) {
            throw new Error(data.mensaje || data.message || "No se pudieron cargar los préstamos");
        }
        listaPrestamos = Array.isArray(data.prestamos) ? data.prestamos : [];
        renderizarLista(inputBuscar.value);
    } catch (err) {
        console.error(err);
    }
}

async function consultarPorDocumento(doc) {
    const limpio = doc.trim();
    if (!/^\d{5,15}$/.test(limpio)) return;

    try {
        const resp = await fetch(`${API_URL}?documento=${encodeURIComponent(limpio)}`);
        if (resp.status === 401) {
            window.location.href = "login.html";
            return;
        }
        const data = await leerJson(resp);
        if (!resp.ok || !data.success || !data.asociado) return;

        inputDoc.value = data.asociado.documento;
        const cupo = Number(data.asociado.cupoDisponible || 0).toLocaleString("es-CO");
        alert(
            `${data.asociado.nombres} ${data.asociado.apellidos} tiene ${data.asociado.prestamosActuales} préstamo(s). ` +
            `Cupo disponible: $ ${cupo}`
        );
    } catch (err) {
        console.error(err);
    }
}

async function abrirDialog() {
    establecerFechaHoy();
    await cargarPrestamos();
    dialogPrestamo.showModal();
}

document.getElementById("btnAbrirDialogPrestamo")?.addEventListener("click", abrirDialog);
document.getElementById("btnCerrarDialog")?.addEventListener("click", () => dialogPrestamo.close());
document.getElementById("btnCancelarDialog")?.addEventListener("click", () => dialogPrestamo.close());

dialogPrestamo?.addEventListener("click", (e) => {
    if (e.target === dialogPrestamo) dialogPrestamo.close();
});

inputBuscar?.addEventListener("input", (e) => {
    renderizarLista(e.target.value);
});

inputBuscar?.addEventListener("change", (e) => {
    consultarPorDocumento(e.target.value);
});

inputDoc?.addEventListener("change", (e) => {
    consultarPorDocumento(e.target.value);
});

selectPrestamoDialog?.addEventListener("change", (e) => {
    const opt = e.target.selectedOptions[0];
    if (!opt) return;
    if (opt.dataset.documento) inputDoc.value = opt.dataset.documento;
    if (opt.dataset.tasa !== undefined) inputTasa.value = opt.dataset.tasa;
    if (opt.dataset.cuotas !== undefined) inputCuotas.value = opt.dataset.cuotas;
});

form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const boton = document.getElementById("btnGuardarPrestamo");
    if (boton) boton.disabled = true;

    const payload = {
        documento: inputDoc.value.trim(),
        valorPrestamo: inputValor.value,
        tasaInteres: inputTasa.value,
        numeroCuotas: inputCuotas.value,
        fechaPrestamo: inputFecha.value
    };

    try {
        const resp = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        if (resp.status === 401) {
            window.location.href = "login.html";
            return;
        }
        const data = await leerJson(resp);
        if (!resp.ok || !data.success) {
            throw new Error(data.mensaje || data.message || "No se pudo registrar el préstamo");
        }
        alert(data.mensaje || `Préstamo registrado con el código ${data.idPrestamo}.`);
        await cargarPrestamos();
        window.dispatchEvent(new Event("prestamos:actualizados"));
        dialogPrestamo.close();
    } catch (err) {
        alert(err.message);
    } finally {
        if (boton) boton.disabled = false;
    }
    });