<?php

require_once __DIR__ . '/../config/conexion.php';

class Prestamo
{
    private const TOPE_PESOS = 80000000;
    private const MAXIMO_PRESTAMOS = 3;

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

    public function crear(int $idAsociado, float $nuevoValor, float $tasaInteres, int $numeroCuotas, string $fechaPrestamo): int
    {
        if ($nuevoValor <= 0) {
            throw new Exception("El valor del préstamo debe ser mayor que cero");
        }
        if ($numeroCuotas < 1) {
            throw new Exception("El número de cuotas debe ser al menos 1");
        }
        if ($tasaInteres < 0) {
            throw new Exception("La tasa de interés no puede ser negativa");
        }

        $consultaCant = $this->conexion->prepare("SELECT COUNT(*) FROM prestamos WHERE idAsociado = :idAsociado");
        $consultaCant->execute([':idAsociado' => $idAsociado]);
        if ($consultaCant->fetchColumn() >= self::MAXIMO_PRESTAMOS) {
            throw new Exception("El asociado ya alcanzó el límite máximo de 3 préstamos permitidos.");
        }

        $consultaTotal = $this->conexion->prepare("SELECT COALESCE(SUM(valorPrestamo), 0) FROM prestamos WHERE idAsociado = :idAsociado");
        $consultaTotal->execute([':idAsociado' => $idAsociado]);
        $totalActual = (float)$consultaTotal->fetchColumn();
        if (($totalActual + $nuevoValor) > self::TOPE_PESOS) {
            $disponible = self::TOPE_PESOS - $totalActual;
            throw new Exception("El monto excede el tope de 80 millones de pesos. Cupo disponible: $" . number_format($disponible, 2));
        }

        $sql = "INSERT INTO prestamos (valorPrestamo, tasaInteres, numeroCuotas, fechaPrestamo, idAsociado)
                VALUES (:valorPrestamo, :tasaInteres, :numeroCuotas, :fechaPrestamo, :idAsociado)";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([
            ":valorPrestamo" => $nuevoValor,
            ":tasaInteres"   => $tasaInteres,
            ":numeroCuotas"  => $numeroCuotas,
            ":fechaPrestamo" => $fechaPrestamo,
            ":idAsociado"    => $idAsociado
        ]);

        return (int)$this->conexion->lastInsertId();
    }

    public function listar(): array
    {
        $sql = "SELECT p.idPrestamo, p.valorPrestamo, p.tasaInteres, p.numeroCuotas, p.fechaPrestamo,
                       a.idAsociado, a.documento, a.nombres, a.apellidos
                FROM prestamos p
                INNER JOIN asociados a ON p.idAsociado = a.idAsociado
                ORDER BY p.idPrestamo DESC";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute();
        return $consulta->fetchAll();
    }

    public function buscarAsociadoPorDocumento(string $documento): ?array
    {
        $sql = "SELECT idAsociado, documento, nombres, apellidos FROM asociados WHERE documento = :documento LIMIT 1";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([":documento" => $documento]);
        $fila = $consulta->fetch();
        if (!$fila) {
            return null;
        }

        $conteo = $this->conexion->prepare("SELECT COUNT(*) FROM prestamos WHERE idAsociado = :idAsociado");
        $conteo->execute([":idAsociado" => $fila["idAsociado"]]);
        $total = $this->conexion->prepare("SELECT COALESCE(SUM(valorPrestamo), 0) FROM prestamos WHERE idAsociado = :idAsociado");
        $total->execute([":idAsociado" => $fila["idAsociado"]]);
        $acumulado = (float)$total->fetchColumn();

        $fila["prestamosActuales"] = (int)$conteo->fetchColumn();
        $fila["totalAcumulado"] = $acumulado;
        $fila["cupoDisponible"] = max(0, self::TOPE_PESOS - $acumulado);
        return $fila;
    }
}
