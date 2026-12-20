<?php
/**
 * Plugin Name: ICOS – رزرو آنلاین نوبت
 * Description: رزرو آنلاین نوبت کلینیک دکتر ایرانمنش با نوبت‌های خالیِ زندهٔ پرتال: انتخاب خدمت، روز (تاریخ شمسی) و ساعت، ثبت مشخصات و ثبت خودکار بیمار در CRM پرتال. همهٔ مرحله‌ها از «تنظیمات ← رزرو آنلاین ICOS» مدیریت می‌شود.
 * Version: 1.0.0
 * Requires at least: 5.8
 * Requires PHP: 7.4
 * Text Domain: icos-booking
 *
 * استفاده: کد کوتاه [icos_reservation] را در هر برگه بگذارید.
 * جزئیات: فایل readme.txt
 */
if (!defined('ABSPATH')) exit;

const ICOS_BK_VERSION = '1.0.0';
const ICOS_BK_OPTION = 'icos_booking_opts';
const ICOS_BK_SERVICES = ['surgery' => 'جراحی چاقی', 'therapy' => 'جراحی درمانی (فتق، کیسه صفرا)', 'ampoule' => 'آمپول لاغری', 'nutrition' => 'تغذیه', 'beauty' => 'زیبایی'];

function icos_bk_defaults() {
  return [
    'portal_url' => 'https://portal.doctoriranmanesh.com',
    'closed' => 0,
    'closed_message' => 'نوبت‌گیری آنلاین موقتاً بسته است. لطفاً با کلینیک تماس بگیرید.',
    'title' => 'رزرو آنلاین نوبت',
    'intro' => 'خدمت، روز و ساعت را انتخاب کنید. بعد از ثبت، پذیرش کلینیک برای تأیید نهایی با شما تماس می‌گیرد.',
    'step_service' => '۱. خدمت',
    'step_day' => '۲. روز',
    'step_time' => '۳. ساعت',
    'step_details' => '۴. مشخصات شما',
    'name_label' => 'نام و نام خانوادگی',
    'phone_label' => 'شمارهٔ موبایل',
    'note_enabled' => 1,
    'note_label' => 'توضیح (اختیاری)',
    'terms_enabled' => 0,
    'terms_text' => 'قوانین و شرایط رزرو را می‌پذیرم.',
    'button_text' => 'ثبت درخواست نوبت',
    'success_title' => 'درخواست شما ثبت شد',
    'success_text' => 'این زمان تا ۴۸ ساعت برای شما نگه داشته می‌شود. پذیرش کلینیک برای تأیید نهایی با شما تماس می‌گیرد.',
    'empty_text' => 'در حال حاضر نوبت خالی آنلاین نیست. لطفاً با کلینیک تماس بگیرید.',
    'days_ahead' => 21,
    'color' => '#1f3a60',
    'services' => array_keys(ICOS_BK_SERVICES),
    'labels' => [],
  ];
}

function icos_bk_opts() {
  $o = get_option(ICOS_BK_OPTION, []);
  $o = array_merge(icos_bk_defaults(), is_array($o) ? $o : []);
  if (!is_array($o['services'])) $o['services'] = [];
  if (!is_array($o['labels'])) $o['labels'] = [];
  return $o;
}

function icos_bk_sanitize($in) {
  $d = icos_bk_defaults();
  $in = is_array($in) ? $in : [];
  $out = [];
  foreach (['title','step_service','step_day','step_time','step_details','name_label','phone_label','note_label','button_text','success_title','terms_text'] as $k) {
    $out[$k] = isset($in[$k]) && trim($in[$k]) !== '' ? sanitize_text_field(wp_unslash($in[$k])) : $d[$k];
  }
  foreach (['intro','closed_message','success_text','empty_text'] as $k) {
    $out[$k] = isset($in[$k]) && trim($in[$k]) !== '' ? sanitize_textarea_field(wp_unslash($in[$k])) : $d[$k];
  }
  $url = isset($in['portal_url']) ? esc_url_raw(trim(wp_unslash($in['portal_url'])), ['https']) : '';
  $out['portal_url'] = $url !== '' ? untrailingslashit($url) : $d['portal_url'];
  foreach (['closed','note_enabled','terms_enabled'] as $k) $out[$k] = empty($in[$k]) ? 0 : 1;
  $out['days_ahead'] = max(1, min(21, (int) ($in['days_ahead'] ?? $d['days_ahead'])));
  $c = isset($in['color']) ? sanitize_hex_color(wp_unslash($in['color'])) : '';
  $out['color'] = $c ? $c : $d['color'];
  $out['services'] = array_values(array_intersect(array_keys(ICOS_BK_SERVICES), isset($in['services']) && is_array($in['services']) ? array_map('sanitize_key', $in['services']) : []));
  $out['labels'] = [];
  foreach (ICOS_BK_SERVICES as $k => $v) {
    $l = isset($in['labels'][$k]) ? sanitize_text_field(wp_unslash($in['labels'][$k])) : '';
    if ($l !== '' && $l !== $v) $out['labels'][$k] = $l;
  }
  return $out;
}

add_action('admin_init', function () {
  register_setting('icos_booking_group', ICOS_BK_OPTION, ['sanitize_callback' => 'icos_bk_sanitize']);
});

add_action('admin_menu', function () {
  add_options_page('رزرو آنلاین ICOS', 'رزرو آنلاین ICOS', 'manage_options', 'icos-booking', 'icos_bk_settings_page');
});

add_filter('plugin_action_links_' . plugin_basename(__FILE__), function ($links) {
  array_unshift($links, '<a href="' . esc_url(admin_url('options-general.php?page=icos-booking')) . '">تنظیمات</a>');
  return $links;
});

function icos_bk_field_text($o, $key, $label, $textarea = false) {
  $name = ICOS_BK_OPTION . '[' . $key . ']';
  echo '<tr><th scope="row"><label for="icos-' . esc_attr($key) . '">' . esc_html($label) . '</label></th><td>';
  if ($textarea) echo '<textarea id="icos-' . esc_attr($key) . '" name="' . esc_attr($name) . '" rows="3" class="large-text">' . esc_textarea($o[$key]) . '</textarea>';
  else echo '<input id="icos-' . esc_attr($key) . '" name="' . esc_attr($name) . '" type="text" class="regular-text" value="' . esc_attr($o[$key]) . '">';
  echo '</td></tr>';
}

function icos_bk_settings_page() {
  if (!current_user_can('manage_options')) return;
  $o = icos_bk_opts();
  $n = ICOS_BK_OPTION;
  echo '<div class="wrap" dir="rtl"><h1>رزرو آنلاین ICOS</h1>';
  echo '<p>کد کوتاه <code>[icos_reservation]</code> را در هر برگه بگذارید. نوبت‌های خالی زنده از پرتال کلینیک می‌آیند و هر رزرو همان لحظه در CRM پرتال (مراجع + سرنخ با منبع «فرم سایت») و پنل بیمار ثبت می‌شود.</p>';
  echo '<form method="post" action="options.php">';
  settings_fields('icos_booking_group');

  echo '<h2>اتصال و وضعیت</h2><table class="form-table" role="presentation">';
  icos_bk_field_text($o, 'portal_url', 'نشانی پرتال (فقط https)');
  echo '<tr><th scope="row">وضعیت</th><td><label><input type="checkbox" name="' . esc_attr($n) . '[closed]" value="1"' . checked($o['closed'], 1, false) . '> نوبت‌گیری آنلاین بسته باشد</label></td></tr>';
  icos_bk_field_text($o, 'closed_message', 'پیام زمان بسته بودن', true);
  echo '</table>';

  echo '<h2>خدمت‌ها</h2><table class="form-table" role="presentation"><tr><th scope="row">خدمت‌های قابل رزرو</th><td>';
  foreach (ICOS_BK_SERVICES as $k => $v) {
    $label = $o['labels'][$k] ?? '';
    echo '<p><label><input type="checkbox" name="' . esc_attr($n) . '[services][]" value="' . esc_attr($k) . '"' . checked(in_array($k, $o['services'], true), true, false) . '> ' . esc_html($v) . '</label> ';
    echo '— نام نمایشی: <input type="text" name="' . esc_attr($n) . '[labels][' . esc_attr($k) . ']" value="' . esc_attr($label) . '" placeholder="' . esc_attr($v) . '" class="regular-text"></p>';
  }
  echo '</td></tr>';
  echo '<tr><th scope="row"><label for="icos-days">چند روز آینده نمایش داده شود (۱ تا ۲۱)</label></th><td><input id="icos-days" type="number" min="1" max="21" name="' . esc_attr($n) . '[days_ahead]" value="' . esc_attr($o['days_ahead']) . '"></td></tr>';
  echo '</table>';

  echo '<h2>متن‌ها و مرحله‌ها</h2><table class="form-table" role="presentation">';
  icos_bk_field_text($o, 'title', 'عنوان');
  icos_bk_field_text($o, 'intro', 'توضیح بالای فرم', true);
  icos_bk_field_text($o, 'step_service', 'عنوان مرحلهٔ خدمت');
  icos_bk_field_text($o, 'step_day', 'عنوان مرحلهٔ روز');
  icos_bk_field_text($o, 'step_time', 'عنوان مرحلهٔ ساعت');
  icos_bk_field_text($o, 'step_details', 'عنوان مرحلهٔ مشخصات');
  icos_bk_field_text($o, 'name_label', 'برچسب نام');
  icos_bk_field_text($o, 'phone_label', 'برچسب موبایل');
  echo '<tr><th scope="row">فیلد توضیح</th><td><label><input type="checkbox" name="' . esc_attr($n) . '[note_enabled]" value="1"' . checked($o['note_enabled'], 1, false) . '> نمایش فیلد توضیح</label></td></tr>';
  icos_bk_field_text($o, 'note_label', 'برچسب توضیح');
  echo '<tr><th scope="row">پذیرش شرایط</th><td><label><input type="checkbox" name="' . esc_attr($n) . '[terms_enabled]" value="1"' . checked($o['terms_enabled'], 1, false) . '> تیک «پذیرش شرایط» اجباری باشد</label></td></tr>';
  icos_bk_field_text($o, 'terms_text', 'متن پذیرش شرایط');
  icos_bk_field_text($o, 'button_text', 'متن دکمهٔ ثبت');
  icos_bk_field_text($o, 'success_title', 'عنوان پیام موفقیت');
  icos_bk_field_text($o, 'success_text', 'متن پیام موفقیت', true);
  icos_bk_field_text($o, 'empty_text', 'متن زمانی که نوبت خالی نیست', true);
  echo '</table>';

  echo '<h2>ظاهر</h2><table class="form-table" role="presentation"><tr><th scope="row"><label for="icos-color">رنگ اصلی</label></th><td><input id="icos-color" type="text" name="' . esc_attr($n) . '[color]" value="' . esc_attr($o['color']) . '" class="regular-text" placeholder="#1f3a60"> <span class="description">کد رنگ، مثل #1f3a60</span></td></tr></table>';

  submit_button('ذخیرهٔ تنظیمات');
  echo '</form></div>';
}

add_shortcode('icos_reservation', function () {
  $o = icos_bk_opts();
  wp_enqueue_style('icos-booking', plugins_url('assets/booking.css', __FILE__), [], ICOS_BK_VERSION);
  wp_enqueue_script('icos-booking', plugins_url('assets/booking.js', __FILE__), [], ICOS_BK_VERSION, true);
  $services = [];
  foreach (ICOS_BK_SERVICES as $k => $v) if (in_array($k, $o['services'], true)) $services[$k] = $o['labels'][$k] ?? $v;
  $cfg = [
    'portal' => $o['portal_url'], 'closed' => (bool) $o['closed'], 'services' => $services, 'daysAhead' => (int) $o['days_ahead'],
    'text' => [
      'title' => $o['title'], 'intro' => $o['intro'], 'closed' => $o['closed_message'], 'stepService' => $o['step_service'], 'stepDay' => $o['step_day'],
      'stepTime' => $o['step_time'], 'stepDetails' => $o['step_details'], 'name' => $o['name_label'], 'phone' => $o['phone_label'],
      'noteOn' => (bool) $o['note_enabled'], 'note' => $o['note_label'], 'termsOn' => (bool) $o['terms_enabled'], 'terms' => $o['terms_text'],
      'button' => $o['button_text'], 'successTitle' => $o['success_title'], 'success' => $o['success_text'], 'empty' => $o['empty_text'],
    ],
  ];
  $color = sanitize_hex_color($o['color']) ?: '#1f3a60';
  return '<div class="icos-bk" dir="rtl" style="--icos-main:' . esc_attr($color) . '" data-config="' . esc_attr(wp_json_encode($cfg)) . '"><noscript>برای رزرو آنلاین جاوااسکریپت را فعال کنید.</noscript></div>';
});
