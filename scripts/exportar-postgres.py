"""Export the inventory to an atomic PostgreSQL import. Contains private data."""
import argparse
from contextlib import closing
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import re
import sqlite3
import uuid

TABLES = (
    'staff_users', 'store_settings', 'bike_models', 'parts', 'service_catalog',
    'part_compatibilities', 'inventory_items', 'sales', 'sale_items', 'kardex_movements',
    'audit_logs', 'purchase_expenses', 'service_orders',
)

def quoted(identifier):
    return '"' + identifier.replace('"', '""') + '"'

def convert_value(value, column_type):
    if value is None:
        return None
    if column_type == 'BOOLEAN':
        if value not in (0, 1):
            raise ValueError('Invalid SQLite Boolean')
        return bool(value)
    if column_type == 'DATETIME':
        if isinstance(value, int):
            timestamp = datetime(1970, 1, 1, tzinfo=timezone.utc) + timedelta(milliseconds=value)
        else:
            timestamp = datetime.fromisoformat(value.replace('Z', '+00:00'))
            timestamp = timestamp.replace(tzinfo=timezone.utc) if timestamp.tzinfo is None else timestamp.astimezone(timezone.utc)
        return timestamp.replace(tzinfo=None).isoformat(timespec='milliseconds')
    return value

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sqlite', type=Path)
    parser.add_argument('schema_sql', type=Path)
    parser.add_argument('output_sql', type=Path)
    args = parser.parse_args()
    schema = args.schema_sql.read_text(encoding='utf-8-sig')
    schema_tables = re.findall(r'^CREATE TABLE "(.*?)" \(', schema, re.M)
    if set(schema_tables) != set(TABLES):
        raise ValueError('Unexpected PostgreSQL schema')
    sql = ['BEGIN;', 'SET LOCAL search_path TO public;', schema]
    expected_counts = {}
    with closing(sqlite3.connect(args.sqlite.resolve().as_uri() + '?mode=ro', uri=True)) as source:
        source.execute('BEGIN')
        source.row_factory = sqlite3.Row
        if source.execute('PRAGMA quick_check').fetchone()[0] != 'ok' or source.execute('PRAGMA foreign_key_check').fetchone():
            raise ValueError('SQLite database integrity check failed')
        for table in TABLES:
            name = quoted(table)
            columns = {row['name']: row['type'] for row in source.execute(f'PRAGMA table_info({name})')}
            rows = [
                {key: convert_value(row[key], type_) for key, type_ in columns.items()}
                for row in source.execute(f'SELECT * FROM {name} ORDER BY id')
            ]
            expected_counts[table] = len(rows)
            if not rows:
                continue
            payload = json.dumps(rows, ensure_ascii=False, allow_nan=False, separators=(',', ':'))
            tag = '$sqlite_' + uuid.uuid4().hex + '$'
            assert tag not in payload
            names = ', '.join(map(quoted, columns))
            sql.append(
                f'INSERT INTO public.{name} ({names}) SELECT {names} '
                f'FROM json_populate_recordset(NULL::public.{name}, {tag}{payload}{tag}::json);'
            )
        stock = source.execute('SELECT COALESCE(SUM("stockActual"),0) FROM inventory_items').fetchone()[0]
    checks = [
        f'IF (SELECT count(*) FROM public.{quoted(table)}) <> {count} THEN '
        f"RAISE EXCEPTION 'Import count mismatch for {table}'; END IF;"
        for table, count in expected_counts.items()
    ]
    checks.append(f'IF (SELECT COALESCE(SUM("stockActual"),0) FROM public.inventory_items) <> {stock} THEN '
                  "RAISE EXCEPTION 'Import stock mismatch'; END IF;")
    names = ', '.join('public.'+quoted(table) for table in TABLES)
    sql.append('DO $checks$ BEGIN\n' + '\n'.join(checks) + '\nEND $checks$;')
    sql.append(f'REVOKE ALL ON TABLE {names} FROM PUBLIC;')
    sql.append(f"""DO $grants$ BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
        REVOKE ALL ON TABLE {names} FROM anon;
      END IF;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
        REVOKE ALL ON TABLE {names} FROM authenticated;
      END IF;
    END $grants$;""")
    sql.append('COMMIT;')
    with args.output_sql.open('x', encoding='utf-8', newline='\n') as output:
        output.write('\n\n'.join(sql) + '\n')
    print(json.dumps(dict(tables=expected_counts,stock=stock)))

if __name__ == '__main__':
    main()
