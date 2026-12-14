# Security policy

## Supported versions

Security fixes are released for the latest 2.x version.

## Reporting a vulnerability

Please report vulnerabilities privately through
[GitHub security advisories](https://github.com/envirohost/best-web-push-notifications/security/advisories/new).
Do not open a public issue.

Include the affected version, steps to reproduce, and the impact. You will
get an acknowledgement within 7 days. Once a fix is released, you will be
credited in the advisory unless you prefer otherwise.

## Scope notes

- The JSON backup contains the VAPID private key by design; protecting the
  file is the site owner's responsibility.
- Push subscription endpoints are capability URLs; the public REST routes
  rely on that plus rate limits and a push-host allowlist.
