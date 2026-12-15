class ApiActividades {
    constructor(urlBase = "../api/api_actividades.php") {
        this.urlBase = urlBase;
    }

    async solicitar(metodo, datos = null, query = "") {
        const opciones = {
            method: metodo,
            headers: { "Content-Type": "application/json" }
        };

        if (datos) {
            opciones.body = JSON.stringify(datos);
        }

        const rta = await fetch(this.urlBase + query, opciones);

        if (rta.status === 401) {
            window.location.href = "login.html";
            return null;
        }

        const textoRespuesta = await rta.text();
        let resl;

        try {
            resl = JSON.parse(textoRespuesta);
        } catch {
            console.error("Respuesta cruda del servidor:", textoRespuesta);
            throw new Error("El servidor no devolvió un JSON válido. Revisa la consola.");
        }

        if (!rta.ok || !resl.success) {
            throw new Error(resl.mensaje || resl.message || "Error en la solicitud");
        }

        return resl;
    }
}

class ControladorActividades {
    constructor(api) {
        this.api = api;
        this.esAdmin = false;
        this.actividades = [];
        this.accionesConfiguradas = false;
        this.actividadParticipantesId = null;

        this.listaActividades = document.getElementById("listaActividades");
        this.modalElemento = document.getElementById("modalActividad");
        this.modalBootstrap = this.modalElemento ? new bootstrap.Modal(this.modalElemento) : null;
        this.formActividad = document.getElementById("formActividad");

        this.toastElemento = document.getElementById("toastActividad");
        this.toastBootstrap = this.toastElemento ? new bootstrap.Toast(this.toastElemento) : null;

        this.modalParticipantesElemento = document.getElementById("modalParticipantes");
        this.modalParticipantes = this.modalParticipantesElemento
            ? new bootstrap.Modal(this.modalParticipantesElemento)
            : null;
        this.modalRepartoElemento = document.getElementById("modalRepartoActividad");
        this.modalReparto = this.modalRepartoElemento
            ? new bootstrap.Modal(this.modalRepartoElemento)
            : null;

        this.registrarEventos();
    }

    registrarEventos() {
        this.modalElemento?.addEventListener("hide.bs.modal", () => {
            if (document.activeElement && this.modalElemento.contains(document.activeElement)) {
                document.activeElement.blur();
            }
        });

        this.modalRepartoElemento?.addEventListener("hide.bs.modal", () => {
            if (document.activeElement && this.modalRepartoElemento.contains(document.activeElement)) {
                document.activeElement.blur();
            }
        });

        this.modalParticipantesElemento?.addEventListener("hide.bs.modal", () => {
            if (document.activeElement && this.modalParticipantesElemento.contains(document.activeElement)) {
                document.activeElement.blur();
            }
        });

        document.getElementById("nuevaActividad")?.addEventListener("click", () => this.abrirNuevo());
        this.formActividad?.addEventListener("submit", (e) => this.guardarActividad(e));
        document.getElementById("formParticipante")?.addEventListener("submit", (e) => this.agregarParticipante(e));
    }

    mostrarMensaje(texto, esError = false) {
        const contenedor = document.getElementById("mensajeActividades");
        if (contenedor && this.toastBootstrap && this.toastElemento) {
            contenedor.textContent = texto;
            this.toastElemento.className = `toast align-items-center text-bg-${esError ? "danger" : "success"} border-0`;
            this.toastBootstrap.show();
        }
    }

    crearCelda(texto) {
        const celda = document.createElement("td");
        celda.textContent = texto ?? "";
        return celda;
    }

    crearBoton({ texto = "", html = "", clases = "", titulo = "", deshabilitado = false, onClick = null }) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = clases;
        btn.disabled = deshabilitado;

        if (html) {
            btn.innerHTML = html;
        } else {
            btn.textContent = texto;
        }

        if (titulo) {
            btn.title = titulo;
        }

        if (onClick && !deshabilitado) {
            btn.addEventListener("click", onClick);
        }

        return btn;
    }

    async cargarActividades() {
        try {
            const resultado = await this.api.solicitar("GET");
            if (!resultado) return;

            this.esAdmin = resultado.rol === "admin";
            this.configurarAcciones();
            this.actividades = resultado.actividades || [];
            this.mostrarActividades();
        } catch (error) {
            console.error("Error al cargar las actividades:", error.message);
            this.mostrarMensaje(error.message, true);
        }
    }

    configurarAcciones() {
        if (this.accionesConfiguradas) return;

        document.getElementById("encabezadoAcciones")?.classList.remove("d-none");
        if (this.esAdmin) {
            document.getElementById("nuevaActividad")?.classList.remove("d-none");
        }
        this.accionesConfiguradas = true;
    }

    crearBotonesFila(actividad) {
        if (this.esAdmin) {
            const botones = [
                this.crearBoton({
                    texto: "Ver integrantes",
                    clases: "btn btn-sm btn-outline-light me-2",
                    onClick: () => this.abrirParticipantes(actividad)
                }),
            ];

            if (Number(actividad.totalRecaudado || 0) > 0) {
                botones.push(this.crearBoton({
                    texto: "Ver reparto",
                    clases: "btn btn-sm btn-outline-light me-2",
                    onClick: () => this.abrirReparto(actividad)
                }));
            }

            botones.push(
                this.crearBoton({
                    html: '<i class="bi bi-pencil-square"></i>',
                    clases: "btn btn-sm btn-outline-primary me-2",
                    titulo: "Editar actividad",
                    onClick: () => this.abrirEditar(actividad)
                }),
                this.crearBoton({
                    html: '<i class="bi bi-trash"></i>',
                    clases: "btn btn-sm btn-outline-danger",
                    titulo: "Eliminar actividad",
                    onClick: () => this.eliminarActividad(actividad)
                })
            );
            return botones;
        }

        const yaInscrito = Number(actividad.usuarioInscrito) === 1;
        return [
            this.crearBoton({
                texto: yaInscrito ? "Ya estás dentro" : "Unirme",
                clases: "btn btn-sm btn-outline-light",
                deshabilitado: yaInscrito,
                onClick: (e) => this.unirseActividad(actividad, e.currentTarget)
            })
        ];
    }

    mostrarActividades() {
        this.listaActividades.replaceChildren();

        if (this.actividades.length === 0) {
            const fila = document.createElement("tr");
            const celda = document.createElement("td");
            celda.colSpan = 6;
            celda.className = "text-center py-4 text-muted";
            celda.textContent = "No hay actividades disponibles.";
            fila.append(celda);
            this.listaActividades.append(fila);
            return;
        }

        this.actividades.forEach((actividad) => {
            const fila = document.createElement("tr");
            const totalRecaudado = Number(actividad.totalRecaudado || 0);
            const montoRecaudado = totalRecaudado <= 0
                ? "Pendiente..."
                : totalRecaudado.toLocaleString("es-CO", {
                    style: "currency",
                    currency: "COP"
                });
            const cuotaInscripcion = Number(actividad.cuotaInscripcion || 0);
            const textoCuota = cuotaInscripcion <= 0
                ? "Gratis"
                : cuotaInscripcion.toLocaleString("es-CO", {
                    style: "currency",
                    currency: "COP"
                });

            fila.append(
                this.crearCelda(actividad.nombreActividad),
                this.crearCelda(actividad.fechaEvento),
                this.crearCelda(actividad.municipio),
                this.crearCelda(textoCuota),
                this.crearCelda(montoRecaudado)
            );

            const acciones = document.createElement("td");
            acciones.className = "text-nowrap";
            acciones.append(...this.crearBotonesFila(actividad));

            fila.append(acciones);
            this.listaActividades.append(fila);
        });
    }

    abrirNuevo() {
        this.formActividad.reset();
        document.getElementById("idActividad").value = "";
        document.getElementById("tituloModalActividad").textContent = "Nueva actividad";
        document.getElementById("campoTotalRecaudado").classList.add("d-none");
        document.getElementById("campoCuotaInscripcion").classList.remove("d-none");
        document.getElementById("cuotaInscripcion").value = 0;
        this.modalBootstrap?.show();
    }

    abrirEditar(actividad) {
        this.formActividad.reset();
        document.getElementById("idActividad").value = actividad.idActividad;
        document.getElementById("nombreActividad").value = actividad.nombreActividad;
        document.getElementById("fechaEvento").value = actividad.fechaEvento;
        document.getElementById("municipio").value = actividad.municipio;
        document.getElementById("cuotaInscripcion").value =
            actividad.cuotaInscripcion || 0;

        document.getElementById("campoTotalRecaudado").classList.remove("d-none");
        document.getElementById("totalRecaudado").value = actividad.totalRecaudado || 0;
        document.getElementById("tituloModalActividad").textContent = "Editar actividad";

        this.modalBootstrap?.show();
    }

    async eliminarActividad(actividad) {
        const confirmar = confirm(`¿Estás seguro de eliminar la actividad "${actividad.nombreActividad}"?`);
        if (!confirmar) return;

        try {
            const respuesta = await this.api.solicitar("DELETE", { idActividad: actividad.idActividad });
            this.mostrarMensaje(respuesta.mensaje || "Actividad eliminada con éxito.");
            await this.cargarActividades();
        } catch (error) {
            this.mostrarMensaje(error.message, true);
        }
    }

    async guardarActividad(e) {
        e.preventDefault();

        const id = document.getElementById("idActividad").value;
        const datos = {
            nombreActividad: document.getElementById("nombreActividad").value.trim(),
            fechaEvento: document.getElementById("fechaEvento").value,
            municipio: document.getElementById("municipio").value.trim()
        };

        const metodo = id ? "PUT" : "POST";
        if (id) {
            datos.idActividad = parseInt(id, 10);
            datos.totalRecaudado = parseFloat(document.getElementById("totalRecaudado").value) || 0;
        }
        datos.cuotaInscripcion =
            parseFloat(document.getElementById("cuotaInscripcion").value) || 0;

        try {
            const respuesta = await this.api.solicitar(metodo, datos);
            this.mostrarMensaje(respuesta.mensaje || respuesta.message || "Guardado exitosamente.");
            if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
            }
            this.modalBootstrap?.hide();
            await this.cargarActividades();
        } catch (error) {
            this.mostrarMensaje(error.message, true);
        }
    }

    pintarParticipantes(participantes) {
        const lista = document.getElementById("listaParticipantes");
        const columnaQuitar = document.getElementById("columnaQuitar");

        document.getElementById("formParticipante")?.classList.toggle("d-none", !this.esAdmin);
        columnaQuitar?.classList.toggle("d-none", !this.esAdmin);
        lista.replaceChildren();

        if (!participantes || participantes.length === 0) {
            const fila = document.createElement("tr");
            const celda = document.createElement("td");
            celda.colSpan = this.esAdmin ? 4 : 3;
            celda.className = "text-center";
            celda.textContent = "Nadie se ha inscrito en esta actividad.";
            fila.append(celda);
            lista.append(fila);
            return;
        }

        participantes.forEach((persona) => {
            const fila = document.createElement("tr");
            fila.append(
                this.crearCelda(persona.documento),
                this.crearCelda(persona.nombres),
                this.crearCelda(persona.apellidos)
            );

            if (this.esAdmin) {
                const celda = document.createElement("td");
                const boton = this.crearBoton({
                    texto: "Quitar",
                    clases: "btn btn-sm btn-outline-danger",
                    onClick: () => this.quitarParticipante(persona.idParticipacion)
                });
                celda.append(boton);
                fila.append(celda);
            }

            lista.append(fila);
        });
    }

    async abrirParticipantes(actividad) {
        this.actividadParticipantesId = actividad.idActividad;
        document.getElementById("tituloModalParticipantes").textContent = actividad.nombreActividad;

        try {
            const respuesta = await this.api.solicitar(
                "GET",
                null,
                `?accion=participantes&idActividad=${actividad.idActividad}`
            );
            if (!respuesta) return;

            this.pintarParticipantes(respuesta.participantes);
            this.modalParticipantes?.show();
        } catch (error) {
            this.mostrarMensaje(error.message, true);
        }
    }

    formatearCOP(valor) {
        return Number(valor || 0).toLocaleString("es-CO", {
            style: "currency",
            currency: "COP"
        });
    }

    pintarReparto(reparto) {
        document.getElementById("tituloModalReparto").textContent =
            `Reparto: ${reparto.nombreActividad}`;
        document.getElementById("repartoTotal").textContent =
            this.formatearCOP(reparto.totalRecaudado);
        document.getElementById("repartoClub").textContent =
            this.formatearCOP(reparto.fondoClub);
        document.getElementById("repartoAsociados").textContent =
            this.formatearCOP(reparto.fondoAsociados);
        document.getElementById("repartoParticipantes").textContent =
            String(reparto.participantes);
        document.getElementById("repartoPorAsociado").textContent =
            this.formatearCOP(reparto.gananciaPorAsociado);

        const lista = document.getElementById("listaRepartoAsociados");
        lista.replaceChildren();

        if (!reparto.asociados || reparto.asociados.length === 0) {
            const fila = document.createElement("tr");
            const celda = document.createElement("td");
            celda.colSpan = 4;
            celda.className = "text-center";
            celda.textContent = "No hay asociados inscritos en esta actividad.";
            fila.append(celda);
            lista.append(fila);
            return;
        }

        reparto.asociados.forEach((asociado) => {
            const fila = document.createElement("tr");
            fila.append(
                this.crearCelda(asociado.documento),
                this.crearCelda(asociado.nombres),
                this.crearCelda(asociado.apellidos),
                this.crearCelda(this.formatearCOP(reparto.gananciaPorAsociado))
            );
            lista.append(fila);
        });
    }

    async abrirReparto(actividad) {
        try {
            const respuesta = await this.api.solicitar(
                "GET",
                null,
                `?accion=reparto&idActividad=${actividad.idActividad}`
            );
            if (!respuesta) return;

            this.pintarReparto(respuesta.reparto);
            this.modalReparto?.show();
        } catch (error) {
            this.mostrarMensaje(error.message, true);
        }
    }

    async unirseActividad(actividad, boton) {
        boton.disabled = true;
        try {
            const respuesta = await this.api.solicitar("POST", {
                accion: "participar",
                idActividad: actividad.idActividad
            });
            this.mostrarMensaje(respuesta.mensaje || "Te uniste a la actividad.");
            await this.cargarActividades();
        } catch (error) {
            boton.disabled = false;
            this.mostrarMensaje(error.message, true);
        }
    }

    async agregarParticipante(e) {
        e.preventDefault();
        const inputDoc = document.getElementById("documentoParticipante");
        const documento = inputDoc.value.trim();

        try {
            const respuesta = await this.api.solicitar("POST", {
                accion: "participar",
                idActividad: this.actividadParticipantesId,
                documento
            });
            inputDoc.value = "";
            this.pintarParticipantes(respuesta.participantes);
            this.mostrarMensaje(respuesta.mensaje || "Asociado inscrito.");
        } catch (error) {
            this.mostrarMensaje(error.message, true);
        }
    }

    async quitarParticipante(idParticipacion) {
        try {
            const respuesta = await this.api.solicitar("DELETE", {
                accion: "quitar",
                idParticipacion,
                idActividad: this.actividadParticipantesId
            });
            this.pintarParticipantes(respuesta.participantes);
            this.mostrarMensaje(respuesta.mensaje || "Participación eliminada.");
        } catch (error) {
            this.mostrarMensaje(error.message, true);
        }
    }
}

const appActividades = new ControladorActividades(new ApiActividades());
appActividades.cargarActividades();