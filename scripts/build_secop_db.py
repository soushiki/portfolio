"""Build the compact SECOP SQLite database for the browser playground.

Usage: python -I scripts/build_secop_db.py D:/Claude/secop-bolivar/data/secop_bolivar.sqlite
Writes public/data/secop-bolivar.sqlite.gz
"""
import glob
import gzip
import os
import sqlite3
import sys
import tempfile
from pathlib import Path

SCHEMA = """
CREATE TABLE entidad(id integer primary key, nit, nombre_entidad, ciudad, orden, sector);
CREATE TABLE c(id integer primary key, ent int, modalidad_de_contratacion, justificacion_modalidad_de, tipo_de_contrato, estado_contrato, fecha_de_firma, valor_del_contrato, dias_adicionados, modalidad_familia, anio_firma int, flag_valor_no_positivo int);
CREATE TABLE a(contrato int, tipo, clase);
CREATE VIEW contratos AS SELECT c.id AS id_contrato, e.nit AS nit_entidad, e.nombre_entidad, e.ciudad, e.orden, e.sector, c.modalidad_de_contratacion, c.justificacion_modalidad_de, c.tipo_de_contrato, c.estado_contrato, c.fecha_de_firma, c.valor_del_contrato, c.dias_adicionados, c.modalidad_familia, c.anio_firma, c.flag_valor_no_positivo FROM c JOIN entidad e ON e.id = c.ent;
CREATE VIEW adiciones AS SELECT contrato AS id_contrato, tipo, clase FROM a;
"""


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        return 1
    src_path = Path(sys.argv[1]).resolve()
    out = Path(__file__).resolve().parent.parent / "public" / "data" / "secop-bolivar.sqlite.gz"
    out.parent.mkdir(parents=True, exist_ok=True)
    src = sqlite3.connect(f"file:{src_path.as_posix()}?mode=ro", uri=True)

    fd, tmp = tempfile.mkstemp(suffix=".sqlite")
    os.close(fd)
    try:
        dst = sqlite3.connect(tmp)
        dst.executescript(SCHEMA)

        ents = src.execute(
            "SELECT DISTINCT nit_entidad, nombre_entidad, ciudad, orden, sector FROM contratos "
            "ORDER BY nit_entidad, nombre_entidad, ciudad, orden, sector").fetchall()
        dst.executemany("INSERT INTO entidad(id,nit,nombre_entidad,ciudad,orden,sector) VALUES (?,?,?,?,?,?)",
                        [(i + 1,) + tuple(r) for i, r in enumerate(ents)])
        ent_id = {tuple(r): i + 1 for i, r in enumerate(ents)}

        rows = src.execute(
            "SELECT id_contrato, nit_entidad, modalidad_de_contratacion, justificacion_modalidad_de, "
            "tipo_de_contrato, estado_contrato, substr(fecha_de_firma,1,10), valor_del_contrato, "
            "dias_adicionados, modalidad_familia, anio_firma, flag_valor_no_positivo "
            "FROM contratos ORDER BY id_contrato").fetchall()
        keys = {r[0]: tuple(r) for r in src.execute(
            "SELECT id_contrato, nit_entidad, nombre_entidad, ciudad, orden, sector FROM contratos")}
        ids = [r[0] for r in rows]
        assert len(set(ids)) == len(ids), "duplicate source id_contrato"
        new_id = {sid: i + 1 for i, sid in enumerate(ids)}
        dst.executemany("INSERT INTO c VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                        [(i + 1, ent_id[keys[r[0]][1:]]) + tuple(r[2:]) for i, r in enumerate(rows)])
        adds = [(new_id[r[0]], r[1], r[2]) for r in src.execute("SELECT id_contrato, tipo, clase FROM adiciones")]
        dst.executemany("INSERT INTO a VALUES (?,?,?)", adds)
        dst.commit()

        # The rebuilt view must carry the same entity columns as the source, row by row
        q = "SELECT nit_entidad, nombre_entidad, ciudad, orden, sector FROM contratos ORDER BY id_contrato"
        assert src.execute(q).fetchall() == dst.execute(q).fetchall(),             "entity columns differ from source"
        print("entidad rows:", len(ents))

        # Self-check: every project query gives the same rows on both databases
        n_c = dst.execute("SELECT COUNT(*) FROM contratos").fetchone()[0]
        n_a = dst.execute("SELECT COUNT(*) FROM adiciones").fetchone()[0]
        assert n_c == 102146, n_c
        assert n_a == 101570, n_a
        bad = 0
        for f in sorted(glob.glob(str(src_path.parent.parent / "sql" / "0*.sql"))):
            sql = Path(f).read_text(encoding="utf-8")
            r1 = src.execute(sql).fetchall()
            r2 = dst.execute(sql).fetchall()
            same = r1 == r2
            bad += not same
            print(Path(f).name, len(r2), "EQUAL" if same else "DIFFERENT", r2[0] if r2 else None)
        if bad:
            print(f"{bad} queries differ")
            return 1

        dst.execute("VACUUM")
        dst.close()
        with open(tmp, "rb") as fi, open(out, "wb") as raw, \
                gzip.GzipFile(filename="", mode="wb", fileobj=raw, compresslevel=9, mtime=0) as fo:
            fo.write(fi.read())
        print("raw", os.path.getsize(tmp), "bytes; wrote", out, os.path.getsize(out), "bytes")
        return 0
    finally:
        try:
            os.remove(tmp)
        except OSError:
            pass


if __name__ == "__main__":
    sys.exit(main())
