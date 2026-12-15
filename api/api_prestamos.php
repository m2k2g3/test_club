<?php
session_start();
header("Content-Type: application/json; charset=UTF-8");

require_once __DIR__ . "/../models/Prestamo.php";

function leerDatos(): array
{
    $datos = json_decode(file_get_contents("php://input"), true);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($datos)) {
        http_response_code(400);
        throw new Exception("Error al decodificar JSON: " . json_last_error_msg());
    }
    return $datos;
}

function exigirSesion(): string
{
    if (!isset($_SESSION["email"], $_SESSION["rol"])) {
        http_response_code(401);
        throw new Exception("Inicie sesión para consultar los préstamos");
    }
    return (string)$_SESSION["rol"];
}

try {
    $rol = exigirSesion();
    $metodo = $_SERVER["REQUEST_METHOD"];
    if (!in_array($metodo, ["GET", "POST"], true)) {
        http_response_code(405);
        throw new Exception("Método HTTP no permitido");
    }

    $prestamo = new Prestamo();

    if ($metodo === "GET") {
        $idAsociadoSesion = (int)($_SESSION["idAsociado"] ?? 0);
        $identificador = trim((string)(
            $_GET["identificador"] ?? $_GET["documento"] ?? ""
        ));
        if ($identificador !== "") {
            if (
                $rol !== "admin"
                && $identificador !== (string)($_SESSION["documento"] ?? "")
                && $identificador !== (string)($_SESSION["email"] ?? "")
            ) {
                http_response_code(403);
                throw new Exception("Solo puedes consultar tus propios préstamos");
            }
            if (
                !preg_match('/^\d{5,15}$/', $identificador)
                && !filter_var($identificador, FILTER_VALIDATE_EMAIL)
            ) {
                http_response_code(400);
                throw new Exception("Ingrese una cédula o correo válido");
            }
            $asociado = $prestamo->buscarAsociadoPorIdentificador($identificador);
            if (!$asociado) {
                http_response_code(404);
                throw new Exception("No hay un asociado con esa cédula o correo");
            }
            echo json_encode(["success" => true, "asociado" => $asociado]);
            return;
        }

        $idAsociado = $rol === "admin" ? null : $idAsociadoSesion;
        if ($idAsociado === null || $idAsociado > 0) {
            echo json_encode(["success" => true, "prestamos" => $prestamo->listar($idAsociado)]);
            return;
        }
        http_response_code(403);
        throw new Exception("No se pudo identificar al asociado");
    }

    if ($rol !== "admin") {
        http_response_code(403);
        throw new Exception("No tienes permisos para registrar préstamos");
    }

    if ($metodo !== "POST") {
        http_response_code(405);
        throw new Exception("Método HTTP no permitido");
    }

    $datos = leerDatos();
    $idSolicitud = filter_var(
        $datos["idSolicitud"] ?? null,
        FILTER_VALIDATE_INT,
        ["options" => ["min_range" => 1]]
    );
    if (($datos["idSolicitud"] ?? null) !== null && $idSolicitud === false) {
        http_response_code(400);
        throw new Exception("ID de solicitud no válido");
    }
    $documento = trim((string)($datos["documento"] ?? ""));
    if (!preg_match('/^\d{5,15}$/', $documento)) {
        http_response_code(400);
        throw new Exception("Ingrese la cédula del asociado");
    }

    $asociado = $prestamo->buscarAsociadoPorDocumento($documento);
    if (!$asociado) {
        http_response_code(404);
        throw new Exception("No hay un asociado con esa cédula");
    }

    $valor = filter_var($datos["valorPrestamo"] ?? null, FILTER_VALIDATE_FLOAT);
    $tasa = filter_var($datos["tasaInteres"] ?? null, FILTER_VALIDATE_FLOAT);
    $cuotas = filter_var($datos["numeroCuotas"] ?? null, FILTER_VALIDATE_INT);
    $fecha = is_string($datos["fechaPrestamo"] ?? null) ? $datos["fechaPrestamo"] : "";
    $fechaObj = DateTime::createFromFormat("!Y-m-d", $fecha);

    if ($valor === false || $tasa === false || $cuotas === false || !$fechaObj || $fechaObj->format("Y-m-d") !== $fecha) {
        http_response_code(400);
        throw new Exception("Ingrese valor, tasa, número de cuotas y fecha del préstamo");
    }

    $idPrestamo = $idSolicitud !== false && $idSolicitud !== null
        ? $prestamo->crearDesdeSolicitud(
            (int)$asociado["idAsociado"],
            (float)$valor,
            (float)$tasa,
            (int)$cuotas,
            $fecha,
            (int)$idSolicitud
        )
        : $prestamo->crear(
            (int)$asociado["idAsociado"],
            (float)$valor,
            (float)$tasa,
            (int)$cuotas,
            $fecha
        );
    http_response_code(201);
    echo json_encode([
        "success"    => true,
        "idPrestamo" => $idPrestamo,
        "mensaje"    => "Préstamo registrado con el código " . $idPrestamo . ".",
        "message"    => "Préstamo registrado con el código " . $idPrestamo . "."
    ]);
} catch (DomainException $e) {
    http_response_code(409);
    echo json_encode([
        "success" => false,
        "message" => $e->getMessage(),
        "mensaje" => $e->getMessage()
    ]);
} catch (PDOException $e) {
    error_log("api_prestamos.php: " . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        "success" => false,
        "message" => "Error en la base de datos",
        "mensaje" => "Error en la base de datos"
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
