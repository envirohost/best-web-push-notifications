# Contributing

Thanks for helping. Bug reports, fixes and improvements are welcome.

## Reporting bugs

Use the bug report form in GitHub Issues. Include the output of
`wp bwpn status` (or the Dashboard health checks), your plugin, WordPress
and PHP versions, and the browser. Report security problems privately: see
[SECURITY.md](SECURITY.md).

## Development setup

See [docs/development.md](docs/development.md). In short:

```
composer install
cd sdk && npm ci
```

## Before opening a pull request

Run the same checks as CI:

```
vendor/bin/phpunit                 # needs MySQL and a WordPress copy, see docs/development.md
vendor/bin/phpcs
vendor/bin/phpstan analyse --memory-limit=1G
cd sdk && npm run lint && npm test && npm run build
```

- Commit the rebuilt `public/js/` files when you change `sdk/src/`.
- Add a line to `CHANGELOG.md` under "Unreleased".
- Keep the plugin lightweight: no new runtime dependencies without a strong reason.
- Never delete subscribers on errors that may be our own misconfiguration.

## Code style

- PHP: WordPress Coding Standards (enforced by PHPCS), PHPStan level 5, PHP 8.2+.
- JavaScript: ES2017, no frameworks, no runtime dependencies, DOM APIs only (no HTML strings).
- Use hyphens, not em dashes, in text.

## Licence

By contributing you agree that your contribution is licensed under
GPL-2.0-or-later (plugin) or MIT (files in `sdk/`).
