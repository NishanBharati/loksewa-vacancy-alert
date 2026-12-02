"""Structured vacancy metadata, government level, and seat/qualification extractor."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from app.classifier.date_processor import (
    ExtractedDateField,
    extract_vacancy_dates,
    to_ascii_digits,
)
from app.classifier.position_matcher import match_target_positions, normalize_unicode_text

PROVINCE_ALIASES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("Koshi Province", ("koshi", "कोशी", "प्रदेश नं. १", "प्रदेश १")),
    ("Madhesh Province", ("madhesh", "मधेश", "मधेस", "जनकपुरधाम")),
    ("Bagmati Province", ("bagmati", "bagamati", "बागमती", "हेटौंडा")),
    ("Gandaki Province", ("gandaki", "गण्डकी", "पोखरा")),
    ("Lumbini Province", ("lumbini", "लुम्बिनी", "बुटवल", "दाङ")),
    ("Karnali Province", ("karnali", "कर्णाली", "वीरेन्द्रनगर", "सुर्खेत")),
    ("Sudurpashchim Province", ("sudurpashchim", "सुदूरपश्चिम", "धनगढी")),
)

AD_NUMBER_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"(?:वि\.?\s*नं\.?|विज्ञापन\s*(?:नं\.?|नम्बर)|Ad(?:vertisement)?\.?\s*No\.?)"
        r"\s*[:.\-]?\s*"
        r"(\d+(?:[-,]\d+)*[/\u0964]\d{2,4}[-]\d{2,4})",
        re.IGNORECASE,
    ),
    re.compile(
        r"(?<![/\d])(\d{2,6}(?:[-,]\d{1,6})*[/\u0964]\d{2,4}[-]\d{2,4})(?![/\d])"
    ),
)

LOCAL_BODY_RE = re.compile(
    r"([A-Za-z\u0900-\u097F\-]+(?:\s+[A-Za-z\u0900-\u097F\-]+){0,2}\s+"
    r"(?:गाउँपालिका|नगरपालिका|उपमहानगरपालिका|महानगरपालिका|Rural\s+Municipality|Municipality|Sub-Metropolitan|Metropolitan))"
)

DISTRICT_RE = re.compile(
    r"(?:जिल्ला\s*[:.\-]?\s*([A-Za-z\u0900-\u097F]+)|([A-Za-z\u0900-\u097F]+)\s+(?:जिल्ला|District))"
)


@dataclass(frozen=True)
class ExtractedVacancyFields:
    """All vacancy fields extracted conservatively (None if unavailable)."""

    position_name_np: str | None
    position_name_en: str | None
    target_positions: tuple[str, ...]
    advertisement_number: str | None
    publishing_commission: str | None
    employing_government_level: str | None
    province: str | None
    district: str | None
    municipality: str | None
    recruiting_organization: str | None
    service: str | None
    group: str | None
    class_or_level: str | None
    total_advertised_seats: int | None
    open_seats: int | None
    inclusive_category_seats: dict[str, int] = field(default_factory=dict)
    publication_date: ExtractedDateField = field(default_factory=ExtractedDateField)
    application_deadline: ExtractedDateField = field(default_factory=ExtractedDateField)
    double_fee_deadline: ExtractedDateField = field(default_factory=ExtractedDateField)
    qualification_details: tuple[str, ...] = field(default_factory=tuple)
    original_pdf_url: str = ""
    official_source_url: str = ""


def identify_government_level(
    *,
    title: str,
    extracted_text: str,
    publishing_commission: str | None = None,
) -> str | None:
    """Determine the actual employing government level separately from publisher."""
    combined = normalize_unicode_text(f"{title}\n{extracted_text}")
    low = combined.lower()

    # Local employment cues take precedence even when published by a Provincial PSC
    local_cues = (
        "स्थानीय सरकारी सेवा",
        "स्थानीय निजामती सेवा",
        "स्थानीय सेवा तर्फ",
        "स्थानीय सेवातर्फ",
        "स्थानीय सेवा अन्तर्गत",
        "स्थानीय तह",
        "गाउँपालिका",
        "नगरपालिका",
        "उपमहानगरपालिका",
        "महानगरपालिका",
        "rural municipality",
        "municipality",
        "local government service",
        "local service",
    )
    if any(cue in low for cue in local_cues):
        return "local"

    provincial_cues = (
        "प्रदेश निजामती सेवा",
        "प्रदेश सरकारी सेवा",
        "प्रदेश सेवा",
        "प्रदेश सरकार",
        "provincial civil service",
        "province service",
    )
    if any(cue in low for cue in provincial_cues):
        return "provincial"

    federal_cues = (
        "संघीय निजामती",
        "सङ्घीय संसद सेवा",
        "नेपाल सरकार",
        "निजामती सेवा",
        "राजपत्र अनंकित",
        "राजपत्राङ्कित",
        "federal government",
        "federal civil service",
        "ministry of ",
    )
    if any(cue in low for cue in federal_cues):
        return "federal"

    # Never blindly label PPSC notices as provincial unless provincial cues exist;
    # Federal PSC without local cues is federal only when explicitly federal commission & non-local.
    if publishing_commission and "federal" in publishing_commission.lower():
        return "federal"

    return None


def _detect_province(text: str, fallback_province: str | None) -> str | None:
    low = normalize_unicode_text(text).lower()
    for canonical, aliases in PROVINCE_ALIASES:
        if any(alias in low for alias in aliases):
            return canonical
    return fallback_province


def _extract_ad_number(text: str, fallback: str | None) -> str | None:
    if fallback:
        return to_ascii_digits(fallback).replace("\u0964", "/").strip()
    ascii_text = to_ascii_digits(normalize_unicode_text(text)).replace("\u0964", "/")
    for pat in AD_NUMBER_PATTERNS:
        m = pat.search(ascii_text)
        if m:
            return m.group(1).strip()
    return None


def _extract_service_group_level(text: str) -> tuple[str | None, str | None, str | None]:
    norm = normalize_unicode_text(text)
    service: str | None = None
    group: str | None = None
    level: str | None = None

    if "विविध सेवा" in norm or "miscellaneous" in norm.lower():
        service = "Miscellaneous (विविध सेवा)"
    elif "प्रशासन सेवा" in norm or "administration service" in norm.lower():
        service = "Administration (प्रशासन सेवा)"

    if "कम्प्युटर" in norm or "computer" in norm.lower():
        group = "Computer (कम्प्युटर)"

    level_patterns = (
        (r"पाँच[ौौँ]+\s*तह|सहायकस्तर\s+पाँच[ौौँ]+\s*तह|level\s*[-:]?\s*5\b|5th\s+level", "Level 5 (पाँचौँ तह)"),
        (r"चौथ[ोौ]\s*तह|सहायकस्तर\s+चौथ[ोौ]\s*तह|level\s*[-:]?\s*4\b|4th\s+level", "Level 4 (चौथो तह)"),
        (r"रा\.?प\.?अनं\.?\s*प्रथम|राजपत्र\s*अनंकित\s*प्रथम", "Non-Gazetted First Class (रा.प.अनं. प्रथम)"),
        (r"रा\.?प\.?अनं\.?\s*द्वितीय|राजपत्र\s*अनंकित\s*द्वितीय", "Non-Gazetted Second Class (रा.प.अनं. द्वितीय)"),
    )
    for pat, label in level_patterns:
        if re.search(pat, norm, re.IGNORECASE):
            level = label
            break

    return service, group, level


MAX_PLAUSIBLE_SEATS = 50_000


def _parse_bounded_seat_int(raw: str | None) -> int | None:
    if not raw:
        return None
    try:
        val = int(raw)
    except ValueError:
        return None
    if 0 < val <= MAX_PLAUSIBLE_SEATS:
        return val
    return None


def _extract_seat_counts(text: str) -> tuple[int | None, int | None, dict[str, int]]:
    ascii_text = to_ascii_digits(normalize_unicode_text(text))
    inclusive: dict[str, int] = {}

    open_match = re.search(
        r"(?:खुला|Open)\s*[:.\-\(\s]*(\d{1,5})\b", ascii_text, re.IGNORECASE
    )
    open_seats = _parse_bounded_seat_int(open_match.group(1)) if open_match else None

    inclusive_patterns = (
        ("women", r"(?:महिला|Women|Female)\s*[:.\-\(\s]*(\d{1,5})\b"),
        ("adivasi_janajati", r"(?:आ\.?ज\.?|आदिवासी\s*जनजाति|Adivasi\s*Janajati)\s*[:.\-\(\s]*(\d{1,5})\b"),
        ("madhesi", r"(?:मधेसी|मधेशी|Madhesi)\s*[:.\-\(\s]*(\d{1,5})\b"),
        ("dalit", r"(?:दलित|Dalit)\s*[:.\-\(\s]*(\d{1,5})\b"),
        ("disabled", r"(?:अपाङ्ग|अपांग|Disabled)\s*[:.\-\(\s]*(\d{1,5})\b"),
        ("backward_area", r"(?:पिछडिएको\s*क्षेत्र|Backward\s*Area)\s*[:.\-\(\s]*(\d{1,5})\b"),
    )
    for key, pat in inclusive_patterns:
        m = re.search(pat, ascii_text, re.IGNORECASE)
        if m:
            parsed = _parse_bounded_seat_int(m.group(1))
            if parsed is not None:
                inclusive[key] = parsed

    total_match = re.search(
        r"(?:जम्मा\s*(?:माग\s*)?पद(?:\s*सङ्ख्या)?|Total\s*(?:Vacancies|Posts|Seats))\s*[:.\-]?\s*(\d{1,5})\b",
        ascii_text,
        re.IGNORECASE,
    )
    total_seats = _parse_bounded_seat_int(total_match.group(1)) if total_match else None
    if total_seats is None and (open_seats is not None or inclusive):
        total_seats = (open_seats or 0) + sum(inclusive.values())

    return total_seats, open_seats, inclusive


def _extract_qualifications(text: str) -> tuple[str, ...]:
    if not text:
        return ()
    qual_keywords = (
        "न्यूनतम शैक्षिक योग्यता",
        "शैक्षिक योग्यता",
        "कम्प्युटर तालिम",
        "minimum qualification",
        "qualification",
        "certificate level",
        "slc",
        "see",
        "+2",
        "computer training",
    )
    matches: list[str] = []
    for raw_line in text.splitlines():
        line = normalize_unicode_text(raw_line)
        if len(line) < 12:
            continue
        low = line.lower()
        if any(k in low for k in qual_keywords) and line not in matches:
            matches.append(line[:300])
        if len(matches) >= 5:
            break
    return tuple(matches)


def extract_vacancy_fields(
    *,
    title: str,
    extracted_text: str,
    publishing_commission: str | None,
    official_source_url: str,
    original_pdf_url: str,
    fallback_province: str | None = None,
    fallback_ad_number: str | None = None,
    fallback_pub_bs: str | None = None,
    fallback_pub_ad: str | None = None,
) -> ExtractedVacancyFields:
    """Extract structured vacancy fields without inventing missing data."""
    combined = f"{title}\n{extracted_text}".strip()
    pos_match = match_target_positions(combined)

    gov_level = identify_government_level(
        title=title,
        extracted_text=extracted_text,
        publishing_commission=publishing_commission,
    )

    province = _detect_province(combined, fallback_province)
    if gov_level == "federal" and province == fallback_province and fallback_province is None:
        province = None

    muni_match = LOCAL_BODY_RE.search(normalize_unicode_text(combined))
    municipality = muni_match.group(1).strip() if muni_match else None

    dist_match = DISTRICT_RE.search(normalize_unicode_text(combined))
    district = (
        (dist_match.group(1) or dist_match.group(2)).strip()
        if dist_match
        else None
    )

    recruiting_org = municipality or publishing_commission
    ad_number = _extract_ad_number(combined, fallback_ad_number)
    service, group, class_level = _extract_service_group_level(combined)
    total_seats, open_seats, inclusive_seats = _extract_seat_counts(combined)
    pub_date, app_deadline, double_fee = extract_vacancy_dates(
        combined,
        fallback_pub_bs=fallback_pub_bs,
        fallback_pub_ad=fallback_pub_ad,
    )
    qualifications = _extract_qualifications(extracted_text)

    return ExtractedVacancyFields(
        position_name_np=pos_match.position_name_np,
        position_name_en=pos_match.position_name_en,
        target_positions=pos_match.matched_positions,
        advertisement_number=ad_number,
        publishing_commission=publishing_commission,
        employing_government_level=gov_level,
        province=province,
        district=district,
        municipality=municipality,
        recruiting_organization=recruiting_org,
        service=service,
        group=group,
        class_or_level=class_level,
        total_advertised_seats=total_seats,
        open_seats=open_seats,
        inclusive_category_seats=inclusive_seats,
        publication_date=pub_date,
        application_deadline=app_deadline,
        double_fee_deadline=double_fee,
        qualification_details=qualifications,
        original_pdf_url=original_pdf_url,
        official_source_url=official_source_url,
    )
