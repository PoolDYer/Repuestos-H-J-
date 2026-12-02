# Repuestos H&J Motors

Sistema de catálogo, pedidos por WhatsApp, inventario, Kardex y registro interno de ventas y servicios.

## Ejecutar en local

Requiere Node.js 22 o superior y npm. Copia `.env.example` como `.env` antes de ejecutar estos comandos.

```sh
npm ci
npm run db:setup
npm start
```

Abre [el catálogo local](http://localhost:4173/) o [el acceso interno](http://localhost:4173/login.html). La configuración inicial crea una base SQLite de desarrollo con datos de ejemplo.

`npm run build` compila el frontend y comprueba los tipos. `npm test` ejecuta las pruebas automatizadas. Las pruebas de integración escriben en la base configurada mediante `DATABASE_URL`. Usa una base de desarrollo con datos de ejemplo.

## Supabase y Render Free

La ruta local sigue usando SQLite. Para publicar con PostgreSQL, genera el cliente y compila con
`npm run build:postgres`. El servicio arranca con `npm run start:postgres`. El Blueprint de
Render usa el plan Free y solicita `DATABASE_URL` como secreto. Usa la conexión **Session pooler**
de Supabase por el puerto **5432**. La URL usa
`sslmode=require&sslaccept=strict&sslcert=supabase-root.crt` para verificar el certificado
del servidor. Conserva el `.env` local con su conexión SQLite.

Para trasladar un inventario existente, genera el SQL inicial con `node scripts/prisma-postgres.mjs schema`.
Usa `py scripts/exportar-postgres.py <base-sqlite> <esquema-sql> <salida-privada-sql>` para preparar
la importación. El archivo incluye datos privados y debe quedar fuera del repositorio. La importación
se aplica en una transacción sobre una base nueva. Verifica cantidades, costos, movimientos
y accesos antes de habilitar el servicio. El despliegue de Render usa los datos importados y no ejecuta el seed.

## Contacto

- Principal y WhatsApp +51 917768616
- Secundario +51 901648429

En producción usa `NODE_ENV=production`, un `JWT_ACCESS_SECRET` privado y HTTPS.
Las cuentas migradas deben usar contraseñas de producción. Las variables
`INITIAL_ADMIN_PASSWORD` e `INITIAL_SELLER_PASSWORD` solo las usa el seed al
crear cuentas nuevas.
