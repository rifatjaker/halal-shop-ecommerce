# Frontend apps

POS and ecommerce have separate React/Vite source trees:

- `pos/` — POS register, manager, restaurant and POS administration screens.
- `website/` — ecommerce storefront and ecommerce admin screens.
- `public/` — shared static branding/product assets only.

The root `package.json` is the shared toolchain. App source, routes, contexts,
styles and Vite configuration are kept separate.

## Development

```powershell
npm run dev:pos
npm run dev:website
```

## Production builds

```powershell
npm run build:pos
npm run build:website
```

POS output is staged in `../deploy/public_html/NagoyaCravings/`; its build
preserves the PHP API files in that folder. Website output is staged in
`../deploy/public_html/website/`. Website builds preserve `.htaccess`, so
routine UI changes do not require uploading it again. Upload it only when the
Website routing rules change. Upload each app output to its own domain.
