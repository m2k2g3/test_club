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

function exigirAdmin(): void
{
    if (!isset($_SESSION["email"], $_SESSION["rol"])) {
        http_response_code(401);
        throw new Exception("Inicie sesión para gestionar los préstamos");
    }
    if ($_SESSION["rol"] !== "admin") {
        http_response_code(403);
        throw new Exception("No tienes permisos para gestionar préstamos");
    }
}

try {
    exigirAdmin();
    $metodo = $_SERVER["REQUEST_METHOD"];
    if (!in_array($metodo, ["GET", "POST"], true)) {
        http_response_code(405);
        throw new Exception("Método HTTP no permitido");
    }

    $prestamo = new Prestamo();

    if ($metodo === "GET") {
        $documento = trim((string)($_GET["documento"] ?? ""));
        if ($documento !== "") {
            if (!preg_match('/^\d{5,15}$/', $documento)) {
                http_response_code(400);
                throw new Exception("Ingrese una cédula válida");
            }
            $asociado = $prestamo->buscarAsociadoPorDocumento($documento);
            if (!$asociado) {
                http_response_code(404);
                throw new Exception("No hay un asociado con esa cédula");
            }
            echo json_encode(["success" => true, "asociado" => $asociado]);
            return;
        }

        echo json_encode(["success" => true, "prestamos" => $prestamo->listar()]);
        return;
    }

    $datos = leerDatos();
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

    $idPrestamo = $prestamo->crear((int)$asociado["idAsociado"], (float)$valor, (float)$tasa, (int)$cuotas, $fecha);
    http_response_code(201);
    echo json_encode([
        "success"    => true,
        "idPrestamo" => $idPrestamo,
        "mensaje"    => "Préstamo registrado con el código " . $idPrestamo . ".",
        "message"    => "Préstamo registrado con el código " . $idPrestamo . "."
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
