<?php
session_start();
header("Content-Type: application/json; charset=UTF-8");

require_once __DIR__ . "/../models/SolicitudPrestamo.php";

function leerDatosSolicitud(): array
{
    $datos = json_decode(file_get_contents("php://input"), true);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($datos)) {
        http_response_code(400);
        throw new Exception("Error al decodificar JSON: " . json_last_error_msg());
    }
    return $datos;
}

try {
    if (!isset($_SESSION["email"], $_SESSION["rol"])) {
        http_response_code(401);
        throw new Exception("Inicie sesión para gestionar solicitudes");
    }

    $metodo = $_SERVER["REQUEST_METHOD"];
    if (!in_array($metodo, ["GET", "POST"], true)) {
        http_response_code(405);
        throw new Exception("Método HTTP no permitido");
    }

    $solicitud = new SolicitudPrestamo();
    $rol = (string)$_SESSION["rol"];

    if ($metodo === "GET") {
        $idAsociado = $rol === "admin" ? null : (int)($_SESSION["idAsociado"] ?? 0);
        if ($idAsociado !== null && $idAsociado <= 0) {
            http_response_code(403);
            throw new Exception("No se pudo identificar al asociado");
        }
        echo json_encode([
            "success"     => true,
            "solicitudes" => $solicitud->listar($idAsociado)
        ]);
        return;
    }

    if ($rol !== "asociado") {
        http_response_code(403);
        throw new Exception("Solo un asociado puede crear una solicitud");
    }

    $datos = leerDatosSolicitud();
    $valor = filter_var($datos["valorSolicitado"] ?? null, FILTER_VALIDATE_FLOAT);
    $cuotas = filter_var($datos["numeroCuotas"] ?? null, FILTER_VALIDATE_INT);
    $mensaje = trim((string)($datos["mensaje"] ?? ""));

    if ($valor === false || $valor <= 0 || $cuotas === false || $cuotas < 1) {
        http_response_code(400);
        throw new Exception("Ingrese un valor y una cantidad de cuotas válidos");
    }
    if (mb_strlen($mensaje) > 255) {
        http_response_code(400);
        throw new Exception("El mensaje no puede superar 255 caracteres");
    }

    $idAsociado = (int)($_SESSION["idAsociado"] ?? 0);
    if ($idAsociado <= 0) {
        http_response_code(403);
        throw new Exception("No se pudo identificar al asociado");
    }

    $idSolicitud = $solicitud->registrar($idAsociado, (float)$valor, (int)$cuotas, $mensaje);
    http_response_code(201);
    echo json_encode([
        "success"     => true,
        "idSolicitud" => $idSolicitud,
        "mensaje"     => "Solicitud enviada al administrador."
    ]);
} catch (PDOException $e) {
    error_log("api_solicitudes_prestamos.php: " . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        "success" => false,
        "mensaje" => "Error en la base de datos",
        "message" => "Error en la base de datos"
    ]);
} catch (Throwable $e) {
    if (http_response_code() === 200) {
        http_response_code(500);
    }
    echo json_encode([
        "success" => false,
        "mensaje" => $e->getMessage(),
        "message" => $e->getMessage()
    ]);
}
