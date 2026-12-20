<?php
/**
 * Plugin Name: ICOS – بارگذاری مدارک بیمار
 * Description: فرم بارگذاری مدارک قبل از عمل با لینک اختصاصی هر بیمار (?t=…) و سرویس خصوصی برای پرتال کلینیک.
 * Version: 1.1.0
 *
 * نوبت‌گیری: کد کوتاه [icos_booking] نوبت‌های خالی پرتال را داخل برگه نشان می‌دهد (قاب به /book پرتال)؛ درخواست‌ها به صورت نگه‌داشتن موقت ۴۸ ساعته در پرتال می‌نشینند و پذیرش تأیید می‌کند.
 *   نشانی پرتال را با فیلتر icos_booking_origin عوض کنید؛ پیش‌فرض https://portal.doctoriranmanesh.com
 *
 * نصب: این فایل را در wp-content/plugins/icos-intake/ بگذارید و فعال کنید؛ برگه‌ای با کد کوتاه [icos_upload] بسازید
 * (نشانی آن را در پرتال «مدارک دریافتی از سایت ← تنظیمات» وارد کنید).
 * کلید پرتال: با wp-cli بسازید و فقط در متغیر محیطی CLINIC_SITE_TOKEN رایانهٔ پرتال بگذارید:
 *   wp option update icos_intake_token "$(openssl rand -hex 32)"
 * فایل‌ها بیرون از دسترس عمومی نگه داشته می‌شوند و بعد از ۳۰ روز پاک می‌شوند. هیچ نام یا شمارهٔ بیماری روی سایت ثبت نمی‌شود؛
 * فقط توکن تصادفی لینک، نوع مدرک و فایل. اتصال توکن به بیمار فقط داخل پرتال است.
 */
if (!defined('ABSPATH')) exit;

const ICOS_TYPES = ['endoscopy' => 'اندوسکوپی', 'sono' => 'سونوگرافی', 'blood' => 'آزمایش خون', 'echo' => 'اکو / قلب', 'body' => 'بادی‌آنالیز', 'selfie' => 'سلفی', 'endo-ok' => 'تأییدیهٔ اندو', 'other' => 'سایر مدارک'];
const ICOS_MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic'];
const ICOS_MAX = 10485760;

function icos_dir() { $u = wp_upload_dir(); $d = trailingslashit($u['basedir']) . 'icos-intake-private'; if (!is_dir($d)) { wp_mkdir_p($d); file_put_contents("$d/.htaccess", "Require all denied\nDeny from all\n"); file_put_contents("$d/index.html", ''); } return $d; }
function icos_digits($v) { return preg_replace('/\D/', '', strtr((string) wp_unslash($v), ['۰'=>'0','۱'=>'1','۲'=>'2','۳'=>'3','۴'=>'4','۵'=>'5','۶'=>'6','۷'=>'7','۸'=>'8','۹'=>'9'])); }
function icos_valid_token($t) { return is_string($t) && preg_match('/^[A-Za-z0-9_-]{24,64}$/', $t); }

add_shortcode('icos_booking', function () {
  $origin = esc_url(apply_filters('icos_booking_origin', 'https://portal.doctoriranmanesh.com'));
  $id = 'icos-book-' . wp_unique_id();
  $js = 'window.addEventListener("message",function(e){if(e.origin!==' . wp_json_encode(untrailingslashit($origin)) . ')return;var h=e.data&&e.data.icosBookHeight;if(h>0){var f=document.getElementById(' . wp_json_encode($id) . ');if(f)f.style.height=Math.min(h+8,2000)+"px";}});';
  return '<iframe id="' . esc_attr($id) . '" src="' . esc_url(trailingslashit($origin) . 'book') . '" title="نوبت‌گیری" loading="lazy" style="width:100%;height:560px;border:0;display:block" referrerpolicy="no-referrer"></iframe><script>' . $js . '</script>';
});

add_shortcode('icos_upload', function () {
  // دو حالت: با لینک اختصاصی (?t=...) یا بدون لینک با شمارهٔ موبایل و کد ملی؛ پرتال مدرک را با همین دو به پروندهٔ بیمار وصل می‌کند.
  $t = isset($_GET['t']) ? sanitize_text_field(wp_unslash($_GET['t'])) : '';
  $hasToken = icos_valid_token($t);
  if ($t !== '' && !$hasToken) return '<p>لینک بارگذاری معتبر نیست؛ لطفاً با کلینیک تماس بگیرید.</p>';
  $msg = '';
  if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['icos_nonce']) && wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['icos_nonce'])), 'icos_upload')) {
    $ip = 'icos_rl_' . md5($_SERVER['REMOTE_ADDR'] ?? '');
    $n = (int) get_transient($ip);
    $type = sanitize_key($_POST['doc_type'] ?? '');
    $f = $_FILES['doc'] ?? null;
    if ($n >= 20) $msg = 'تعداد بارگذاری زیاد است؛ کمی بعد دوباره تلاش کنید.';
    elseif (!isset(ICOS_TYPES[$type]) || !$f || $f['error'] !== UPLOAD_ERR_OK) $msg = 'نوع مدرک و فایل را انتخاب کنید.';
    elseif ($f['size'] > ICOS_MAX) $msg = 'حجم فایل باید کمتر از ۱۰ مگابایت باشد.';
    elseif (!$hasToken && (!preg_match('/^09\d{9}$/', icos_digits($_POST['mobile'] ?? '')) || !preg_match('/^\d{10}$/', icos_digits($_POST['national_code'] ?? '')))) $msg = 'شمارهٔ موبایل (۱۱ رقم، با ۰۹) و کد ملی (۱۰ رقم) را درست وارد کنید.';
    else {
      $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
      if (!in_array($mime, ICOS_MIME, true)) $msg = 'فقط PDF یا عکس (JPG، PNG، WEBP، HEIC) قابل قبول است.';
      else {
        $id = bin2hex(random_bytes(12));
        move_uploaded_file($f['tmp_name'], icos_dir() . "/$id.bin");
        $rows = get_option('icos_intake_rows', []);
        $who = $hasToken ? ['token' => $t] : ['phone' => icos_digits($_POST['mobile']), 'nationalCode' => icos_digits($_POST['national_code'])];
        $rows[] = $who + ['id' => $id, 'docType' => $type, 'fileName' => sanitize_file_name($f['name']), 'mime' => $mime, 'size' => (int) $f['size'], 'receivedAt' => gmdate('c')];
        update_option('icos_intake_rows', array_slice($rows, -2000), false);
        set_transient($ip, $n + 1, HOUR_IN_SECONDS);
        $msg = 'مدرک دریافت شد و بعد از بررسی کلینیک در پرونده‌تان ثبت می‌شود.';
      }
    }
  }
  ob_start(); ?>
  <form method="post" enctype="multipart/form-data" dir="rtl">
    <?php if ($msg) echo '<p>' . esc_html($msg) . '</p>'; ?>
    <?php if (!$hasToken) { ?>
    <label>شمارهٔ موبایل <input name="mobile" inputmode="numeric" maxlength="11" placeholder="09xxxxxxxxx" required></label>
    <label>کد ملی <input name="national_code" inputmode="numeric" maxlength="10" required></label>
    <?php } ?>
    <label>نوع مدرک <select name="doc_type" required><?php foreach (ICOS_TYPES as $k => $v) echo '<option value="' . esc_attr($k) . '">' . esc_html($v) . '</option>'; ?></select></label>
    <label>فایل <input type="file" name="doc" accept=".pdf,image/*" required></label>
    <?php wp_nonce_field('icos_upload', 'icos_nonce'); ?>
    <button type="submit">ارسال مدرک</button>
  </form>
  <?php return ob_get_clean();
});

function icos_auth(WP_REST_Request $r) {
  $key = (string) get_option('icos_intake_token', '');
  $h = (string) $r->get_header('authorization');
  return strlen($key) >= 32 && hash_equals('Bearer ' . $key, $h);
}
add_action('rest_api_init', function () {
  register_rest_route('icos/v1', '/uploads', ['methods' => 'GET', 'permission_callback' => 'icos_auth', 'callback' => function (WP_REST_Request $r) {
    $since = (string) $r->get_param('since');
    return array_values(array_filter(get_option('icos_intake_rows', []), fn($x) => !$since || strcmp($x['receivedAt'], $since) > 0));
  }]);
  register_rest_route('icos/v1', '/file/(?P<id>[a-f0-9]{24})', ['methods' => 'GET', 'permission_callback' => 'icos_auth', 'callback' => function (WP_REST_Request $r) {
    $id = $r['id']; $row = current(array_filter(get_option('icos_intake_rows', []), fn($x) => $x['id'] === $id));
    $p = icos_dir() . "/$id.bin";
    if (!$row || !is_file($p)) return new WP_Error('not_found', 'یافت نشد', ['status' => 404]);
    header('Content-Type: ' . $row['mime']); header('X-Content-Type-Options: nosniff'); header('Cache-Control: no-store');
    readfile($p); exit;
  }]);
});
// فرم‌های المنتور (درخواست مشاوره، BMI و …): هر ارسال برای پرتال نگه داشته می‌شود تا در «صندوق پیام بیماران» لید شود.
add_action('elementor_pro/forms/new_record', function ($record) {
  $f = []; foreach ((array) $record->get('fields') as $k => $v) $f[$k] = is_array($v) ? (string) ($v['value'] ?? '') : (string) $v;
  $find = function ($re) use ($f) { foreach ($f as $k => $v) if (preg_match($re, $k)) return sanitize_text_field($v); return ''; };
  $rows = get_option('icos_site_leads', []);
  $rows[] = ['id' => bin2hex(random_bytes(8)), 'form' => sanitize_text_field((string) $record->get_form_settings('form_name')), 'name' => $find('/name|نام/u'), 'phone' => preg_replace('/\D/', '', $find('/phone|tel|mobile|موبایل|تلفن/u')),
    'text' => mb_substr(implode(' · ', array_map(fn($k, $v) => "$k: " . sanitize_text_field($v), array_keys($f), $f)), 0, 1000), 'at' => gmdate('c')];
  update_option('icos_site_leads', array_slice($rows, -2000), false);
});
add_action('rest_api_init', function () {
  register_rest_route('icos/v1', '/leads', ['methods' => 'GET', 'permission_callback' => 'icos_auth', 'callback' => function (WP_REST_Request $r) {
    $since = (string) $r->get_param('since');
    return array_values(array_filter(get_option('icos_site_leads', []), fn($x) => !$since || strcmp($x['at'], $since) > 0));
  }]);
});
// پاک‌سازی روزانه: فایل‌های بیش از ۳۰ روز و لیدهای فرم بیش از ۹۰ روز.
add_action('icos_intake_cleanup', function () {
  $keep = []; foreach (get_option('icos_intake_rows', []) as $x) { if (strtotime($x['receivedAt']) < time() - 30 * DAY_IN_SECONDS) @unlink(icos_dir() . "/{$x['id']}.bin"); else $keep[] = $x; }
  update_option('icos_intake_rows', $keep, false);
  update_option('icos_site_leads', array_values(array_filter(get_option('icos_site_leads', []), fn($x) => strtotime($x['at']) > time() - 90 * DAY_IN_SECONDS)), false);
});
if (!wp_next_scheduled('icos_intake_cleanup')) wp_schedule_event(time(), 'daily', 'icos_intake_cleanup');
