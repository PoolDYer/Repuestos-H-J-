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

## Contacto

- Principal y WhatsApp +51 917768616
- Secundario +51 901648429

Antes de desplegar en producción, configura `NODE_ENV=production`, `JWT_ACCESS_SECRET`, `INITIAL_ADMIN_PASSWORD` e `INITIAL_SELLER_PASSWORD` con valores privados y usa HTTPS.
