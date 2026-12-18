<?php
declare(strict_types=1);

/**
 * Tiny .env loader (no composer dependency).
 *
 * Looks for the .env file in the PRIVATE root (outside public_html):
 *   production: /domains/soft.a2technologiesbd.com/private/NagoyaCravings/.env
 *   dev:        backend/private/NagoyaCravings/.env   (or backend/.env fallback)
 *
 * The private root can be forced with the env var PRIVATE_ROOT or a
 * server constant (set in the vhost) — safe against wrong docroots.
 */
final class Env
{
    private static ?array $vars = null;
    private static ?string $privateRoot = null;

    public static function privateRoot(): string
    {
        if (self::$privateRoot === null) {
            // 1) explicit override (vhost SetEnv / real environment)
            $forced = getenv('PRIVATE_ROOT') ?: ($_SERVER['PRIVATE_ROOT'] ?? '');
            if ($forced !== '' && is_dir($forced)) {
                self::$privateRoot = rtrim($forced, '/\\');
            } else {
                /*
                 * 2) cPanel production layout:
                 *    public_html/index.php → ../../private/NagoyaCravings
                 *    (Env.php itself lives in private/NagoyaCravings/backend/lib,
                 *     so from there it is dirname(dirname(__DIR__)))
                 *    Only accepted when it really contains a .env file.
                 */
                $candidates = [
                    dirname(__DIR__, 2),                          // prod: private/NagoyaCravings
                    dirname(__DIR__) . '/private/NagoyaCravings', // dev:  backend/private/NagoyaCravings
                    dirname(__DIR__) . '/private',                // dev fallback
                ];
                self::$privateRoot = null;
                foreach ($candidates as $c) {
                    if (is_file($c . '/.env') || (is_dir($c) && is_dir($c . '/uploads'))) {
                        self::$privateRoot = $c;
                        break;
                    }
                }
                // 3) last resort: backend dir itself (dev convenience only)
                self::$privateRoot ??= dirname(__DIR__);
            }
        }
        return self::$privateRoot;
    }

    public static function path(string $relative = ''): string
    {
        $p = self::privateRoot();
        return $relative === '' ? $p : $p . '/' . ltrim($relative, '/\\');
    }

    /** Load .env into the static cache (later calls are no-ops). */
    public static function load(): void
    {
        if (self::$vars !== null) return;
        self::$vars = [];
        $file = self::path('.env');
        if (!is_readable($file)) return; // fall back to real env vars / defaults
        foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
            $line = trim($line);
            if ($line === '' || str_starts_with($line, '#')) continue;
            $line = ltrim($line, 'export ');
            $eq = strpos($line, '=');
            if ($eq === false) continue;
            $key = trim(substr($line, 0, $eq));
            $val = trim(substr($line, $eq + 1));
            // strip inline comments for unquoted values
            if ($val !== '' && ($val[0] !== '"' && $val[0] !== "'")) {
                $val = preg_replace('/\s+#.*$/', '', $val);
            }
            $len = strlen($val);
            if ($len >= 2 && (($val[0] === '"' && $val[$len-1] === '"') || ($val[0] === "'" && $val[$len-1] === "'"))) {
                $val = substr($val, 1, -1);
                $val = str_replace(['\\n', '\\"'], ["\n", '"'], $val);
            }
            self::$vars[$key] = $val;
        }
    }

    public static function get(string $key, ?string $default = null): ?string
    {
        self::load();
        // precedence: real environment → .env file → default
        $real = getenv($key) ?: ($_SERVER[$key] ?? null);
        if ($real !== null && $real !== false && $real !== '') return $real;
        return self::$vars[$key] ?? $default;
    }
}
