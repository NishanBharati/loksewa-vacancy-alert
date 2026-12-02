"""Module 5 tests: PDF/OCR extraction, 8-way classification, metadata, dates & dedup."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pymupdf
from PIL import Image

from app.classifier import (
    NoticeClassification,
    analyze_document,
    match_target_positions,
    parse_single_date,
)
from app.dedup import DedupCandidate, DuplicateDetector
from app.pdf_engine import extract_pdf_document, select_ocr_languages


def _make_text_pdf(lines: list[str]) -> bytes:
    """Create a normal text-layer PDF via PyMuPDF."""
    doc = pymupdf.open()
    page = doc.new_page()
    y = 60
    for line in lines:
        page.insert_text((50, y), line, fontsize=10)
        y += 18
    data = doc.tobytes()
    doc.close()
    return data


def _make_scanned_image_pdf() -> bytes:
    """Create a genuine image-only PDF with zero embedded text layer."""
    img = Image.new("RGB", (400, 120), color=(255, 255, 255))
    doc = pymupdf.open()
    page = doc.new_page(width=400, height=120)
    import io

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    page.insert_image(pymupdf.Rect(0, 0, 400, 120), stream=buf.getvalue())
    data = doc.tobytes()
    doc.close()
    return data


def test_target_position_unicode_and_spelling_variations() -> None:
    # Variants with zero-width joiners, anusvara vs half-ma, 'पद' suffix, Asst. abbreviation
    r1 = match_target_positions("कम्प्युटर\u200d अपरेटर पद")
    assert r1.matched_positions == ("computer_operator",)
    assert r1.position_name_np == "कम्प्युटर अपरेटर"

    r2 = match_target_positions("कंप्यूटर अप्रेटर (Level 5)")
    assert r2.matched_positions == ("computer_operator",)

    r3 = match_target_positions("सहायक कम्प्युटर अपरेटर पद")
    assert r3.matched_positions == ("assistant_computer_operator",)
    assert r3.position_name_np == "सहायक कम्प्युटर अपरेटर"

    r4 = match_target_positions("Vacancy for Asst. Computer Operator Post")
    assert r4.matched_positions == ("assistant_computer_operator",)
    assert r4.position_name_en == "Assistant Computer Operator"


def test_nepali_vacancy_pdf_separates_commission_and_local_employment() -> None:
    # A Provincial PSC advertising local-government positions must classify employing level as "local"
    nepali_body = (
        "प्रदेश लोक सेवा आयोग, कोशी प्रदेश\n"
        "स्थानीय सरकारी सेवा अन्तर्गत विविध सेवा, कम्प्युटर समूह, पाँचौँ तह\n"
        "पद: कम्प्युटर अपरेटर पद\n"
        "विज्ञापन नं. ७५०१/०८२-८३\n"
        "खुला: ४, महिला: २, आ.ज.: १, जम्मा माग पद: ७\n"
        "विराटनगर महानगरपालिका तथा अन्य स्थानीय तह\n"
        "प्रकाशित मिति: २०८३-०७-२५\n"
        "दरखास्त दिने अन्तिम मिति: २०८३-०८-१६\n"
        "दोब्बर दस्तुर मिति: २०८३-०८-२३\n"
        "न्यूनतम शैक्षिक योग्यता: मान्यता प्राप्त शिक्षण संस्थाबाट प्रवीणता प्रमाणपत्र तह (+2) वा सो सरह र ६ महिने कम्प्युटर तालिम।\n"
        "खुला तथा समावेशी प्रतियोगितात्मक लिखित परीक्षाको विज्ञापन (दरखास्त आह्वान)।"
    )
    # PyMuPDF base fonts are Latin; test full pipeline with extracted text + real PDF container
    pdf_bytes = _make_text_pdf(["Province PSC Koshi Ad No 7501/082-83"])
    report, _ = analyze_document(
        title="स्थानीय सरकारी सेवा अन्तर्गत कम्प्युटर अपरेटर (वि.नं. ७५०१/०८२-८३) विज्ञापन",
        pdf_bytes=pdf_bytes,
        extracted_text_override=nepali_body,
        publishing_commission="Province Public Service Commission, Koshi Province",
        official_source_url="https://psc.koshi.gov.np/content/1750/adv/",
        original_pdf_url="https://giwmscdnone.gov.np/media/pdf_upload/koshi_7501.pdf",
        fallback_province="Koshi Province",
    )

    assert report.classification == NoticeClassification.NEW_VACANCY
    assert report.extracted_fields.publishing_commission == "Province Public Service Commission, Koshi Province"
    assert report.extracted_fields.employing_government_level == "local"
    assert report.extracted_fields.province == "Koshi Province"
    assert report.extracted_fields.advertisement_number == "7501/082-83"
    assert report.extracted_fields.total_advertised_seats == 7
    assert report.extracted_fields.open_seats == 4
    assert report.extracted_fields.inclusive_category_seats["women"] == 2
    assert report.extracted_fields.inclusive_category_seats["adivasi_janajati"] == 1
    assert report.extracted_fields.publication_date.bs == "2083-07-25"
    assert report.extracted_fields.application_deadline.bs == "2083-08-16"
    assert report.extracted_fields.double_fee_deadline.bs == "2083-08-23"
    assert report.extracted_fields.service == "Miscellaneous (विविध सेवा)"
    assert report.extracted_fields.group == "Computer (कम्प्युटर)"
    assert report.extracted_fields.class_or_level == "Level 5 (पाँचौँ तह)"
    assert len(report.extracted_fields.qualification_details) >= 1
    assert report.auto_publish_allowed is False
    assert report.review_recommendation == "REVIEW_READY"


def test_english_vacancy_pdf_extraction_and_review_payload() -> None:
    pdf_bytes = _make_text_pdf(
        [
            "Public Service Commission (Federal)",
            "Vacancy Notice - Open and Inclusive",
            "Advertisement No.: 16701/083-84",
            "Federal Civil Service, Miscellaneous Service, Computer Group, Level 5",
            "Post: Computer Operator",
            "Total Vacancies: 12 (Open: 6, Women: 3, Madhesi: 2, Dalit: 1)",
            "Published Date: 2026-11-11",
            "Application Deadline: 2026-12-02",
            "Double Fee Deadline: 2026-12-09",
            "Minimum Qualification: +2 or Certificate Level with 3 months computer training.",
        ]
    )

    report, pdf_ext = analyze_document(
        title="Computer Operator Vacancy Notice (Ad No. 16701/083-84)",
        pdf_bytes=pdf_bytes,
        publishing_commission="Public Service Commission (Federal)",
        official_source_url="https://psc.gov.np/file/comp-op-2083",
        original_pdf_url="https://psc.gov.np/site_uploads/files/comp-op-2083.pdf",
    )

    assert pdf_ext is not None
    assert pdf_ext.extraction_status == "success"
    assert pdf_ext.pages[0].method == "pymupdf"
    assert report.classification == NoticeClassification.NEW_VACANCY
    assert report.extracted_fields.employing_government_level == "federal"
    assert report.extracted_fields.target_positions == ("computer_operator",)
    assert report.extracted_fields.total_advertised_seats == 12
    assert report.extracted_fields.open_seats == 6
    assert report.extracted_fields.publication_date.ad == "2026-11-11"
    assert report.extracted_fields.publication_date.bs == "2083-07-25"
    assert report.extracted_fields.application_deadline.ad == "2026-12-02"
    assert report.extracted_fields.double_fee_deadline.ad == "2026-12-09"
    assert report.review_recommendation == "REVIEW_READY"


def test_scanned_pdf_triggers_ocr_and_handles_missing_tesseract() -> None:
    scanned_pdf = _make_scanned_image_pdf()

    # 1. With OCR runner configured (simulating Tesseract nep+eng)
    def fake_ocr(_img: Image.Image, lang: str) -> tuple[str, float | None]:
        assert lang == "nep+eng"
        ocr_text = (
            "Province Government, Bagmati Province\n"
            "प्रदेश निजामती सेवा, सहायक कम्प्युटर अपरेटर पद\n"
            "Advertisement No. 412/083-84\n"
            "Open and Inclusive Vacancy Notice\n"
            "Published Date: 2083-07-25\n"
            "Application Deadline: 2083-08-15"
        )
        return (ocr_text, 0.89)

    report_ocr, ext_ocr = analyze_document(
        title="Scanned Vacancy Advertisement",
        pdf_bytes=scanned_pdf,
        publishing_commission="Province Public Service Commission, Bagmati Province",
        official_source_url="https://ppsc.bagamati.gov.np/content/999/",
        original_pdf_url="https://giwmscdnone.gov.np/media/pdf_upload/scanned.pdf",
        fallback_province="Bagmati Province",
        ocr_runner=fake_ocr,
    )

    assert ext_ocr is not None
    assert ext_ocr.extraction_status == "success"
    assert ext_ocr.pages[0].method == "tesseract_ocr"
    assert ext_ocr.pages[0].ocr_confidence == 0.89
    assert report_ocr.classification == NoticeClassification.NEW_VACANCY
    assert report_ocr.extracted_fields.target_positions == ("assistant_computer_operator",)
    assert report_ocr.extracted_fields.employing_government_level == "provincial"

    # 2. Without Tesseract installed on host -> must NOT silently discard PDF
    ext_no_ocr = extract_pdf_document(scanned_pdf, tesseract_cmd="/nonexistent/tesseract")
    assert ext_no_ocr.extraction_status == "ocr_unavailable"
    assert ext_no_ocr.pages[0].needs_ocr is True
    assert len(ext_no_ocr.quality_notes) >= 1

    report_no_ocr, _ = analyze_document(
        title="Notice",
        pdf_bytes=scanned_pdf,
        tesseract_cmd="/nonexistent/tesseract",
    )
    assert report_no_ocr.classification == NoticeClassification.UNCERTAIN
    assert report_no_ocr.review_recommendation == "DO_NOT_PUBLISH"
    assert select_ocr_languages(["eng", "osd"], "nep+eng") == "eng"


def test_exam_and_result_notices_never_misclassify_as_new_vacancy() -> None:
    exam_pdf = _make_text_pdf(
        [
            "Public Service Commission",
            "Examination Schedule & Exam Center Notice",
            "Advertisement No. 16701/083-84",
            "Post: Computer Operator (Miscellaneous Service)",
            "Written Exam Schedule and Exam Centre: Kathmandu",
        ]
    )
    exam_report, _ = analyze_document(
        title="कम्प्युटर अपरेटर (वि.नं. १६७०१/०८३-८४) को परीक्षा केन्द्र तथा परीक्षा कार्यक्रम",
        pdf_bytes=exam_pdf,
        publishing_commission="Public Service Commission (Federal)",
    )
    assert exam_report.classification in {
        NoticeClassification.EXAM_CENTRE,
        NoticeClassification.EXAM_SCHEDULE,
    }
    assert exam_report.classification != NoticeClassification.NEW_VACANCY

    result_pdf = _make_text_pdf(
        [
            "Province Public Service Commission, Sudurpashchim",
            "Written Exam Result Publication",
            "Advertisement No. 643/081-82",
            "Post: Assistant Computer Operator",
            "Selected candidates for interview.",
        ]
    )
    result_report, _ = analyze_document(
        title="सहायक कम्प्युटर अपरेटर पदको लिखित परीक्षाको नतिजा प्रकाशन",
        pdf_bytes=result_pdf,
        publishing_commission="Province Public Service Commission, Sudurpashchim Province",
    )
    assert result_report.classification == NoticeClassification.RESULT
    assert result_report.classification != NoticeClassification.NEW_VACANCY


def test_duplicate_and_modified_advertisement_detection() -> None:
    detector = DuplicateDetector()
    hash_v1 = hashlib.sha256(b"official-pdf-v1").hexdigest()
    hash_v2 = hashlib.sha256(b"official-pdf-v2-amended").hexdigest()
    hash_mirror = hashlib.sha256(b"re-scanned-mirror-pdf").hexdigest()

    c1 = DedupCandidate(
        record_id="fed_1",
        pdf_sha256=hash_v1,
        source_url="https://psc.gov.np/file/comp-op-1",
        pdf_url="https://psc.gov.np/site_uploads/files/comp-op-1.pdf",
        advertisement_number="16701/083-84",
        position_name="Computer Operator",
        organization="Public Service Commission (Federal)",
        publication_date="2083-07-25",
    )
    assert detector.check(c1).status == "NEW"
    detector.register(c1)

    # Exact duplicate on same portal
    assert detector.check(c1).status == "EXACT_DUPLICATE"

    # Cross-portal duplicate with identical PDF SHA-256
    c_mirror_same_hash = DedupCandidate(
        record_id="koshi_mirror",
        pdf_sha256=hash_v1,
        source_url="https://psc.koshi.gov.np/content/999/mirror/",
        pdf_url="https://giwmscdnone.gov.np/media/pdf_upload/mirror.pdf",
        advertisement_number="16701/083-84",
        position_name="Computer Operator",
        organization="Province Public Service Commission, Koshi Province",
        publication_date="2083-07-25",
    )
    res_same = detector.check(c_mirror_same_hash)
    assert res_same.status == "CROSS_PORTAL_DUPLICATE"
    assert len(res_same.preserved_source_references) == 2

    # Cross-portal mirror with DIFFERENT PDF hash but matching adNo + position + publication date
    c_mirror_diff_hash = DedupCandidate(
        record_id="bagmati_mirror",
        pdf_sha256=hash_mirror,
        source_url="https://ppsc.bagamati.gov.np/content/888/mirror/",
        pdf_url="https://giwmscdnone.gov.np/media/pdf_upload/bagmati_mirror.pdf",
        advertisement_number="16701/083-84",
        position_name="Computer Operator",
        organization="Province Public Service Commission, Bagmati Province",
        publication_date="2083-07-25",
    )
    res_cross = detector.check(c_mirror_diff_hash)
    assert res_cross.status == "CROSS_PORTAL_DUPLICATE"
    assert len(res_cross.preserved_source_references) == 3

    # Modified advertisement (same source URL & org with new PDF bytes)
    c_modified = DedupCandidate(
        record_id="fed_1",
        pdf_sha256=hash_v2,
        source_url="https://psc.gov.np/file/comp-op-1",
        pdf_url="https://psc.gov.np/site_uploads/files/comp-op-1-amended.pdf",
        advertisement_number="16701/083-84",
        position_name="Computer Operator",
        organization="Public Service Commission (Federal)",
        publication_date="2083-07-25",
    )
    res_mod = detector.check(c_modified)
    assert res_mod.status == "MODIFIED"


def test_irrelevant_documents_and_incorrectly_formatted_dates() -> None:
    # 1. Irrelevant document (no Computer Operator / Assistant Computer Operator)
    irrelevant_pdf = _make_text_pdf(
        [
            "Public Service Commission",
            "Vacancy for Civil Engineer (Gazetted Third Class)",
            "Advertisement No. 510/083-84",
            "Published Date: 2083-07-20",
        ]
    )
    irrel_report, _ = analyze_document(
        title="Civil Engineer Vacancy Notice (Ad No. 510/083-84)",
        pdf_bytes=irrelevant_pdf,
        publishing_commission="Public Service Commission (Federal)",
    )
    assert irrel_report.extracted_fields.target_positions == ()
    assert irrel_report.review_recommendation != "REVIEW_READY"

    # 2. Incorrectly formatted / missing-year / impossible dates -> never guess!
    d_bad = parse_single_date("2083-13-45")
    assert d_bad.is_ambiguous is True
    assert d_bad.bs is None
    assert d_bad.ad is None
    assert d_bad.raw_text == "2083-13-45"

    d_no_year = parse_single_date("माघ १५ गते")
    assert d_no_year.is_ambiguous is True
    assert d_no_year.bs is None
    assert "year" in (d_no_year.ambiguity_reason or "").lower()

    bad_date_pdf = _make_text_pdf(
        [
            "Public Service Commission",
            "Vacancy Notice for Computer Operator",
            "Advertisement No. 700/083-84",
            "Published Date: 2083-13-45",
            "Application Deadline: Magh 15",
        ]
    )
    bad_report, _ = analyze_document(
        title="Computer Operator Vacancy Notice (Ad No. 700/083-84)",
        pdf_bytes=bad_date_pdf,
        publishing_commission="Public Service Commission (Federal)",
    )
    assert bad_report.extracted_fields.publication_date.is_ambiguous is True
    assert bad_report.extracted_fields.application_deadline.is_ambiguous is True
    assert "publication_date" in bad_report.missing_fields
    assert bad_report.review_recommendation == "NEEDS_ADMIN_VERIFICATION"


def test_reviewable_extraction_outputs_serialize_cleanly(tmp_path: Path) -> None:
    """Verify every document produces a structured reviewable JSON report."""
    sample_pdf = _make_text_pdf(
        [
            "Public Service Commission",
            "Vacancy Notice for Computer Operator",
            "Advertisement No. 801/083-84",
            "Total Vacancies: 4 (Open: 2, Women: 2)",
            "Published Date: 2083-07-25",
            "Application Deadline: 2083-08-16",
        ]
    )
    report, _ = analyze_document(
        title="Computer Operator Vacancy Notice",
        pdf_bytes=sample_pdf,
        publishing_commission="Public Service Commission (Federal)",
        official_source_url="https://psc.gov.np/file/801",
        original_pdf_url="https://psc.gov.np/site_uploads/files/801.pdf",
    )
    review_json = report.to_review_dict()
    out_file = tmp_path / "review_output.json"
    out_file.write_text(json.dumps(review_json, ensure_ascii=False, indent=2), encoding="utf-8")

    loaded = json.loads(out_file.read_text(encoding="utf-8"))
    for key in (
        "classification",
        "extraction_status",
        "confidence_score",
        "confidence_level",
        "matched_keywords",
        "extracted_fields",
        "missing_fields",
        "review_recommendation",
        "auto_publish_allowed",
        "review_reasons",
    ):
        assert key in loaded
    assert loaded["auto_publish_allowed"] is False
