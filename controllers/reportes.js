const CONSULTAS = [
    { id: 1, titulo: "1. Todos los datos de los asociados" },
    { id: 2, titulo: "2. Datos de las mujeres del club" },
    { id: 3, titulo: "3. Cantidad de préstamos realizados" },
    { id: 4, titulo: "4. Fecha, valor, nombres y apellidos de todos los préstamos" },
    { id: 5, titulo: "5. Préstamos en un rango de fechas", filtros: ["fechaInicio", "fechaFin"] },
    { id: 6, titulo: "6. Asociados con residencia en Sogamoso" },
    { id: 7, titulo: "7. Préstamos de un asociado por cédula", filtros: ["cedula"] },
    { id: 8, titulo: "8. Total pagado por un asociado por cédula", filtros: ["cedula"] },
    { id: 9, titulo: "9. Cantidad de actividades en 2018" },
    { id: 10, titulo: "10. Fecha, nombre y total recaudado de las actividades" },
    { id: 11, titulo: "11. Actividades en las que participó un asociado por cédula", filtros: ["cedula"] },
    { id: 12, titulo: "12. Cuotas pagadas de un préstamo por código", filtros: ["idPrestamo"] },
    { id: 13, titulo: "13. Actividades realizadas en Paipa" },
    { id: 14, titulo: "14. Asociados que participaron en una actividad por nombre", filtros: ["nombreActividad"] }
];

const ETIQUETAS = {
    idAsociado: "ID",
    documento: "Documento",
    nombres: "Nombres",
    apellidos: "Apellidos",
    fechaNacimiento: "Fecha de nacimiento",
    genero: "Género",
    direccionResidencia: "Dirección",
    ciudad: "Ciudad",
    telefono: "Teléfono",
    email: "Correo",
    rol: "Rol",
    totalPrestamos: "Total de préstamos",
    fechaPrestamo: "Fecha del préstamo",
    valorPrestamo: "Valor del préstamo",
    tasaInteres: "Tasa de interés",
    numeroCuotas: "Número de cuotas",
    idPrestamo: "Código del préstamo",
    totalPagado: "Total pagado",
    totalActividades2018: "Actividades en 2018",
    fechaEvento: "Fecha del evento",
    nombreActividad: "Actividad",
    totalRecaudado: "Total recaudado",
    totalActividades: "Actividades",
    idPago: "Recibo",
    valorCuota: "Valor de la cuota",
    fechaPago: "Fecha de pago",
    idActividad: "Código",
    municipio: "Municipio"
};

const CAMPOS_DINERO = ["valorPrestamo", "totalPagado", "totalRecaudado", "valorCuota"];

const selectConsulta = document.getElementById("consulta");
const filtros = document.getElementById("filtros");
const mensaje = document.getElementById("mensajeReporte");

CONSULTAS.forEach((consulta) => {
    const opcion = document.createElement("option");
    opcion.value = String(consulta.id);
    opcion.textContent = consulta.titulo;
    selectConsulta.append(opcion);
});

function crearFiltro(nombre) {
    const grupo = document.createElement("div");
    const etiqueta = document.createElement("label");
    etiqueta.className = "form-label";
    etiqueta.htmlFor = nombre;
    const campo = document.createElement("input");
    campo.className = "form-control";
    campo.id = nombre;
    campo.name = nombre;
    campo.required = true;

    if (nombre === "fechaInicio" || nombre === "fechaFin") {
        etiqueta.textContent = nombre === "fechaInicio" ? "Fecha inicial" : "Fecha final";
        campo.type = "date";
    } else if (nombre === "cedula") {
        etiqueta.textContent = "Cédula";
        campo.inputMode = "numeric";
        campo.maxLength = 15;
    } else if (nombre === "idPrestamo") {
        etiqueta.textContent = "Código del préstamo";
        campo.type = "number";
        campo.min = "1";
    } else {
        etiqueta.textContent = "Nombre de la actividad";
        campo.maxLength = 100;
    }

    grupo.append(etiqueta, campo);
    return grupo;
}

function pintarFiltros() {
    const consulta = CONSULTAS.find((item) => item.id === Number(selectConsulta.value));
    filtros.replaceChildren();
    (consulta?.filtros || []).forEach((nombre) => filtros.append(crearFiltro(nombre)));
}

selectConsulta.addEventListener("change", pintarFiltros);
pintarFiltros();

function textoCelda(clave, valor) {
    if (valor === null || valor === undefined) return "";
    if (CAMPOS_DINERO.includes(clave)) {
        return Number(valor).toLocaleString("es-CO", { style: "currency", currency: "COP" });
    }
    return String(valor);
}

function pintarTabla(filas) {
    const encabezado = document.getElementById("encabezadoReporte");
    const cuerpo = document.getElementById("cuerpoReporte");
    encabezado.replaceChildren();
    cuerpo.replaceChildren();

    if (!filas.length) {
        const fila = document.createElement("tr");
        const celda = document.createElement("td");
        celda.className = "cargando-fila";
        celda.textContent = "La consulta no devolvió registros.";
        fila.append(celda);
        cuerpo.append(fila);
        mensaje.textContent = "0 registros.";
        return;
    }

    const columnas = Object.keys(filas[0]);
    const filaEncabezado = document.createElement("tr");
    columnas.forEach((columna) => {
        const th = document.createElement("th");
        th.textContent = ETIQUETAS[columna] || columna;
        filaEncabezado.append(th);
    });
    encabezado.append(filaEncabezado);

    filas.forEach((filaDatos) => {
        const fila = document.createElement("tr");
        columnas.forEach((columna) => {
            const celda = document.createElement("td");
            celda.textContent = textoCelda(columna, filaDatos[columna]);
            fila.append(celda);
        });
        cuerpo.append(fila);
    });

    mensaje.textContent = `${filas.length} registro(s).`;
}

document.getElementById("formReporte").addEventListener("submit", async (e) => {
    e.preventDefault();
    const parametros = new URLSearchParams({ consulta: selectConsulta.value });
    filtros.querySelectorAll("input").forEach((campo) => parametros.set(campo.name, campo.value.trim()));
    mensaje.textContent = "Consultando...";

    try {
        const respuesta = await fetch(`../api/api_reportes.php?${parametros.toString()}`);
        if (respuesta.status === 401) {
            window.location.href = "login.html";
            return;
        }
        const resultado = await respuesta.json();
        if (!respuesta.ok || !resultado.success) {
            throw new Error(resultado.mensaje || resultado.message || "No se pudo consultar");
        }
        pintarTabla(resultado.filas || []);
    } catch (error) {
        mensaje.textContent = error.message;
    }
});
