<?php
session_start();
header("Content-Type: application/json; charset=UTF-8");

require_once __DIR__ . "/../models/Actividad.php";

function leerDatos()
{
    $datos = json_decode(file_get_contents("php://input"), true);
    if (json_last_error() !== JSON_ERROR_NONE) {
        http_response_code(400);
        throw new Exception("Error al decodificar JSON: " . json_last_error_msg());
    }
    return $datos;
}

function validarActividades(array $datos): array
{
    $nombre = $datos['nombreActividad'] ?? null;
    $fecha = $datos['fechaEvento'] ?? null;
    $municipio = $datos['municipio'] ?? null;
    $cuota = filter_var($datos['cuotaInscripcion'] ?? null, FILTER_VALIDATE_FLOAT);

    if (
        !is_string($nombre) || trim($nombre) === "" || strlen($nombre) > 100
        || !is_string($municipio) || trim($municipio) === "" || strlen($municipio) > 50
        || $cuota === false || $cuota < 0
    ) {
        http_response_code(400);
        throw new Exception("Ingrese un nombre y municipio válidos");
    }

    $f = is_string($fecha) ? DateTime::createFromFormat('Y-m-d', $fecha) : false;
    if (!$f || $f->format('Y-m-d') !== $fecha) {
        http_response_code(400);
        throw new Exception("Ingrese una fecha válida (AAAA-MM-DD)");
    }

    return [
        "nombreActividad" => trim($nombre),
        "fechaEvento"     => $fecha,
        "municipio"       => trim($municipio),
        "cuotaInscripcion" => (float)$cuota
    ];
}

function validarID(int $id): int
{
    $idActividad = filter_var($id, FILTER_VALIDATE_INT, ["options" => ["min_range" => 1]]);
    if ($idActividad === false) {
        http_response_code(400);
        throw new Exception("ID no válido");
    }
    return $idActividad;
}

function idAsociadoAutenticado(): int
{
    $idAsociado = filter_var(
        $_SESSION["idAsociado"] ?? null,
        FILTER_VALIDATE_INT,
        ["options" => ["min_range" => 1]]
    );
    if ($idAsociado === false) {
        http_response_code(403);
        throw new Exception("No se pudo identificar al asociado autenticado");
    }
    return $idAsociado;
}

try {
    if (!isset($_SESSION["email"], $_SESSION["rol"])) {
        http_response_code(401);
        throw new Exception("Inicie sesión para consultar las actividades");
    }

    $metodo = $_SERVER["REQUEST_METHOD"];

    if (!in_array($metodo, ["GET", "POST", "PUT", "DELETE"], true)) {
        http_response_code(405);
        throw new Exception("Método HTTP no permitido");
    }

    if ($metodo !== "GET" && $_SESSION["rol"] !== "admin" && $metodo !== "POST") {
        http_response_code(403);
        throw new Exception("No tienes permisos para realizar esta acción");
    }

    $actividad = new Actividad();
    $resultado = [];

    switch ($metodo) {
        case "GET":
            $accion = $_GET["accion"] ?? "";
            if ($accion === "reparto" || $accion === "participantes") {
                if ($_SESSION["rol"] !== "admin") {
                    http_response_code(403);
                    throw new Exception("No tienes permisos para consultar los integrantes");
                }
                $idActividad = validarID($_GET["idActividad"] ?? null);
                $resultado = ["success" => true, "rol" => $_SESSION["rol"]];
                if ($accion === "reparto") {
                    $resultado["reparto"] = $actividad->reparto($idActividad);
                } else {
                    $resultado["participantes"] = $actividad->obtenerParticipantes($idActividad);
                }
                http_response_code(200);
                break;
            }

            if ($_SESSION["rol"] !== "admin" && $_SESSION["rol"] !== "asociado") {
                http_response_code(403);
                throw new Exception("No tienes permisos para consultar las actividades");
            }
            $resultado = [
                "success"     => true,
                "rol"         => $_SESSION["rol"],
                "actividades" => $actividad->obtenerActividades(
                    $_SESSION["rol"] === "asociado" ? idAsociadoAutenticado() : null
                )
            ];
            http_response_code(200);
            break;

        case "POST":
            $entrada = leerDatos();
            if (($entrada["accion"] ?? "") === "participar") {
                $idActividad = validarID($entrada["idActividad"] ?? null);
                if ($_SESSION["rol"] === "admin") {
                    $documento = trim((string)($entrada["documento"] ?? ""));
                    if (!preg_match('/^\d{5,15}$/', $documento)) {
                        http_response_code(400);
                        throw new Exception("Ingrese una cédula válida");
                    }
                    $participante = $actividad->participar($idActividad, $documento);
                } elseif ($_SESSION["rol"] === "asociado") {
                    $participante = $actividad->participarComoAsociado(
                        $idActividad,
                        idAsociadoAutenticado()
                    );
                } else {
                    http_response_code(403);
                    throw new Exception("No tienes permisos para unirte a la actividad");
                }
                $resultado = [
                    "success"      => true,
                    "mensaje"      => $_SESSION["rol"] === "admin"
                        ? "Asociado inscrito en la actividad."
                        : "Te uniste a la actividad.",
                    "message"      => $_SESSION["rol"] === "admin"
                        ? "Asociado inscrito en la actividad."
                        : "Te uniste a la actividad.",
                    "participante" => $participante
                ];
                if ($_SESSION["rol"] === "admin") {
                    $resultado["participantes"] = $actividad->obtenerParticipantes($idActividad);
                }
                http_response_code(201);
                break;
            }

            if ($_SESSION["rol"] !== "admin") {
                http_response_code(403);
                throw new Exception("No tienes permisos para realizar esta acción");
            }

            $datos = validarActividades($entrada);
            // El recaudo final se registra al cerrar la actividad, no al crearla.
            $datos["totalRecaudado"] = 0;
            $actividad->guardar($datos);
            $resultado = [
                "success" => true,
                "mensaje" => "Actividad creada exitosamente.",
                "message" => "Actividad creada exitosamente."
            ];
            http_response_code(201);
            break;

        case "PUT":
            $datos = leerDatos();
            $datos["idActividad"] = validarID($datos["idActividad"] ?? null);
            $datos = array_merge($datos, validarActividades($datos));

            if (!$actividad->editar($datos)) {
                http_response_code(404);
                throw new Exception("No se encontró la actividad para editar.");
            }
            $resultado = [
                "success" => true,
                "mensaje" => "Actividad actualizada correctamente.",
                "message" => "Actividad actualizada correctamente."
            ];
            break;

        case "DELETE":
            $datos = leerDatos();
            if (($datos["accion"] ?? "") === "quitar") {
                $idParticipacion = validarID($datos["idParticipacion"] ?? null);
                if (!$actividad->quitarParticipacion($idParticipacion)) {
                    http_response_code(404);
                    throw new Exception("No se encontró la participación");
                }
                $resultado = [
                    "success" => true,
                    "mensaje" => "El asociado ya no participa en la actividad.",
                    "message" => "El asociado ya no participa en la actividad."
                ];
                if (!empty($datos["idActividad"])) {
                    $resultado["participantes"] = $actividad->obtenerParticipantes(
                        validarID($datos["idActividad"])
                    );
                }
                break;
            }

            $idActividad = validarID($datos["idActividad"] ?? null);

            if (!$actividad->eliminar($idActividad)) {
                http_response_code(404);
                throw new Exception("No se encontró la actividad para eliminar.");
            }
            $resultado = [
                "success" => true,
                "mensaje" => "Actividad eliminada correctamente.",
                "message" => "Actividad eliminada correctamente."
            ];
            break;
    }
    echo json_encode($resultado);
} catch (PDOException $e) {
    error_log("api_actividades.php: " . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        "success" => false,
        "message" => "Error en la base de datos: " . $e->getMessage(),
        "mensaje" => "Error en la base de datos: " . $e->getMessage()
    ]);
} catch (Throwable $e) {
    if (http_response_code() === 200) {
        http_response_code(500);
    }
    echo json_encode([
        "success" => false,
        "message" => $e->getMessage(),
        "mensaje" => $e->getMessage()
    ]);
}
