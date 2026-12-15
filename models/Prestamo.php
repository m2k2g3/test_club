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
        return $this->crearInterno(
            $idAsociado,
            $nuevoValor,
            $tasaInteres,
            $numeroCuotas,
            $fechaPrestamo
        );
    }

    public function crearDesdeSolicitud(
        int $idAsociado,
        float $nuevoValor,
        float $tasaInteres,
        int $numeroCuotas,
        string $fechaPrestamo,
        int $idSolicitud
    ): int {
        $this->conexion->beginTransaction();
        try {
            $consultaSolicitud = $this->conexion->prepare(
                "SELECT idSolicitud
                 FROM solicitudes_prestamos
                 WHERE idSolicitud = :idSolicitud
                   AND idAsociado = :idAsociado
                   AND estado = 'pendiente'"
            );
            $consultaSolicitud->execute([
                ':idSolicitud' => $idSolicitud,
                ':idAsociado'  => $idAsociado
            ]);
            if (!$consultaSolicitud->fetchColumn()) {
                throw new DomainException("La solicitud ya no está disponible");
            }

            $idPrestamo = $this->crearInterno(
                $idAsociado,
                $nuevoValor,
                $tasaInteres,
                $numeroCuotas,
                $fechaPrestamo
            );

            $consultaAprobar = $this->conexion->prepare(
                "UPDATE solicitudes_prestamos
                 SET estado = 'aprobada', fechaAprobacion = CURRENT_TIMESTAMP
                 WHERE idSolicitud = :idSolicitud
                   AND estado = 'pendiente'"
            );
            $consultaAprobar->execute([':idSolicitud' => $idSolicitud]);
            if ($consultaAprobar->rowCount() === 0) {
                throw new DomainException("La solicitud ya no está disponible");
            }

            $this->conexion->commit();
            return $idPrestamo;
        } catch (Throwable $e) {
            $this->conexion->rollBack();
            throw $e;
        }
    }

    private function crearInterno(
        int $idAsociado,
        float $nuevoValor,
        float $tasaInteres,
        int $numeroCuotas,
        string $fechaPrestamo
    ): int
    {
        if ($nuevoValor <= 0) {
            throw new DomainException("El valor del préstamo debe ser mayor que cero");
        }
        if ($numeroCuotas < 1) {
            throw new DomainException("El número de cuotas debe ser al menos 1");
        }
        if ($tasaInteres < 0) {
            throw new DomainException("La tasa de interés no puede ser negativa");
        }

        $prestamosActivos = $this->obtenerPrestamosActivos($idAsociado);
        if (count($prestamosActivos) >= self::MAXIMO_PRESTAMOS) {
            throw new DomainException("El asociado ya alcanzó el límite máximo de 3 préstamos activos.");
        }

        $totalActual = array_sum(array_column($prestamosActivos, 'valorPrestamo'));
        if (($totalActual + $nuevoValor) > self::TOPE_PESOS) {
            $disponible = self::TOPE_PESOS - $totalActual;
            throw new DomainException(
                "El monto excede el tope de 80 millones de pesos. Cupo disponible: $" .
                number_format($disponible, 2)
            );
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

    private function obtenerPrestamosActivos(int $idAsociado): array
    {
        $sql = "SELECT p.idPrestamo, p.valorPrestamo, p.tasaInteres, p.numeroCuotas,
                       COALESCE(SUM(pc.valorCuota), 0) AS totalAbonado
                FROM prestamos p
                LEFT JOIN pagos_cuotas pc ON pc.idPrestamo = p.idPrestamo
                WHERE p.idAsociado = :idAsociado
                GROUP BY p.idPrestamo, p.valorPrestamo, p.tasaInteres, p.numeroCuotas";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([':idAsociado' => $idAsociado]);

        $activos = [];
        foreach ($consulta->fetchAll(PDO::FETCH_ASSOC) as $prestamo) {
            $valor = (float)$prestamo['valorPrestamo'];
            $tasa = (float)$prestamo['tasaInteres'] / 100;
            $cuotas = max(1, (int)$prestamo['numeroCuotas']);
            $totalEstimado = $tasa > 0
                ? $valor * ($tasa * pow(1 + $tasa, $cuotas)) /
                    (pow(1 + $tasa, $cuotas) - 1) * $cuotas
                : $valor;
            $totalAbonado = (float)$prestamo['totalAbonado'];

            if ($totalAbonado < round($totalEstimado)) {
                $activos[] = $prestamo;
            }
        }

        return $activos;
    }

    public function listar(?int $idAsociado = null): array
    {
        $sql = "SELECT p.idPrestamo, p.valorPrestamo, p.tasaInteres, p.numeroCuotas, p.fechaPrestamo,
                       a.idAsociado, a.documento, a.nombres, a.apellidos
                FROM prestamos p
                INNER JOIN asociados a ON p.idAsociado = a.idAsociado";
        $parametros = [];
        if ($idAsociado !== null) {
            $sql .= " WHERE p.idAsociado = :idAsociado";
            $parametros[':idAsociado'] = $idAsociado;
        }
        $sql .= " ORDER BY p.idPrestamo DESC";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute($parametros);
        return $consulta->fetchAll();
    }

    public function buscarAsociadoPorDocumento(string $documento): ?array
    {
        return $this->buscarAsociadoPorIdentificador($documento);
    }

    public function buscarAsociadoPorIdentificador(string $identificador): ?array
    {
        $sql = "SELECT idAsociado, documento, nombres, apellidos
                FROM asociados
                WHERE documento = :identificador OR email = :identificador
                LIMIT 1";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([":identificador" => $identificador]);
        $fila = $consulta->fetch();
        if (!$fila) {
            return null;
        }

        $prestamosActivos = $this->obtenerPrestamosActivos((int)$fila["idAsociado"]);
        $acumulado = array_sum(array_column($prestamosActivos, 'valorPrestamo'));

        $fila["prestamosActuales"] = count($prestamosActivos);
        $fila["totalAcumulado"] = $acumulado;
        $fila["cupoDisponible"] = max(0, self::TOPE_PESOS - $acumulado);
        return $fila;
    }
}
