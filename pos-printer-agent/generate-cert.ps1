$ErrorActionPreference = 'Stop'
$dir = $PSScriptRoot
$openssl = Get-Command openssl -ErrorAction SilentlyContinue
if (-not $openssl) {
  $gitOpenssl = 'C:\Program Files\Git\usr\bin\openssl.exe'
  if (Test-Path $gitOpenssl) { $openssl = $gitOpenssl }
}
if (-not $openssl) { throw 'OpenSSL not found. Install OpenSSL or Git for Windows.' }

$key = Join-Path $dir 'key.pem'
$cert = Join-Path $dir 'cert.pem'
$config = Join-Path $dir 'openssl-local.cnf'

@'
[req]
distinguished_name = dn
x509_extensions = v3
prompt = no

[dn]
CN = 127.0.0.1

[v3]
subjectAltName = @alt_names
keyUsage = critical,digitalSignature,keyEncipherment
extendedKeyUsage = serverAuth

[alt_names]
IP.1 = 127.0.0.1
DNS.1 = localhost
'@ | Set-Content -Encoding ascii $config

& $openssl req -x509 -nodes -newkey rsa:2048 -sha256 -days 365 `
  -keyout $key -out $cert -config $config

Write-Host "Created $key and $cert"
Write-Host "Trust cert.pem in Windows (`Current User` > Trusted Root Certification Authorities), then open https://127.0.0.1:18245/status once."
