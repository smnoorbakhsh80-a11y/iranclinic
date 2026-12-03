"""Privacy-preserving monthly summaries from manager-uploaded CRM workbooks."""

import datetime
import io
import json
import math
import re
import zipfile
import xml.etree.ElementTree as ET

import icos


MAX_WORKBOOK_BYTES = 12 * 1024 * 1024
MAX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024
MAX_WORKBOOK_ROWS = 100_000
MAX_REPORTS = 36
MAIN_NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REL_NS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
PACKAGE_NS = "{http://schemas.openxmlformats.org/package/2006/relationships}"


class CrmInputError(ValueError):
    """A safe, user-facing CRM workbook validation failure."""


def _read_workbook(content):
    if not isinstance(content, bytes) or not content:
        raise CrmInputError("فایل خالی است.")
    if len(content) > MAX_WORKBOOK_BYTES:
        raise CrmInputError("حجم فایل باید حداکثر ۱۲ مگابایت باشد.")
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            if len(archive.infolist()) > 1000 or sum(
                item.file_size for item in archive.infolist()
            ) > MAX_UNCOMPRESSED_BYTES:
                raise CrmInputError("ساختار یا حجم بازشده‌ی فایل از حد مجاز بیشتر است.")
            workbook_xml = ET.fromstring(archive.read("xl/workbook.xml"))
            relationships_xml = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
            sheets = workbook_xml.find(f"{MAIN_NS}sheets")
            if sheets is None:
                raise CrmInputError("فایل، تب قابل‌خواندن ندارد.")
            relationships = {
                item.attrib["Id"]: item.attrib["Target"]
                for item in relationships_xml.findall(f"{PACKAGE_NS}Relationship")
            }
            visible_sheets = {
                sheet.attrib["name"]
                for sheet in sheets
                if sheet.attrib.get("state", "visible") == "visible"
                and "name" in sheet.attrib
            }
        tabs, _ = icos.read_xlsx(io.BytesIO(content))
    except CrmInputError:
        raise
    except (
        OSError, KeyError, ValueError, zipfile.BadZipFile, ET.ParseError,
        TypeError, IndexError,
    ) as exc:
        raise CrmInputError("فایل اکسل CRM خوانده نشد؛ فایل xlsx سالم انتخاب کنید.") from exc

    if not tabs or not visible_sheets:
        raise CrmInputError("فایل CRM تب قابل‌استفاده ندارد.")
    for tab_name in visible_sheets:
        if tab_name in tabs and len(tabs[tab_name]) > MAX_WORKBOOK_ROWS:
            raise CrmInputError("تعداد ردیف‌های فایل از حد مجاز بیشتر است.")
    return tabs, visible_sheets


def _safe_columns(tabs, visible_sheets):
    result = []
    for tab_name, rows in tabs.items():
        if tab_name not in visible_sheets or not rows:
            continue
        columns = []
        for index, value in enumerate(rows[0][:200]):
            label = str(value).strip() if value is not None else ""
            if label:
                columns.append({"index": index, "label": label[:100]})
        if columns:
            result.append({"name": tab_name, "columns": columns})
    if not result:
        raise CrmInputError("در ردیف اول تب‌های CRM سرستون معتبری پیدا نشد.")
    return result


def inspect_workbook(content):
    tabs, visible_sheets = _read_workbook(content)
    return {"tabs": _safe_columns(tabs, visible_sheets)}


def _month_key(value):
    normalized = icos.to_en(str(value or "").strip())
    match = re.fullmatch(r"(\d{4})\s*[/.-]\s*(\d{1,2})", normalized)
    if not match:
        raise CrmInputError("ماه را با قالب سال/ماه شمسی، مانند ۱۴۰۵/۰۸، وارد کنید.")
    year, month = map(int, match.groups())
    if not 1300 <= year <= 1600 or not 1 <= month <= 12:
        raise CrmInputError("سال یا ماه شمسی معتبر نیست.")
    return f"{year:04d}-{month:02d}", year, month


def _column_index(value, width, field_name, required=True):
    if value is None and not required:
        return None
    if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value < width:
        if required:
            raise CrmInputError(f"ستون «{field_name}» انتخاب نشده یا معتبر نیست.")
        return None
    return value


def _validate_header(row, index, field_name, accepted_terms):
    header = _normalized_key(_cell(row, index))
    if not any(_normalized_key(term) in header for term in accepted_terms):
        raise CrmInputError(
            f"ستون انتخاب‌شده برای «{field_name}» با سرستون مورد انتظار سازگار نیست."
        )


def _mapping_sheet(tabs, visible_sheets, mapping, name):
    if not isinstance(mapping, dict):
        raise CrmInputError(f"تنظیمات تب «{name}» کامل نیست.")
    sheet_name = mapping.get("sheet")
    if not isinstance(sheet_name, str) or sheet_name not in visible_sheets:
        raise CrmInputError(f"تب قابل‌نمایش «{name}» انتخاب نشده است.")
    rows = tabs.get(sheet_name)
    if not rows or not rows[0]:
        raise CrmInputError(f"تب «{name}» داده یا سرستون ندارد.")
    return rows, mapping


def _cell(row, index):
    if index is None or index >= len(row) or row[index] is None:
        return ""
    return str(row[index]).strip()


def _normalized_key(value):
    return re.sub(r"\s+", "", icos.to_en(str(value or "")).strip()).casefold()


def _is_excluded_service(value):
    normalized = _normalized_key(value)
    return any(term in normalized for term in (
        "آمپول", "تغذیه", "محصول", "پودر", "ampoule", "nutrition", "product",
    ))


def _safe_source(value):
    normalized = _normalized_key(value)
    categories = (
        ("اینستاگرام", ("اینستاگرام", "اینستا", "instagram")),
        ("دایرکت", ("دایرکت", "direct")),
        ("سایت", ("وبسایت", "سایت", "website", "web")),
        ("گوگل", ("گوگل", "google")),
        ("تبلیغات", ("تبلیغ", "کمپین", "advert")),
        ("معرفی", ("معرف", "ارجاع", "referral")),
        ("تماس مستقیم", ("تماس", "تلفن", "call")),
        ("واتساپ", ("واتساپ", "whatsapp")),
        ("تلگرام", ("تلگرام", "telegram")),
        ("پیامک", ("پیامک", "sms")),
        ("مراجعه حضوری", ("حضوری", "مراجعه", "walkin")),
        ("دیوار", ("دیوار", "divar")),
        ("ایمیل", ("ایمیل", "email")),
    )
    for label, terms in categories:
        if any(_normalized_key(term) in normalized for term in terms):
            return label
    return "سایر/نامشخص"


_PROVINCES = {
    _normalized_key(name): name for name in (
        "آذربایجان شرقی", "آذربایجان غربی", "اردبیل", "اصفهان", "البرز",
        "ایلام", "بوشهر", "تهران", "چهارمحال و بختیاری", "خراسان جنوبی",
        "خراسان رضوی", "خراسان شمالی", "خوزستان", "زنجان", "سمنان",
        "سیستان و بلوچستان", "فارس", "قزوین", "قم", "کردستان", "کرمان",
        "کرمانشاه", "کهگیلویه و بویراحمد", "گلستان", "گیلان", "لرستان",
        "مازندران", "مرکزی", "هرمزگان", "همدان", "یزد",
    )
}


def _safe_province(value):
    return _PROVINCES.get(_normalized_key(value), "")


def _safe_operation_type(value):
    normalized = _normalized_key(value)
    categories = (
        ("مینی‌بای‌پس", ("مینیبایپس", "mini bypass")),
        ("بای‌پس", ("بایپس", "bypass")),
        ("اسلیو", ("اسلیو", "sleeve")),
        ("ساسی", ("ساسی", "sasi")),
        ("پلیکیشن", ("پلیکیشن", "plic")),
        ("حلقه", ("حلقه", "band")),
        ("بالون", ("بالون", "balloon")),
        ("ابدومینوپلاستی", ("ابدومینو", "abdominoplasty")),
        ("فتق", ("فتق", "hernia")),
        ("ترمیمی", ("ترمیم", "revision", "repair")),
    )
    for label, terms in categories:
        if any(_normalized_key(term) in normalized for term in terms):
            return label
    return "سایر/نامشخص"


def _parse_month_date(value):
    parsed = icos.parse_jalali_date(value)
    if parsed is not None:
        return parsed
    normalized = icos.to_en(str(value or "").strip())
    if not re.fullmatch(r"\d{4,6}(?:\.0+)?", normalized):
        return None
    try:
        serial = float(normalized)
    except ValueError:
        return None
    if not 20_000 <= serial <= 100_000:
        return None
    gregorian = datetime.datetime(1899, 12, 30) + datetime.timedelta(days=int(serial))
    return icos.g2j(gregorian.year, gregorian.month, gregorian.day)


def _ratio(numerator, denominator):
    return round(100 * numerator / denominator, 1) if denominator else None


def _distribution(values):
    counts = {}
    for value in values:
        label = value or "نامشخص"
        counts[label] = counts.get(label, 0) + 1
    return [
        {"label": label, "count": count}
        for label, count in sorted(counts.items(), key=lambda item: (-item[1], item[0]))[:50]
    ]


def analyze_workbook(content, config):
    tabs, visible_sheets = _read_workbook(content)
    month_key, year, month = _month_key(config.get("month") if isinstance(config, dict) else "")
    if not isinstance(config, dict):
        raise CrmInputError("تنظیمات گزارش کامل نیست.")
    admissions_rows, admissions_map = _mapping_sheet(
        tabs, visible_sheets, config.get("admissions"), "پذیرش"
    )
    operations_rows, operations_map = _mapping_sheet(
        tabs, visible_sheets, config.get("operations"), "عمل"
    )

    admission_id_index = _column_index(
        admissions_map.get("id"), len(admissions_rows[0]), "شناسه‌ی یکتا"
    )
    service_index = _column_index(
        admissions_map.get("service"), len(admissions_rows[0]), "نوع خدمت"
    )
    admission_date_index = _column_index(
        admissions_map.get("date"), len(admissions_rows[0]), "تاریخ پذیرش"
    )
    source_index = _column_index(
        admissions_map.get("source"), len(admissions_rows[0]), "منبع ارجاع", required=False
    )
    bmi_index = _column_index(
        admissions_map.get("bmi"), len(admissions_rows[0]), "BMI", required=False
    )
    province_index = _column_index(
        admissions_map.get("province"), len(admissions_rows[0]), "استان", required=False
    )
    operation_id_index = _column_index(
        operations_map.get("id"), len(operations_rows[0]), "شناسه‌ی یکتای عمل"
    )
    date_index = _column_index(
        operations_map.get("date"), len(operations_rows[0]), "تاریخ نوبت عمل"
    )
    type_index = _column_index(
        operations_map.get("type"), len(operations_rows[0]), "نوع عمل"
    )
    _validate_header(
        admissions_rows[0], service_index, "نوع خدمت",
        ("خدمت", "پذیرش", "service", "department", "نوع"),
    )
    _validate_header(
        admissions_rows[0], admission_date_index, "تاریخ پذیرش",
        ("تاریخپذیرش", "تاریخ مراجعه", "تاریخ ویزیت", "تاریخرجوع", "admissiondate", "visitdate"),
    )
    if source_index is not None:
        _validate_header(
            admissions_rows[0], source_index, "منبع ارجاع",
            ("منبع", "ارجاع", "معرف", "source", "referral"),
        )
    if bmi_index is not None:
        _validate_header(
            admissions_rows[0], bmi_index, "BMI",
            ("bmi", "شاخصتوده"),
        )
    if province_index is not None:
        _validate_header(
            admissions_rows[0], province_index, "استان",
            ("استان", "province"),
        )
    _validate_header(
        operations_rows[0], date_index, "تاریخ نوبت عمل",
        ("نوبتعمل", "تاریخعمل", "surgerydate", "scheduleddate"),
    )
    _validate_header(
        operations_rows[0], type_index, "نوع عمل",
        ("نوععمل", "نوعجراحی", "surgerytype", "procedure"),
    )

    people = {}
    admission_row_count = 0
    admission_input_rows = 0
    invalid_admission_dates = 0
    admission_other_month_rows = 0
    missing_admission_ids = 0
    missing_service_rows = 0
    for row in admissions_rows[1:]:
        if not any(str(value or "").strip() for value in row):
            continue
        admission_input_rows += 1
        parsed_date = _parse_month_date(_cell(row, admission_date_index))
        if parsed_date is None:
            invalid_admission_dates += 1
            continue
        if parsed_date // 100 != year * 100 + month:
            admission_other_month_rows += 1
            continue
        admission_row_count += 1
        patient_id = _normalized_key(_cell(row, admission_id_index))
        if not patient_id:
            missing_admission_ids += 1
            continue
        person = people.setdefault(patient_id, {
            "eligible": False, "source": "", "province": "", "bmi": "",
        })
        service = _cell(row, service_index)
        if not service:
            missing_service_rows += 1
            continue
        if _is_excluded_service(service):
            continue
        person["eligible"] = True
        if source_index is not None and not person["source"]:
            person["source"] = _safe_source(_cell(row, source_index))
        if province_index is not None and not person["province"]:
            person["province"] = _safe_province(_cell(row, province_index))
        if bmi_index is not None and not person["bmi"]:
            person["bmi"] = _cell(row, bmi_index)

    eligible_people = [person for person in people.values() if person["eligible"]]
    valid_bmi = []
    bmi_bands = {"زیر ۳۲": 0, "۳۲ تا کمتر از ۴۰": 0, "۴۰ و بیشتر": 0, "ثبت‌نشده/نامعتبر": 0}
    for person in eligible_people:
        value = icos.to_en(person["bmi"]).strip()
        try:
            bmi = float(value.replace(",", "")) if value else math.nan
        except ValueError:
            bmi = math.nan
        if not math.isfinite(bmi) or not 5 <= bmi <= 100:
            bmi_bands["ثبت‌نشده/نامعتبر"] += 1
        elif bmi < 32:
            bmi_bands["زیر ۳۲"] += 1
            valid_bmi.append(bmi)
        elif bmi < 40:
            bmi_bands["۳۲ تا کمتر از ۴۰"] += 1
            valid_bmi.append(bmi)
        else:
            bmi_bands["۴۰ و بیشتر"] += 1
            valid_bmi.append(bmi)

    operation_events = {}
    missing_operation_ids = 0
    invalid_operation_dates = 0
    for row in operations_rows[1:]:
        if not any(str(value or "").strip() for value in row):
            continue
        parsed_date = _parse_month_date(_cell(row, date_index))
        if parsed_date is None:
            invalid_operation_dates += 1
            continue
        if parsed_date // 100 != year * 100 + month:
            continue
        patient_id = _normalized_key(_cell(row, operation_id_index))
        if not patient_id:
            missing_operation_ids += 1
            continue
        surgery_type = _safe_operation_type(_cell(row, type_index))
        event_key = (patient_id, parsed_date, surgery_type)
        operation_events.setdefault(event_key, {
            "patient": patient_id, "type": surgery_type,
        })

    events = list(operation_events.values())
    operated_patients = {event["patient"] for event in events}
    matched_patients = operated_patients.intersection(
        patient_id for patient_id, person in people.items() if person["eligible"]
    )
    operation_types = {}
    for event in events:
        bucket = operation_types.setdefault(event["type"], {"procedures": 0, "patients": set()})
        bucket["procedures"] += 1
        bucket["patients"].add(event["patient"])

    source_counts = _distribution([person["source"] for person in eligible_people])
    province_counts = _distribution([person["province"] for person in eligible_people])
    operation_type_counts = [
        {"label": label, "procedures": item["procedures"], "patients": len(item["patients"])}
        for label, item in sorted(
            operation_types.items(), key=lambda item: (-item[1]["procedures"], item[0])
        )
    ]
    report = {
        "month": month_key,
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"),
        "admissions": {
            "rows": admission_row_count,
            "inputRows": admission_input_rows,
            "invalidDateRows": invalid_admission_dates,
            "otherMonthRows": admission_other_month_rows,
            "uniquePatients": len(people),
            "eligibleUniquePatients": len(eligible_people),
            "excludedUniquePatients": len(people) - len(eligible_people),
            "missingPatientIdRows": missing_admission_ids,
            "missingServiceRows": missing_service_rows,
            "eligibleShareOfUniquePct": _ratio(len(eligible_people), len(people)),
            "sourceMissing": sum(not person["source"] for person in eligible_people),
            "sourceMissingPct": _ratio(
                sum(not person["source"] for person in eligible_people), len(eligible_people)
            ),
            "sourceFieldSelected": source_index is not None,
            "provinceMissing": sum(not person["province"] for person in eligible_people),
            "provinceMissingPct": _ratio(
                sum(not person["province"] for person in eligible_people), len(eligible_people)
            ),
            "provinceFieldSelected": province_index is not None,
            "bmiBands": [
                {"label": label, "count": count}
                for label, count in bmi_bands.items()
            ],
            "bmiRecordedCount": len(valid_bmi),
            "sources": source_counts,
            "provinces": province_counts,
        },
        "operations": {
            "scheduledProcedures": len(events),
            "uniquePatients": len(operated_patients),
            "matchedPatients": len(matched_patients),
            "conversionPct": _ratio(len(matched_patients), len(eligible_people)),
            "types": operation_type_counts,
            "missingPatientIdRows": missing_operation_ids,
            "invalidDateRows": invalid_operation_dates,
            "monthBasis": "تاریخ نوبت عمل",
        },
        "sampleWarning": len(eligible_people) < 30,
    }
    return report


def save_report(directory, report, *, replace=False):
    month_key = report.get("month", "")
    if not re.fullmatch(r"\d{4}-\d{2}", month_key):
        raise CrmInputError("ماه گزارش برای ذخیره معتبر نیست.")
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"{month_key}.json"
    if path.exists() and not replace:
        raise FileExistsError("برای این ماه گزارش ثبت شده است؛ برای جایگزینی تأیید کنید.")
    serialized = json.dumps(report, ensure_ascii=False, separators=(",", ":"))
    temporary = path.with_suffix(".json.tmp")
    temporary.write_text(serialized, encoding="utf-8")
    temporary.replace(path)
    return path


def load_reports(directory):
    if not directory.exists():
        return []
    reports = []
    for path in sorted(directory.glob("????-??.json"))[-MAX_REPORTS:]:
        if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])\.json", path.name):
            continue
        try:
            report = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise CrmInputError("یکی از خلاصه‌های ماهانه خوانده نشد؛ فایل گزارش را بررسی کنید.") from exc
        if not isinstance(report, dict) or report.get("month") != path.stem:
            raise CrmInputError("ساختار یکی از خلاصه‌های ماهانه معتبر نیست.")
        reports.append(report)
    return reports
