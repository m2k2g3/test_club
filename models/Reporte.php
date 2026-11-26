<?php

require_once __DIR__ . '/../config/conexion.php';

class Reporte
{
    private PDO $conexion;

    public function __construct(?PDO $conexion = null)
    {
        if ($conexion !== null) {
            $this->conexion = $conexion;
        } else {
            $conexionBD = new Conexion();
            $this->conexion = $conexionBD->conectar();
        }
    }

    public function consultar(int $numero, array $filtros): array
    {
        switch ($numero) {
            case 1:
                $filas = $this->consultarSql("SELECT * FROM asociados");
                break;
            case 2:
                $filas = $this->consultarSql("SELECT * FROM asociados WHERE genero = 'Femenino'");
                break;
            case 3:
                $filas = $this->consultarSql("SELECT COUNT(*) AS totalPrestamos FROM prestamos");
                break;
            case 4:
                $filas = $this->consultarSql(
                    "SELECT p.fechaPrestamo, p.valorPrestamo, a.nombres, a.apellidos
                     FROM prestamos p
                     INNER JOIN asociados a ON p.idAsociado = a.idAsociado"
                );
                break;
            case 5:
                $filas = $this->consultarSql(
                    "SELECT p.fechaPrestamo, p.valorPrestamo, a.nombres, a.apellidos
                     FROM prestamos p
                     INNER JOIN asociados a ON p.idAsociado = a.idAsociado
                     WHERE p.fechaPrestamo BETWEEN :fechaInicio AND :fechaFin",
                    [
                        ":fechaInicio" => $filtros["fechaInicio"],
                        ":fechaFin"    => $filtros["fechaFin"]
                    ]
                );
                break;
            case 6:
                $filas = $this->consultarSql("SELECT * FROM asociados WHERE ciudad = 'Sogamoso'");
                break;
            case 7:
                $filas = $this->consultarSql(
                    "SELECT p.*, a.documento, a.nombres, a.apellidos
                     FROM prestamos p
                     INNER JOIN asociados a ON p.idAsociado = a.idAsociado
                     WHERE a.documento = :cedula",
                    [":cedula" => $filtros["cedula"]]
                );
                break;
            case 8:
                $filas = $this->consultarSql(
                    "SELECT a.documento, a.nombres, a.apellidos, COALESCE(SUM(pc.valorCuota), 0) AS totalPagado
                     FROM asociados a
                     LEFT JOIN prestamos p ON a.idAsociado = p.idAsociado
                     LEFT JOIN pagos_cuotas pc ON p.idPrestamo = pc.idPrestamo
                     WHERE a.documento = :cedula
                     GROUP BY a.idAsociado",
                    [":cedula" => $filtros["cedula"]]
                );
                break;
            case 9:
                $filas = $this->consultarSql(
                    "SELECT COUNT(*) AS totalActividades2018
                     FROM actividades
                     WHERE YEAR(fechaEvento) = 2018"
                );
                break;
            case 10:
                $filas = $this->consultarSql(
                    "SELECT fechaEvento, nombreActividad, totalRecaudado
                     FROM actividades
                     ORDER BY fechaEvento DESC"
                );
                break;
            case 11:
                $filas = $this->consultarSql(
                    "SELECT a.documento, a.nombres, a.apellidos, COUNT(aa.idActividad) AS totalActividades
                     FROM asociados a
                     LEFT JOIN actividades_asociado aa ON a.idAsociado = aa.idAsociado
                     WHERE a.documento = :cedula
                     GROUP BY a.idAsociado",
                    [":cedula" => $filtros["cedula"]]
                );
                break;
            case 12:
                $filas = $this->consultarSql(
                    "SELECT pc.idPago, pc.valorCuota, pc.fechaPago, p.idPrestamo, p.valorPrestamo
                     FROM pagos_cuotas pc
                     INNER JOIN prestamos p ON pc.idPrestamo = p.idPrestamo
                     WHERE p.idPrestamo = :idPrestamo
                     ORDER BY pc.fechaPago ASC",
                    [":idPrestamo" => $filtros["idPrestamo"]]
                );
                break;
            case 13:
                $filas = $this->consultarSql("SELECT * FROM actividades WHERE municipio = 'Paipa'");
                break;
            case 14:
                $filas = $this->consultarSql(
                    "SELECT act.nombreActividad, act.fechaEvento, a.documento, a.nombres, a.apellidos, a.telefono, a.email
                     FROM actividades act
                     INNER JOIN actividades_asociado aa ON act.idActividad = aa.idActividad
                     INNER JOIN asociados a ON aa.idAsociado = a.idAsociado
                     WHERE act.nombreActividad = :nombreActividad",
                    [":nombreActividad" => $filtros["nombreActividad"]]
                );
                break;
            default:
                throw new InvalidArgumentException("La consulta solicitada no existe");
        }

        return $this->ocultarClaves($filas);
    }

    private function consultarSql(string $sql, array $parametros = []): array
    {
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute($parametros);
        return $consulta->fetchAll();
    }

    private function ocultarClaves(array $filas): array
    {
        foreach ($filas as &$fila) {
            unset($fila["clave"], $fila["clave_hash"]);
        }
        return $filas;
    }
}
