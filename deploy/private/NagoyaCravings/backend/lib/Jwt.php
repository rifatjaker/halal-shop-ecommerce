<?php
declare(strict_types=1);

/**
 * Self-contained HS256 JWT (no composer dependency).
 * Payload includes aud ("pos"/"admin") + jti for later revocation.
 */
final class Jwt
{
    public static function issue(array $claims, string $audience): string
    {
        $cfg = require __DIR__ . '/../config/config.php';
        $now  = time();
        $ttl  = $cfg['jwt']['ttl'];
        $payload = array_merge([
            'iss' => $cfg['jwt']['issuer'],
            'aud' => $audience,
            'iat' => $now,
            'nbf' => $now,
            'exp' => $now + $ttl,
            'jti' => self::uuid4(),
        ], $claims);
        return self::encode($payload, $cfg['jwt']['secret'], $cfg['jwt']['algo']);
    }

    /** @return array payload | throws */
    public static function verify(string $token, string $audience): array
    {
        $cfg = require __DIR__ . '/../config/config.php';
        $parts = explode('.', $token);
        if (count($parts) !== 3) throw new RuntimeException('Malformed token');
        [$h64, $p64, $s64] = $parts;

        $header  = json_decode(self::b64url_decode($h64), true);
        $payload = json_decode(self::b64url_decode($p64), true);
        if (!is_array($header) || !is_array($payload)) throw new RuntimeException('Malformed token');
        $algo = $cfg['jwt']['algo'];
        if (($header['alg'] ?? '') !== $algo) throw new RuntimeException('Alg mismatch');

        $sig  = self::b64url_decode($s64);
        $data = $h64 . '.' . $p64;
        if (self::algoMap()[$algo]($data, $cfg['jwt']['secret'], $sig) === false)
            throw new RuntimeException('Bad signature');

        $clockTolerance = 30;
        $now = time();
        if (!isset($payload['exp']) || $now > $payload['exp'] + $clockTolerance) throw new RuntimeException('Token expired');
        if (isset($payload['nbf']) && $now < $payload['nbf'] - $clockTolerance) throw new RuntimeException('Token not yet valid');
        if (($payload['aud'] ?? '') !== $audience) throw new RuntimeException('Wrong audience');
        if (($payload['iss'] ?? '') !== $cfg['jwt']['issuer']) throw new RuntimeException('Wrong issuer');

        return $payload;
    }

    /** Header payload of an (unverified) token — used for audit logging. */
    public static function payloadOf(string $token): ?array
    {
        $parts = explode('.', $token);
        if (count($parts) !== 3) return null;
        $p = json_decode(self::b64url_decode($parts[1]), true);
        return is_array($p) ? $p : null;
    }

    private static function encode(array $payload, string $secret, string $algo): string
    {
        $header = ['alg' => $algo, 'typ' => 'JWT'];
        $h64 = self::b64url_encode(json_encode($header, JSON_UNESCAPED_SLASHES));
        $p64 = self::b64url_encode(json_encode($payload, JSON_UNESCAPED_SLASHES));
        $sig = self::algoMap()[$algo]($h64 . '.' . $p64, $secret);
        return $h64 . '.' . $p64 . '.' . self::b64url_encode($sig);
    }

    private static function algoMap(): array
    {
        return [
            'HS256' => fn(string $d, string $s, ?string $raw = null) =>
                $raw === null ? hash_hmac('sha256', $d, $s, true)
                              : ($raw === hash_hmac('sha256', $d, $s, true)),
        ];
    }

    private static function uuid4(): string
    {
        $b = random_bytes(16);
        $b[6] = chr(ord($b[6]) & 0x0f | 0x40);
        $b[8] = chr(ord($b[8]) & 0x3f | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
    }

    public static function b64url_encode(string $b): string
    {
        return rtrim(strtr(base64_encode($b), '+/', '-_'), '=');
    }

    public static function b64url_decode(string $s): string
    {
        return base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4)) ?: '';
    }
}
