<?php
declare(strict_types=1);

use PHPMailer\PHPMailer\PHPMailer;

final class OrderEmail
{
    public static function sendConfirmation(array $order, array $config): bool
    {
        try {
            $autoload = dirname(__DIR__) . '/vendor/autoload.php';
            if (!is_file($autoload)) {
                throw new RuntimeException('Composer dependencies are not installed');
            }
            require_once $autoload;

            $required = [
                'smtp_host' => $config['smtp_host'] ?? '',
                'smtp_username' => $config['smtp_username'] ?? '',
                'smtp_password' => $config['smtp_password'] ?? '',
                'from_email' => $config['from_email'] ?? '',
            ];
            foreach ($required as $key => $value) {
                if (!is_string($value) || trim($value) === '') {
                    throw new RuntimeException('Missing SMTP configuration: ' . $key);
                }
            }
            if (!filter_var($required['from_email'], FILTER_VALIDATE_EMAIL)) {
                throw new RuntimeException('SMTP_FROM_EMAIL is not a valid email address');
            }

            $encryption = $config['smtp_encryption'] ?? 'tls';
            if (!in_array($encryption, ['tls', 'ssl'], true)) {
                throw new RuntimeException('SMTP_ENCRYPTION must be tls or ssl');
            }
            $port = (int)($config['smtp_port'] ?? 587);
            if ($port < 1 || $port > 65535) {
                throw new RuntimeException('SMTP_PORT must be between 1 and 65535');
            }

            $mailer = new PHPMailer(true);
            $mailer->isSMTP();
            $mailer->Host = $required['smtp_host'];
            $mailer->Port = $port;
            $mailer->SMTPAuth = true;
            $mailer->Username = $required['smtp_username'];
            $mailer->Password = $required['smtp_password'];
            $mailer->SMTPSecure = $encryption;
            $mailer->Timeout = 12;
            $mailer->CharSet = PHPMailer::CHARSET_UTF8;
            $mailer->setFrom($required['from_email'], (string)($config['from_name'] ?? 'Nagoya Cravings'));
            $mailer->addAddress($order['email'], $order['customerName']);
            $mailer->isHTML(true);
            $mailer->Subject = 'Order confirmed — ' . $order['orderNo'];
            $mailer->Body = self::renderHtml($order);
            $mailer->AltBody = self::renderText($order);
            $mailer->send();
            return true;
        } catch (Throwable $error) {
            error_log('Order confirmation email failed: ' . $error->getMessage());
            return false;
        }
    }

    private static function escape(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    private static function renderHtml(array $order): string
    {
        $items = '';
        foreach ($order['items'] as $item) {
            $items .= '<tr>'
                . '<td style="padding:12px 8px;border-bottom:1px solid #e5e7eb;">' . self::escape($item['name']) . '</td>'
                . '<td style="padding:12px 8px;border-bottom:1px solid #e5e7eb;text-align:center;">' . (int)$item['qty'] . '</td>'
                . '<td style="padding:12px 8px;border-bottom:1px solid #e5e7eb;text-align:right;">¥' . number_format((int)$item['unitPrice']) . '</td>'
                . '<td style="padding:12px 8px;border-bottom:1px solid #e5e7eb;text-align:right;">¥' . number_format((int)$item['lineTotal']) . '</td>'
                . '</tr>';
        }

        $payment = $order['paymentMethod'] === 'cod' ? 'Cash on Delivery' : 'PayPay';
        $address = self::escape($order['postalCode'] . ' ' . $order['address']);
        $trackingUrl = self::escape($order['trackingUrl']);
        $appName = self::escape((string)$order['appName']);
        $createdAt = self::escape($order['createdAt']);

        return '<!doctype html><html><body style="margin:0;background:#f3f6f5;font-family:Arial,sans-serif;color:#1f2937;">'
            . '<div style="max-width:680px;margin:24px auto;padding:0 14px;">'
            . '<div style="overflow:hidden;border-radius:16px;background:#fff;border:1px solid #e5e7eb;">'
            . '<div style="padding:28px 30px;background:#087a58;color:#fff;">'
            . '<div style="font-size:13px;letter-spacing:1.4px;text-transform:uppercase;color:#d4efdf;">' . $appName . '</div>'
            . '<h1 style="margin:12px 0 6px;font-size:25px;">Order confirmed</h1>'
            . '<div style="color:#e5f6ee;">Thank you, ' . self::escape($order['customerName']) . ' — we received your order.</div>'
            . '</div><div style="padding:26px 30px;">'
            . '<div style="display:flex;justify-content:space-between;gap:16px;margin-bottom:22px;">'
            . '<div><div style="font-size:12px;color:#6b7280;">INVOICE</div><strong>' . self::escape($order['orderNo']) . '</strong></div>'
            . '<div style="text-align:right;"><div style="font-size:12px;color:#6b7280;">ORDER DATE</div><strong>' . $createdAt . '</strong></div>'
            . '</div><table style="width:100%;border-collapse:collapse;font-size:14px;">'
            . '<thead><tr style="color:#6b7280;text-align:left;"><th style="padding:10px 8px;">Item</th><th style="padding:10px 8px;text-align:center;">Qty</th><th style="padding:10px 8px;text-align:right;">Price</th><th style="padding:10px 8px;text-align:right;">Amount</th></tr></thead>'
            . '<tbody>' . $items . '</tbody></table>'
            . '<div style="max-width:290px;margin:18px 0 22px auto;font-size:14px;">'
            . '<div style="display:flex;justify-content:space-between;padding:5px 0;"><span>Subtotal</span><span>¥' . number_format((int)$order['subtotal']) . '</span></div>'
            . '<div style="display:flex;justify-content:space-between;padding:5px 0;"><span>Delivery</span><span>¥' . number_format((int)$order['deliveryFee']) . '</span></div>'
            . '<div style="display:flex;justify-content:space-between;padding:12px 0;border-top:2px solid #e5e7eb;font-size:18px;font-weight:bold;"><span>Total</span><span>¥' . number_format((int)$order['total']) . '</span></div></div>'
            . '<div style="padding:16px;border-radius:10px;background:#f3f6f5;font-size:14px;line-height:1.7;">'
            . '<strong>Delivery details</strong><br>' . self::escape($order['customerName']) . '<br>' . $address . '<br>' . self::escape($order['phone'])
            . '<br><strong>Payment:</strong> ' . self::escape($payment) . ' (pending)'
            . '</div><div style="margin-top:26px;text-align:center;">'
            . '<a href="' . $trackingUrl . '" style="display:inline-block;padding:14px 24px;border-radius:9px;background:#0e9f6e;color:#fff;text-decoration:none;font-weight:bold;">Track your order</a>'
            . '<p style="margin:12px 0 0;font-size:12px;color:#6b7280;">Use this link anytime to see the latest order status.</p>'
            . '</div></div></div><p style="text-align:center;color:#6b7280;font-size:12px;">Thank you for shopping with ' . $appName . '.</p></div>'
            . '</body></html>';
    }

    private static function renderText(array $order): string
    {
        $lines = [
            'Order confirmed: ' . $order['orderNo'],
            'Thank you, ' . $order['customerName'] . '.',
            '',
        ];
        foreach ($order['items'] as $item) {
            $lines[] = $item['name'] . ' x ' . $item['qty'] . ' — ¥' . number_format((int)$item['lineTotal']);
        }
        $lines[] = '';
        $lines[] = 'Subtotal: ¥' . number_format((int)$order['subtotal']);
        $lines[] = 'Delivery: ¥' . number_format((int)$order['deliveryFee']);
        $lines[] = 'Total: ¥' . number_format((int)$order['total']);
        $lines[] = '';
        $lines[] = 'Track your order: ' . $order['trackingUrl'];
        return implode("\n", $lines);
    }
}
