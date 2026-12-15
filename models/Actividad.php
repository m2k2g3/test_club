<?php

require_once __DIR__ . '/../config/conexion.php';

class Actividad
{
    private ?PDO $conexion;

    public function __construct()
    {
        $conexionDB = new Conexion();
        $this->conexion = $conexionDB->conectar();
        $this->crearColumnaCuotaInscripcion();
    }

    private function crearColumnaCuotaInscripcion(): void
    {
        $columnas = $this->conexion->query(
            "SHOW COLUMNS FROM actividades"
        )->fetchAll(PDO::FETCH_COLUMN);
        if (!in_array("cuotaInscripcion", $columnas, true)) {
            $this->conexion->exec(
                "ALTER TABLE actividades
                 ADD COLUMN cuotaInscripcion DECIMAL(12,2) NOT NULL DEFAULT 0"
            );
        }
    }

    public function obtenerActividades(?int $idAsociado = null): array
{
    $sql = "SELECT act.*";
    $parametros = [];

    if ($idAsociado !== null) {
        $sql .= ", CASE
                     WHEN EXISTS (
                         SELECT 1
                         FROM actividades_asociado aa
                         WHERE aa.idActividad = act.idActividad
                           AND aa.idAsociado = :idAsociado
                     ) THEN 1
                     ELSE 0
                   END AS usuarioInscrito";
        $parametros[":idAsociado"] = $idAsociado;
    }

    $sql .= " FROM actividades act ORDER BY act.fechaEvento ASC";

    $consulta = $this->conexion->prepare($sql);
    $consulta->execute($parametros);

    return $consulta->fetchAll();
}

    public function guardar(array $datos): bool
    {
        $sql = "INSERT INTO actividades
                    (nombreActividad, fechaEvento, municipio, totalRecaudado, cuotaInscripcion)
                VALUES
                    (:nombreActividad, :fechaEvento, :municipio, :totalRecaudado, :cuotaInscripcion)";
        $consulta = $this->conexion->prepare($sql);
        return $consulta->execute([
            ":nombreActividad" => $datos['nombreActividad'],
            ":fechaEvento"     => $datos['fechaEvento'],
            ":municipio"       => $datos['municipio'],
            ":totalRecaudado"  => $datos['totalRecaudado'] ?? 0.00,
            ":cuotaInscripcion" => $datos['cuotaInscripcion'] ?? 0.00
        ]);
    }

    /**
     * Inscribe a un asociado en una actividad. La participación es voluntaria.
     */
    public function participar(int $idActividad, string $documento): array
    {
        $actividad = $this->obtenerPorId($idActividad);
        if (!$actividad) {
            throw new Exception("No se encontró la actividad");
        }

        $sqlAsociado = "SELECT idAsociado, documento, nombres, apellidos
                        FROM asociados WHERE documento = :documento LIMIT 1";
        $consultaAsociado = $this->conexion->prepare($sqlAsociado);
        $consultaAsociado->execute([":documento" => $documento]);
        $asociado = $consultaAsociado->fetch();
        if (!$asociado) {
            throw new Exception("No hay un asociado con esa cédula");
        }

        $sqlExiste = "SELECT idParticipacion FROM actividades_asociado
                      WHERE idAsociado = :idAsociado AND idActividad = :idActividad LIMIT 1";
        $consultaExiste = $this->conexion->prepare($sqlExiste);
        $consultaExiste->execute([
            ":idAsociado"  => $asociado["idAsociado"],
            ":idActividad" => $idActividad
        ]);
        if ($consultaExiste->fetch()) {
            throw new Exception("Ese asociado ya está inscrito en la actividad");
        }

        $sql = "INSERT INTO actividades_asociado (idAsociado, idActividad)
                VALUES (:idAsociado, :idActividad)";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([
            ":idAsociado"  => $asociado["idAsociado"],
            ":idActividad" => $idActividad
        ]);

        return [
            "idParticipacion" => (int)$this->conexion->lastInsertId(),
            "idAsociado"      => (int)$asociado["idAsociado"],
            "documento"       => $asociado["documento"],
            "nombres"         => $asociado["nombres"],
            "apellidos"       => $asociado["apellidos"]
        ];
    }

    public function participarComoAsociado(int $idActividad, int $idAsociado): array
    {
        $consulta = $this->conexion->prepare(
            "SELECT documento FROM asociados WHERE idAsociado = :idAsociado LIMIT 1"
        );
        $consulta->execute([":idAsociado" => $idAsociado]);
        $documento = $consulta->fetchColumn();
        if (!$documento) {
            throw new Exception("No se encontró el asociado autenticado");
        }

        return $this->participar($idActividad, (string)$documento);
    }

    public function obtenerParticipantes(int $idActividad): array
    {
        if (!$this->obtenerPorId($idActividad)) {
            throw new Exception("No se encontró la actividad");
        }

        $sql = "SELECT aa.idParticipacion, a.documento, a.nombres, a.apellidos
                FROM actividades_asociado aa
                INNER JOIN asociados a ON aa.idAsociado = a.idAsociado
                WHERE aa.idActividad = :idActividad
                ORDER BY a.apellidos, a.nombres";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([":idActividad" => $idActividad]);
        return $consulta->fetchAll();
    }

    public function quitarParticipacion(int $idParticipacion): bool
    {
        $sql = "DELETE FROM actividades_asociado WHERE idParticipacion = :idParticipacion";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([":idParticipacion" => $idParticipacion]);
        return $consulta->rowCount() > 0;
    }

    /**
     * 50% queda en el fondo del club y el 50% se reparte entre quienes participaron.
     * Si el total aún es 0, la actividad no se ha cerrado.
     */
    public function reparto(int $idActividad): array
    {
        $actividad = $this->obtenerPorId($idActividad);
        if (!$actividad) {
            throw new Exception("No se encontró la actividad");
        }

        $sql = "SELECT aa.idParticipacion, a.idAsociado, a.documento, a.nombres, a.apellidos, a.telefono, a.email
                FROM actividades_asociado aa
                INNER JOIN asociados a ON aa.idAsociado = a.idAsociado
                WHERE aa.idActividad = :idActividad
                ORDER BY a.apellidos, a.nombres";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([":idActividad" => $idActividad]);
        $asociados = $consulta->fetchAll();

        $total = (float)$actividad["totalRecaudado"];
        $fondoClub = round($total * 0.50, 2);
        $fondoAsociados = round($total - $fondoClub, 2);
        $cantidad = count($asociados);
        $gananciaPorAsociado = $cantidad > 0
            ? round($fondoAsociados / $cantidad, 2)
            : 0.0;

        return [
            "idActividad"          => (int)$actividad["idActividad"],
            "nombreActividad"      => $actividad["nombreActividad"],
            "fechaEvento"          => $actividad["fechaEvento"],
            "municipio"            => $actividad["municipio"],
            "totalRecaudado"       => $total,
            "fondoClub"            => $fondoClub,
            "fondoAsociados"       => $fondoAsociados,
            "participantes"        => $cantidad,
            "gananciaPorAsociado"  => $gananciaPorAsociado,
            "recaudoPendiente"     => $total <= 0,
            "asociados"            => $asociados
        ];
    }

    private function obtenerPorId(int $idActividad): ?array
    {
        $sql = "SELECT * FROM actividades WHERE idActividad = :idActividad";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([":idActividad" => $idActividad]);
        $fila = $consulta->fetch();
        return $fila ?: null;
    }

    public function eliminar(int $idActividad): bool
    {
        $sql = "DELETE FROM actividades WHERE idActividad = :idActividad";
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([':idActividad' => $idActividad]);
        return $consulta->rowCount() > 0;
    }

    public function editar(array $datos): bool
    {
        $sql = "UPDATE actividades 
                SET nombreActividad = :nombreActividad, 
                    fechaEvento     = :fechaEvento, 
                    municipio       = :municipio, 
                    totalRecaudado  = :totalRecaudado,
                    cuotaInscripcion = :cuotaInscripcion
                WHERE idActividad   = :idActividad";
                
        $consulta = $this->conexion->prepare($sql);
        $consulta->execute([
            ":nombreActividad" => $datos['nombreActividad'],
            ":fechaEvento"     => $datos['fechaEvento'],
            ":municipio"       => $datos['municipio'],
            ":totalRecaudado"  => $datos['totalRecaudado'],
            ":cuotaInscripcion" => $datos['cuotaInscripcion'],
            ":idActividad"     => $datos['idActividad']
        ]);

        if ($consulta->rowCount() > 0) {
            return true;
        }

        // Si no cambiaron los datos, verificamos si el registro existe
        $verificar = $this->conexion->prepare("SELECT 1 FROM actividades WHERE idActividad = :idActividad");
        $verificar->execute([':idActividad' => $datos['idActividad']]);
        return (bool) $verificar->fetchColumn(); 
    }
}
