<?php
session_start();
header("Content-Type: application/json; charset=UTF-8");

require_once __DIR__ . "/../models/Reporte.php";

function fechaValida($valor): string
{
    $fecha = is_string($valor) ? $valor : "";
    $objeto = DateTime::createFromFormat("!Y-m-d", $fecha);
    if (!$objeto || $objeto->format("Y-m-d") !== $fecha) {
        http_response_code(400);
        throw new Exception("Ingrese una fecha válida (AAAA-MM-DD)");
    }
    return $fecha;
}

function cedulaValida($valor): string
{
    $cedula = trim((string)$valor);
    if (!preg_match('/^\d{5,15}$/', $cedula)) {
        http_response_code(400);
        throw new Exception("Ingrese una cédula válida");
    }
    return $cedula;
}

try {
    if (!isset($_SESSION["email"], $_SESSION["rol"])) {
        http_response_code(401);
        throw new Exception("Inicie sesión para consultar los reportes");
    }

    if ($_SESSION["rol"] !== "admin") {
        http_response_code(403);
        throw new Exception("No tienes permisos para consultar los reportes");
    }

    if ($_SERVER["REQUEST_METHOD"] !== "GET") {
        http_response_code(405);
        throw new Exception("Método HTTP no permitido");
    }

    $numero = filter_var($_GET["consulta"] ?? null, FILTER_VALIDATE_INT, ["options" => ["min_range" => 1, "max_range" => 14]]);
    if ($numero === false) {
        http_response_code(400);
        throw new Exception("Seleccione una consulta del 1 al 14");
    }

    $filtros = [];
    if ($numero === 5) {
        $filtros["fechaInicio"] = fechaValida($_GET["fechaInicio"] ?? null);
        $filtros["fechaFin"] = fechaValida($_GET["fechaFin"] ?? null);
        if ($filtros["fechaInicio"] > $filtros["fechaFin"]) {
            http_response_code(400);
            throw new Exception("La fecha inicial no puede ser posterior a la fecha final");
        }
    }
    if (in_array($numero, [7, 8, 11], true)) {
        $filtros["cedula"] = cedulaValida($_GET["cedula"] ?? null);
    }
    if ($numero === 12) {
        $idPrestamo = filter_var($_GET["idPrestamo"] ?? null, FILTER_VALIDATE_INT, ["options" => ["min_range" => 1]]);
        if ($idPrestamo === false) {
            http_response_code(400);
            throw new Exception("Ingrese el código del préstamo");
        }
        $filtros["idPrestamo"] = $idPrestamo;
    }
    if ($numero === 14) {
        $nombre = trim((string)($_GET["nombreActividad"] ?? ""));
        if ($nombre === "" || mb_strlen($nombre) > 100) {
            http_response_code(400);
            throw new Exception("Ingrese el nombre de la actividad");
        }
        $filtros["nombreActividad"] = $nombre;
    }

    $reporte = new Reporte();
    echo json_encode([
        "success" => true,
        "consulta" => $numero,
        "filas" => $reporte->consultar($numero, $filtros)
    ]);
} catch (PDOException $e) {
    error_log("api_reportes.php: " . $e->getMessage());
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
